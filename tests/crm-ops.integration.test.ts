import { beforeEach, describe, expect, it, vi } from "vitest";

// Dealer-lifecycle actions read the signed-in user; stub the session lookup.
const session = vi.hoisted(() => ({ current: null as null | { id: string; role: string; name: string } }));
vi.mock("@/lib/auth", async (orig) => ({
  ...(await orig<typeof import("@/lib/auth")>()),
  getSession: async () => session.current,
}));

import { prisma } from "@/lib/prisma";
import { captureLead, respondToAssignment } from "@/lib/services/crm-leads";
import { createFollowUp } from "@/lib/services/crm-engagement";
import { dismissDuplicate, findDuplicates, mergeCustomers } from "@/lib/services/crm-duplicates";
import { crmCalendar, escalateOverdueFollowUps } from "@/lib/services/crm-escalation";
import { listCommunications, notifyCustomer, sendManual } from "@/lib/services/crm-comms";
import { createApiKey, revokeApiKey, verifyApiKey, RATE_LIMIT_PER_MIN } from "@/lib/services/crm-public";
import { addDealerDocument, changeDealerStatus, dealerLifecycle } from "@/lib/services/dealer-lifecycle";
import { createDealer } from "@/lib/services/dealers";
import { createUser, updateUser } from "@/lib/services/users";
import { getCrmScope } from "@/lib/crm-scope";
import { emptyDealer } from "@/modules/dms/dealers/schema";
import { resetDb } from "./helpers";
import { lead, makeDealer, makeUser, mapPin, network } from "./crm-fixtures";

const ctx = { scope: null, createdBy: "tester" };
const signIn = (u: { id: string; role: string; name: string }) => { session.current = u; };

describe("CRM — duplicate customers (PRD §8.2–8.3)", () => {
  beforeEach(resetDb);

  it("finds same-email customers and merges all history into the kept record", async () => {
    const net = await network();
    const a = await captureLead(lead({ mobile: "9000000011", email: "same@x.in", source: "Website" }), ctx);
    const b = await captureLead(lead({ mobile: "9000000022", email: "SAME@x.in", source: "Walk-in", name: "Ravi K" }), ctx);
    const ca = (await prisma.lead.findUniqueOrThrow({ where: { id: a.id } })).customerId;
    const cb = (await prisma.lead.findUniqueOrThrow({ where: { id: b.id } })).customerId;
    await createFollowUp(net.s.central, { leadId: b.id, customerId: cb, scheduledAt: new Date().toISOString() });

    const pairs = await findDuplicates(net.s.central);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].reasons).toContain("Same email");
    expect(pairs[0].a.id).toBe(ca); // older first

    await expect(findDuplicates(net.s.ownerA)).rejects.toThrow(/central/);
    await mergeCustomers(net.s.central, ca, cb);
    expect(await prisma.crmCustomer.count()).toBe(1);
    const kept = await prisma.crmCustomer.findUniqueOrThrow({ where: { id: ca } });
    expect(kept.altMobile).toBe("9000000022"); // duplicate's mobile kept as alternate
    expect(kept.source).toBe("Website"); // original acquisition source
    expect(await prisma.lead.count({ where: { customerId: ca } })).toBe(2);
    expect(await prisma.followUp.count({ where: { customerId: ca } })).toBe(1);
    expect(await findDuplicates(net.s.central)).toHaveLength(0);
    // a future inquiry from the merged-away mobile matches the kept customer
    const c = await captureLead(lead({ mobile: "9000000022" }), ctx);
    expect(c.existingCustomer?.id).toBe(ca);
  });

  it("a dismissed pair stops showing", async () => {
    const net = await network();
    await captureLead(lead({ mobile: "9000000033", name: "Amit Shah", pinCode: "411001" }), ctx);
    await captureLead(lead({ mobile: "9000000044", name: "Amit Shah", pinCode: "411001" }), ctx);
    const pairs = await findDuplicates(net.s.central);
    expect(pairs[0].reasons).toContain("Same name & PIN");
    await dismissDuplicate(net.s.central, pairs[0].a.id, pairs[0].b.id);
    expect(await findDuplicates(net.s.central)).toHaveLength(0);
  });
});

