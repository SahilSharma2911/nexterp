import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  assignLead,
  captureLead,
  expireStaleAssignments,
  getLead,
  leadStats,
  listCrmCustomers,
  listLeads,
  respondToAssignment,
  setSalesperson,
  updateLead,
} from "@/lib/services/crm-leads";
import { customer360 } from "@/lib/services/crm-engagement";
import { listNotifications, markAllRead } from "@/lib/services/crm-notifications";
import { updateUser } from "@/lib/services/users";
import { resetDb } from "./helpers";
import { lead, makeDealer, makeUser, mapPin, network, scopeFor } from "./crm-fixtures";

// CRM PRD §7–10, §16, §23–24: capture, dedup, routing, acceptance, scoping.
// Integration — real Postgres, real services.

const page = { page: 1, limit: 50, search: "", sort: "" };
const ctx = (scope: Awaited<ReturnType<typeof scopeFor>> | null) => ({ scope, createdBy: "tester" });

describe("CRM — lead capture & customer dedup (PRD §7, §8)", () => {
  beforeEach(resetDb);

  it("website capture creates customer + lead and auto-routes to the PIN's primary dealer", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx(null));
    expect(r.dealer).toBe(net.dealerA.name);
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id }, include: { assignments: true } });
    expect(l.status).toBe("ASSIGNED");
    expect(l.acceptanceStatus).toBe("PENDING");
    expect(l.assignments).toHaveLength(1);
    expect(l.assignments[0].type).toBe("AUTO");
    expect(l.name).toMatch(/^LEAD-\d{4}-00001$/);
  });

  it("dedups on a normalised mobile and never overwrites the original customer", async () => {
    await network();
    const a = await captureLead(lead({ mobile: "98765 43210", email: "ravi@x.in", source: "Google Ads" }), ctx(null));
    const b = await captureLead(lead({ mobile: "+91-9876543210", name: "R. Kumar", email: "other@x.in", source: "Walk-in" }), ctx(null));
    expect(b.existingCustomer?.name).toBe("Ravi Kumar");
    const customers = await prisma.crmCustomer.findMany();
    expect(customers).toHaveLength(1);
    expect(customers[0].email).toBe("ravi@x.in"); // not overwritten
    expect(customers[0].source).toBe("Google Ads"); // original acquisition source kept
    const leads = await prisma.lead.findMany({ orderBy: { createdAt: "asc" } });
    expect(leads.map((l) => l.source)).toEqual(["Google Ads", "Walk-in"]); // each inquiry keeps its source
    expect(leads[1].message).toMatch(/R\. Kumar/); // the differing name is preserved on the inquiry
    expect(a.id).not.toBe(b.id);
  });

  it("matches on the alternate mobile too", async () => {
    await network();
    await captureLead(lead({ mobile: "9000000001", altMobile: "9000000002" }), ctx(null));
    const r = await captureLead(lead({ mobile: "9000000002", name: "Someone" }), ctx(null));
    expect(r.existingCustomer).not.toBeNull();
    expect(await prisma.crmCustomer.count()).toBe(1);
  });

  it("rejects an invalid mobile", async () => {
    await network();
    await expect(captureLead(lead({ mobile: "12345" }), ctx(null))).rejects.toThrow(/10-digit/);
  });

  it("an externalRef makes re-sent inquiries idempotent", async () => {
    await network();
    const a = await captureLead({ ...lead(), externalRef: "fb-123" }, ctx(null));
    const b = await captureLead({ ...lead(), externalRef: "fb-123" }, ctx(null));
    expect(b.id).toBe(a.id);
    expect(await prisma.lead.count()).toBe(1);
  });

  it("a dealer walk-in stays with that dealer, already accepted; a sales exec owns it", async () => {
    const net = await network();
    const r = await captureLead(lead({ source: "Walk-in", pinCode: "999999" }), ctx(net.s.execA));
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    expect(l.dealerId).toBe(net.dealerA.id);
    expect(l.acceptanceStatus).toBe("ACCEPTED");
    expect(l.salespersonId).toBe(net.execA.id);
  });

  it("records consent given at capture", async () => {
    await network();
    await captureLead(lead({ consent: true }), ctx(null));
    expect((await prisma.crmCustomer.findFirstOrThrow()).consent).toBe(true);
  });
});

