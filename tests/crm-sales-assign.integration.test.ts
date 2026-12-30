import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, getLead, listLeads, respondToAssignment, setSalesperson, updateLead } from "@/lib/services/crm-leads";
import { autoAssignSalesperson, getAssignSettings, setAssignSettings } from "@/lib/services/crm-sales-assign";
import { resetDb } from "./helpers";
import { lead, makeUser, network, scopeFor } from "./crm-fixtures";

// Inside a dealership: manual vs automatic hand-over of leads to salespeople,
// and the Seeka / dealership + channel filters on the leads list.

const page = { page: 1, limit: 50, search: "", sort: "" };
let n = 0;
const mobile = () => `98${String(10_000_000 + ++n).slice(-8)}`;

async function autoNetwork() {
  const net = await network();
  const execA2 = await makeUser("DEALER", { dealerId: net.dealerA.id, crmRole: "SALES_EXECUTIVE", name: "Exec A2" });
  await prisma.dealer.update({ where: { id: net.dealerA.id }, data: { leadAssignMode: "AUTO" } });
  return { ...net, execA2 };
}

describe("Lead hand-over to salespeople", () => {
  beforeEach(resetDb);

  it("MANUAL (default): a lead the manager adds waits without a salesperson", async () => {
    const net = await network();
    const r = await captureLead(lead({ mobile: mobile() }), { scope: net.s.ownerA, createdBy: "Owner A" });
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    expect(l.dealerId).toBe(net.dealerA.id);
    expect(l.salespersonId).toBeNull();
  });

  it("AUTO: spreads leads to the exec with the fewest open leads, ties to whoever waited longest", async () => {
    const net = await autoNetwork();
    const ids: string[] = [];
    for (let i = 0; i < 4; i++)
      ids.push((await captureLead(lead({ mobile: mobile() }), { scope: net.s.ownerA, createdBy: "Owner A" })).id);
    const owners = await prisma.lead.findMany({ where: { id: { in: ids } }, select: { salespersonId: true } });
    const count = (u: string) => owners.filter((o) => o.salespersonId === u).length;
    expect(count(net.execA.id)).toBe(2);
    expect(count(net.execA2.id)).toBe(2);
    // History records the automatic hand-over.
    const d = await getLead(net.s.ownerA, ids[0]);
    expect(d.assignments.some((a) => a.type === "SALESPERSON_AUTO")).toBe(true);
  });

  it("AUTO: closed leads don't count as load", async () => {
    const net = await autoNetwork();
    const a = await captureLead(lead({ mobile: mobile() }), { scope: net.s.ownerA, createdBy: "Owner A" });
    const first = (await prisma.lead.findUniqueOrThrow({ where: { id: a.id } })).salespersonId!;
    await updateLead(net.s.ownerA, a.id, { status: "LOST", lostReason: "Price too high" });
    const b = await captureLead(lead({ mobile: mobile() }), { scope: net.s.ownerA, createdBy: "Owner A" });
    const second = (await prisma.lead.findUniqueOrThrow({ where: { id: b.id } })).salespersonId!;
    // Both execs have 0 open now; the one who hasn't had a lead goes next.
    expect(second).not.toBe(first);
  });

  it("a lead a salesperson adds stays theirs, even on AUTO", async () => {
    const net = await autoNetwork();
    const r = await captureLead(lead({ mobile: mobile() }), { scope: net.s.execA, createdBy: "Exec A" });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).salespersonId).toBe(net.execA.id);
  });

  it("AUTO: a routed lead is handed out the moment the dealership accepts it", async () => {
    const net = await autoNetwork();
    const r = await captureLead(lead({ mobile: mobile() }), { scope: null, createdBy: "Website" });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).salespersonId).toBeNull(); // still pending
    await respondToAssignment(net.s.ownerA, r.id, { accept: true });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).salespersonId).not.toBeNull();
  });

  it("AUTO with no sales exec: stays unassigned and only the owner / manager are alerted", async () => {
    const net = await network();
    await prisma.user.update({ where: { id: net.execA.id }, data: { disabled: true } });
    await prisma.dealer.update({ where: { id: net.dealerA.id }, data: { leadAssignMode: "AUTO" } });
    const r = await captureLead(lead({ mobile: mobile() }), { scope: net.s.ownerA, createdBy: "Owner A" });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).salespersonId).toBeNull();
    const alerts = await prisma.notification.findMany({ where: { event: "LeadNeedsSalesperson" } });
    expect(alerts.map((a) => a.recipientUserId)).toEqual([net.ownerA.id]);
  });

  it("a manual pick wins and auto never overwrites an owned lead", async () => {
    const net = await autoNetwork();
    const r = await captureLead(lead({ mobile: mobile() }), { scope: net.s.ownerA, createdBy: "Owner A" });
    await setSalesperson(net.s.ownerA, r.id, net.execA2.id);
    expect(await autoAssignSalesperson(r.id)).toBeNull();
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).salespersonId).toBe(net.execA2.id);
    const d = await getLead(net.s.ownerA, r.id);
    expect(d.assignments.find((a) => a.type === "SALESPERSON")?.to).toBe("Exec A2");
  });

  it("settings: owner switches to AUTO and hands out the waiting leads; scope is enforced", async () => {
    const net = await network();
    const a = await captureLead(lead({ mobile: mobile() }), { scope: net.s.ownerA, createdBy: "Owner A" });
    const before = await getAssignSettings(net.s.ownerA, null);
    expect(before).toMatchObject({ mode: "MANUAL", unassigned: 1 });
    const after = await setAssignSettings(net.s.ownerA, null, { mode: "AUTO", assignWaiting: true });
    expect(after).toMatchObject({ mode: "AUTO", unassigned: 0, assigned: 1 });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: a.id } })).salespersonId).toBe(net.execA.id);
    // A sales exec can't change it; an owner can't touch another dealership; central must name one.
    await expect(setAssignSettings(net.s.execA, null, { mode: "MANUAL" })).rejects.toMatchObject({ status: 403 });
    await expect(getAssignSettings(net.s.ownerA, net.dealerB.id)).rejects.toMatchObject({ status: 403 });
    await expect(getAssignSettings(net.s.central, null)).rejects.toMatchObject({ status: 422 });
    expect((await getAssignSettings(net.s.central, net.dealerB.id)).mode).toBe("MANUAL");
  });
});