describe("CRM — follow-up escalation & calendar (PRD §13.4–13.5)", () => {
  beforeEach(resetDb);

  it("an overdue follow-up escalates once to the salesperson and dealer managers", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx);
    await respondToAssignment(net.s.ownerA, r.id, { accept: true });
    const cust = (await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).customerId;
    await createFollowUp(net.s.ownerA, { leadId: r.id, customerId: cust, scheduledAt: new Date(Date.now() - 30 * 3600_000).toISOString() });
    await createFollowUp(net.s.ownerA, { leadId: r.id, customerId: cust, scheduledAt: new Date(Date.now() - 3600_000).toISOString() }); // not yet
    expect(await escalateOverdueFollowUps()).toBe(1);
    expect(await escalateOverdueFollowUps()).toBe(0);
    const n = await prisma.notification.findMany({ where: { event: "FollowUpEscalated" } });
    expect(n.map((x) => x.recipientUserId)).toContain(net.ownerA.id);
    expect(n.map((x) => x.recipientUserId)).not.toContain(net.ownerB.id);
  });

  it("calendar shows follow-ups and test drives of the month, scoped", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx);
    const cust = (await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).customerId;
    await createFollowUp(net.s.ownerA, { leadId: r.id, customerId: cust, scheduledAt: new Date().toISOString() });
    const d = new Date();
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    expect((await crmCalendar(net.s.ownerA, month)).length).toBe(1);
    expect((await crmCalendar(net.s.ownerB, month)).length).toBe(0);
    await expect(crmCalendar(net.s.ownerA, "bad")).rejects.toThrow(/YYYY-MM/);
  });
});

describe("CRM — customer messaging (PRD §12.3–12.4, §19.2)", () => {
  beforeEach(resetDb);

  it("no consent → skipped; consent but no provider → skipped; everything is logged", async () => {
    const net = await network();
    const r = await captureLead(lead({ email: null }), ctx);
    const cust = (await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).customerId;
    const s1 = await sendManual(net.s.ownerA, { customerId: cust, leadId: r.id, channel: "EMAIL", body: "Hi" });
    expect(s1.status).toBe("SKIPPED");
    await prisma.crmCustomer.update({ where: { id: cust }, data: { consent: true } });
    const s2 = await sendManual(net.s.ownerA, { customerId: cust, leadId: r.id, channel: "EMAIL", body: "Hi" });
    expect(s2.status).toBe("SKIPPED");
    await prisma.crmCustomer.update({ where: { id: cust }, data: { email: "ravi@example.com" } });
    const s3 = await sendManual(net.s.ownerA, { customerId: cust, leadId: r.id, channel: "EMAIL", body: "Hi" });
    expect(s3.status).toBe("SKIPPED");
    const log = await listCommunications(net.s.ownerA, { leadId: r.id });
    expect(log.rows.map((x) => x.error)).toEqual([
      "EMAIL provider not configured", "No email address on file", "Customer has not given communication consent",
    ]);
    await expect(sendManual(net.s.ownerB, { customerId: cust, channel: "EMAIL", body: "x" })).rejects.toThrow(/not found/i);
  });

  it("automatic messages do nothing when no channel is configured", async () => {
    await network();
    const r = await captureLead(lead({ consent: true }), ctx);
    const cust = (await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).customerId;
    await notifyCustomer("BOOKING_CONFIRMED", { customerId: cust, dedupeKey: "x", data: { model: "City", ref: "BKG-1" } });
    expect(await prisma.communicationLog.count()).toBe(0);
  });
});

describe("CRM — public lead API keys & rate limit (PRD §7.3)", () => {
  beforeEach(resetDb);

  it("keys are central / dealer-owner only, verified by hash, revocable and rate-limited", async () => {
    const net = await network();
    // A sales exec can't make keys (a dealer owner can — for their own site; see crm-meta-leads tests).
    await expect(createApiKey(net.s.execA, { name: "Site", source: "Website" })).rejects.toThrow(/central/);
    const { key } = await createApiKey(net.s.central, { name: "Site", source: "Website" });
    expect((await prisma.crmApiKey.findFirstOrThrow()).keyHash).not.toContain(key); // only the hash is stored
    await expect(verifyApiKey(null)).rejects.toThrow(/Missing/);
    await expect(verifyApiKey("sk_crm_wrong")).rejects.toThrow(/Invalid/);
    for (let i = 0; i < RATE_LIMIT_PER_MIN; i++) await verifyApiKey(key);
    await expect(verifyApiKey(key)).rejects.toThrow(/Rate limit/);
    // a new minute opens a new window
    await prisma.crmApiKey.updateMany({ data: { windowStart: new Date(Date.now() - 61_000) } });
    await verifyApiKey(key);
    const row = await prisma.crmApiKey.findFirstOrThrow();
    await revokeApiKey(net.s.central, row.id);
    await expect(verifyApiKey(key)).rejects.toThrow(/revoked/);
  });
});