describe("CRM — routing rules (PRD §9)", () => {
  beforeEach(resetDb);

  it("no eligible dealer → unassigned queue (NEW, no dealer)", async () => {
    await network();
    const r = await captureLead(lead({ pinCode: "560001" }), ctx(null));
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    expect(l.dealerId).toBeNull();
    expect(l.status).toBe("NEW");
    const stats = await leadStats(await scopeFor((await makeUser("ADMIN")).id));
    expect(stats.unassigned).toBe(1);
  });

  it("skips inactive dealers, full dealers and dealers not authorised for the model", async () => {
    const inactive = await makeDealer("IN", { active: false });
    const full = await makeDealer("FULL", { leadCapacity: 0 });
    const cargoOnly = await makeDealer("CARGO", { authorizedModels: "Cargo" });
    const ok = await makeDealer("OK");
    for (const d of [inactive, full, cargoOnly]) await mapPin("400001", d.id, true);
    await mapPin("400001", ok.id, false);
    const r = await captureLead(lead({ pinCode: "400001", interestedModel: "City" }), ctx(null));
    expect(r.dealer).toBe(ok.name);
  });

  it("prefers the dealer the customer already dealt with", async () => {
    const net = await network();
    const first = await captureLead(lead(), ctx(null));
    await assignLead(net.s.central, first.id, net.dealerB.id, "Customer prefers B");
    const second = await captureLead(lead({ source: "Referral" }), ctx(null));
    expect(second.dealer).toBe(net.dealerB.name);
  });
});

describe("CRM — dealer acceptance (PRD §9.6)", () => {
  beforeEach(resetDb);

  it("accept → ACCEPTED with history", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx(null));
    await respondToAssignment(net.s.ownerA, r.id, { accept: true });
    const l = await getLead(net.s.ownerA, r.id);
    expect(l.acceptanceStatus).toBe("ACCEPTED");
    expect(l.status).toBe("ACCEPTED");
    expect(l.assignments[0].response).toBe("ACCEPTED");
  });

  it("reject needs a reason, then re-routes to the next dealer and never back", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx(null));
    await expect(respondToAssignment(net.s.ownerA, r.id, { accept: false })).rejects.toThrow(/reason/);
    await respondToAssignment(net.s.ownerA, r.id, { accept: false, note: "Out of our area" });
    let l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    expect(l.dealerId).toBe(net.dealerB.id);
    expect(l.acceptanceStatus).toBe("PENDING");
    // B rejects too → nobody left → unassigned queue (A is not re-offered)
    await respondToAssignment(net.s.ownerB, r.id, { accept: false, note: "Busy" });
    l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    expect(l.dealerId).toBeNull();
    expect(l.status).toBe("NEW");
  });

  it("a dealer can't accept a lead of another dealer", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx(null));
    await expect(respondToAssignment(net.s.ownerB, r.id, { accept: true })).rejects.toThrow(/not found/i);
  });

  it("times out after the SLA and moves to the next dealer", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx(null));
    await prisma.lead.update({ where: { id: r.id }, data: { assignedAt: new Date(Date.now() - 25 * 3600_000) } });
    expect(await expireStaleAssignments()).toBe(1);
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id }, include: { assignments: { orderBy: { at: "asc" } } } });
    expect(l.dealerId).toBe(net.dealerB.id);
    expect(l.assignments[0].response).toBe("TIMED_OUT");
    expect(await expireStaleAssignments()).toBe(0); // idempotent
  });
});

describe("CRM — record-level access / IDOR (PRD §3.3)", () => {
  beforeEach(resetDb);

  it("a dealer only lists and opens its own leads", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx(null)); // → dealer A
    expect((await listLeads(net.s.ownerA, page, {})).total).toBe(1);
    expect((await listLeads(net.s.ownerB, page, {})).total).toBe(0);
    await expect(getLead(net.s.ownerB, r.id)).rejects.toThrow(/not found/i);
    // asking for another dealer's id explicitly still returns nothing
    expect((await listLeads(net.s.ownerB, page, { dealerId: net.dealerA.id })).total).toBe(0);
    // the unassigned queue is central-only
    expect((await listLeads(net.s.ownerA, page, { unassigned: true })).total).toBe(0);
  });

  it("a sales executive only sees leads assigned to them", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx(null));
    await respondToAssignment(net.s.ownerA, r.id, { accept: true });
    expect((await listLeads(net.s.execA, page, {})).total).toBe(0);
    await setSalesperson(net.s.ownerA, r.id, net.execA.id);
    expect((await listLeads(net.s.execA, page, {})).total).toBe(1);
  });

  it("customer data is scoped too (customer list + Customer 360)", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx(null));
    const custId = (await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).customerId;
    expect((await listCrmCustomers(net.s.ownerB, page)).total).toBe(0);
    await expect(customer360(net.s.ownerB, custId)).rejects.toThrow(/not found/i);
    const c360 = await customer360(net.s.ownerA, custId);
    expect(c360.leads).toHaveLength(1);
  });

  it("a Seeka sales manager sees only the dealers central put them on (a region adds none)", async () => {
    const north = await prisma.region.create({ data: { code: "N", name: "North" } });
    const dn = await makeDealer("DN", { regionId: north.id });
    const ds = await makeDealer("DS");
    await mapPin("110001", dn.id, true);
    await mapPin("600001", ds.id, true);
    await captureLead(lead({ pinCode: "110001" }), ctx(null));
    await captureLead(lead({ pinCode: "600001", mobile: "9111111111" }), ctx(null));
    const rm = await makeUser("CRM", { crmRole: "REGIONAL_MANAGER", regionId: north.id });
    expect((await listLeads(await scopeFor(rm.id), page, {})).rows).toEqual([]); // region alone gives nothing
    await prisma.dealer.update({ where: { id: dn.id }, data: { salesManagerId: rm.id } });
    const res = await listLeads(await scopeFor(rm.id), page, {});
    expect(res.rows.map((x) => x.dealer)).toEqual([dn.name]);
    expect(ds).toBeTruthy();
  });
});