describe("Leads list — who brought it in, and the channel", () => {
  beforeEach(resetDb);

  it("filters Seeka vs dealership leads and by channel; a dealer website key lands with that dealer", async () => {
    const net = await network();
    await captureLead(lead({ mobile: mobile() }), { scope: net.s.central, createdBy: "Central" }); // Seeka · manual
    await captureLead(lead({ mobile: mobile() }), { scope: null, createdBy: "API", channel: "WEBSITE" }); // Seeka · website
    const own = await captureLead(lead({ mobile: mobile(), source: "Facebook Ads" }), {
      scope: null, createdBy: "Meta", channel: "META", ownerDealerId: net.dealerB.id,
    }); // dealer B · meta
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: own.id } });
    expect(l).toMatchObject({ dealerId: net.dealerB.id, origin: "DEALER", acceptanceStatus: "ACCEPTED", channel: "META" });

    const list = (f: Record<string, string>) => listLeads(net.s.central, page, f).then((r) => r.rows.length);
    expect(await list({ origin: "CENTRAL" })).toBe(2);
    expect(await list({ origin: "DEALER" })).toBe(1);
    expect(await list({ channel: "WEBSITE" })).toBe(1);
    expect(await list({ origin: "DEALER", channel: "META" })).toBe(1);
    expect(await list({ channel: "bogus" })).toBe(3); // unknown value is ignored, not an error
  });

  it("a disabled dealership's own channel falls back to normal routing", async () => {
    const net = await network();
    await prisma.dealer.update({ where: { id: net.dealerB.id }, data: { disabled: true } });
    const r = await captureLead(lead({ mobile: mobile() }), { scope: null, createdBy: "Meta", channel: "META", ownerDealerId: net.dealerB.id });
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    expect(l.origin).toBe("CENTRAL");
    expect(l.dealerId).toBe(net.dealerA.id); // routed by PIN instead
    expect(l.channel).toBe("META");
  });

  it("an exec only ever sees leads of their own dealership through the filters", async () => {
    const net = await network();
    await captureLead(lead({ mobile: mobile() }), { scope: null, createdBy: "Meta", channel: "META", ownerDealerId: net.dealerB.id });
    const s = await scopeFor(net.ownerA.id);
    expect((await listLeads(s, page, { origin: "DEALER" })).rows).toHaveLength(0);
  });
});