describe("Dealer lifecycle & documents (PRD §4.2)", () => {
  beforeEach(resetDb);

  it("runs Submitted → Under review → Approved → Active with docs, admin gating and reasons", async () => {
    const admin = await makeUser("ADMIN", { name: "Admin" });
    const staff = await makeUser("SELLING", { name: "Ops" });
    const d = await createDealer({ ...emptyDealer, code: "NEW-1", name: "New Dealer" });

    signIn({ id: staff.id, role: "SELLING", name: "Ops" });
    await changeDealerStatus(d.id, "UNDER_REVIEW");
    await expect(changeDealerStatus(d.id, "APPROVED")).rejects.toThrow(/admin/);

    signIn({ id: admin.id, role: "ADMIN", name: "Admin" });
    await expect(changeDealerStatus(d.id, "APPROVED")).rejects.toThrow(/GST certificate/);
    await addDealerDocument(d.id, { type: "GST_CERTIFICATE", name: "gst.pdf", url: "/uploads/gst.pdf" });
    await addDealerDocument(d.id, { type: "AGREEMENT", name: "agr.pdf", url: "/uploads/agr.pdf" });
    await changeDealerStatus(d.id, "APPROVED");
    expect((await prisma.dealer.findUniqueOrThrow({ where: { id: d.id } })).disabled).toBe(true); // approved ≠ active
    await changeDealerStatus(d.id, "ACTIVE");
    expect((await prisma.dealer.findUniqueOrThrow({ where: { id: d.id } })).disabled).toBe(false);
    await expect(changeDealerStatus(d.id, "SUSPENDED")).rejects.toThrow(/reason/);
    const lc = await dealerLifecycle(d.id);
    expect(lc.events.map((e) => e.to)).toEqual(["ACTIVE", "APPROVED", "UNDER_REVIEW", "SUBMITTED"]);
    expect(lc.documents).toHaveLength(2);
  });

  it("dealer logins can't run the workflow; suspending re-routes leads waiting on that dealer", async () => {
    const net = await network();
    const admin = await makeUser("ADMIN", { name: "Admin" });
    const r = await captureLead(lead(), ctx); // → dealer A, pending acceptance
    signIn({ id: net.ownerA.id, role: "DEALER", name: "Owner A" });
    await expect(changeDealerStatus(net.dealerA.id, "SUSPENDED", "x")).rejects.toThrow(/central/);
    signIn({ id: admin.id, role: "ADMIN", name: "Admin" });
    await changeDealerStatus(net.dealerA.id, "SUSPENDED", "Pending dues");
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    expect(l.dealerId).toBe(net.dealerB.id);
    // a suspended dealer's login is refused by the CRM scope
    signIn({ id: net.ownerA.id, role: "DEALER", name: "Owner A" });
    await expect(getCrmScope()).rejects.toThrow(/inactive/);
  });
});

describe("Users — CRM roles (PRD §3.2)", () => {
  beforeEach(resetDb);

  it("validates CRM role vs login role and region", async () => {
    const d = await makeDealer("D-U");
    const region = await prisma.region.create({ data: { code: "W", name: "West" } });
    const base = { name: "X", password: "", disabled: false };
    await expect(createUser({ ...base, email: "a@t.in", role: "SELLING", crmRole: "SALES_EXECUTIVE" })).rejects.toThrow(/Dealer Portal/);
    await expect(createUser({ ...base, email: "b@t.in", role: "DEALER", dealerId: d.id, crmRole: "REGIONAL_MANAGER" })).rejects.toThrow(/dealership CRM role/);
    // A Seeka sales manager needs no region — central puts them on dealers.
    await expect(createUser({ ...base, email: "c@t.in", role: "SELLING", crmRole: "REGIONAL_MANAGER" })).resolves.toBeTruthy();
    const rm = await createUser({ ...base, email: "d@t.in", role: "SELLING", crmRole: "REGIONAL_MANAGER", regionId: region.id });
    expect(rm.crmRole).toBe("REGIONAL_MANAGER");
    const exec = await createUser({ ...base, email: "e@t.in", role: "DEALER", dealerId: d.id, crmRole: "SALES_EXECUTIVE" });
    // moving a dealer login to staff drops the dealership role instead of failing
    const moved = await updateUser(exec.id, { ...base, email: "e@t.in", role: "SELLING", dealerId: "" });
    expect(moved.crmRole).toBeNull();
    await mapPin("411001", d.id, true);
  });
});