describe("CRM — assignment & lead status rules (PRD §9.3, §10, §23)", () => {
  beforeEach(resetDb);

  it("manual assignment: inactive dealer refused, reason needed to reassign, dealers can't assign", async () => {
    const net = await network();
    const off = await makeDealer("OFF", { active: false });
    const r = await captureLead(lead({ pinCode: "000000" }), ctx(null));
    await expect(assignLead(net.s.central, r.id, off.id, null)).rejects.toThrow(/inactive/);
    await assignLead(net.s.central, r.id, net.dealerA.id, null);
    await expect(assignLead(net.s.central, r.id, net.dealerB.id, null)).rejects.toThrow(/reason/);
    await assignLead(net.s.central, r.id, net.dealerB.id, "Customer moved");
    await expect(assignLead(net.s.ownerB, r.id, net.dealerA.id, "x")).rejects.toThrow(/central/);
    const l = await getLead(net.s.central, r.id);
    expect(l.assignments.map((a) => a.type)).toEqual(["REASSIGN", "MANUAL", "UNASSIGNED"]);
    expect(l.assignments[0].by).toBe(net.s.central.userName);
    expect(await prisma.auditLog.count({ where: { entity: "Lead", entityId: r.id } })).toBeGreaterThan(0);
  });

  it("salesperson must belong to the lead's dealership", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx(null));
    await expect(setSalesperson(net.s.ownerA, r.id, net.ownerB.id)).rejects.toThrow(/salesperson of this dealership/);
    await expect(setSalesperson(net.s.execA, r.id, net.execA.id)).rejects.toThrow(/manager/);
  });

  it("lost needs a reason; converted/assigned are system-only", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx(null));
    await expect(updateLead(net.s.ownerA, r.id, { status: "LOST" })).rejects.toThrow(/lost/);
    await expect(updateLead(net.s.ownerA, r.id, { status: "CONVERTED" })).rejects.toThrow(/automatically/);
    await updateLead(net.s.ownerA, r.id, { status: "LOST", lostReason: "Price too high" });
    await expect(updateLead(net.s.ownerA, r.id, { status: "NEGOTIATION" })).rejects.toThrow(/Re-open/);
    await updateLead(net.s.ownerA, r.id, { status: "CONTACT_PENDING" });
    await updateLead(net.s.ownerA, r.id, { budgetRange: "1–1.5L", financeRequired: true });
    const l = await getLead(net.s.ownerA, r.id);
    expect(l.qualification.budgetRange).toBe("1–1.5L");
    expect(l.qualification.financeRequired).toBe(true);
  });

  it("a departing salesperson's open leads return for reassignment (PRD §6.5)", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx(null));
    await setSalesperson(net.s.ownerA, r.id, net.execA.id);
    await updateUser(net.execA.id, {
      name: net.execA.name, email: net.execA.email, role: "DEALER", disabled: true,
      dealerId: net.dealerA.id, password: "",
    });
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    expect(l.salespersonId).toBeNull();
    const userCrm = await prisma.user.findUniqueOrThrow({ where: { id: net.execA.id } });
    expect(userCrm.crmRole).toBe("SALES_EXECUTIVE"); // role kept when the form omits it
  });
});

describe("CRM — notifications (PRD §19)", () => {
  beforeEach(resetDb);

  it("routing notifies the dealer's users; read state is per user", async () => {
    const net = await network();
    await captureLead(lead(), ctx(null));
    const ownerA = await listNotifications(net.s.ownerA);
    expect(ownerA.some((x) => x.event === "LeadAssigned")).toBe(true);
    expect(await listNotifications(net.s.ownerB)).toHaveLength(0);
    await markAllRead(net.s.ownerA);
    expect((await listNotifications(net.s.ownerA)).every((x) => x.read)).toBe(true);
    // the exec of the same dealer still has their own unread copy
    expect((await listNotifications(net.s.execA)).some((x) => !x.read)).toBe(true);
  });
});
