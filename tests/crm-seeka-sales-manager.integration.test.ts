import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { inviteUser } from "@/lib/services/user-invites";
import { assignSalesManager, dealerPerformance, setTarget } from "@/lib/services/crm-performance";
import { assignLead, captureLead, listLeads } from "@/lib/services/crm-leads";
import { resetDb } from "./helpers";
import { lead, network, scopeFor } from "./crm-fixtures";

// Seeka has a few sales managers; central puts each on some dealers. A manager
// sees those dealers' performance, sets and tracks their targets, and routes
// leads between them — never the unassigned queue (central's) or anyone else's dealers.

const page = { page: 1, limit: 50, search: "", sort: "" };
const period = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })();
const target = (dealerId: string) => ({ dealerId, period, leads: 20, testDrives: 8, bookings: 5, deliveries: 4 });

async function setup() {
  const net = await network();
  const made = await inviteUser(net.s.central, { name: "Priya SM", email: "priya@seeka.test", crmRole: "REGIONAL_MANAGER" }, "http://x");
  await assignSalesManager(net.s.central, net.dealerA.id, made.id);
  return { ...net, mgrId: made.id, mgr: await scopeFor(made.id) };
}

describe("Seeka sales managers", () => {
  beforeEach(resetDb);

  it("central creates one from Team & logins — no dealership, no region; a dealer owner can't", async () => {
    const net = await setup();
    const u = await prisma.user.findUniqueOrThrow({ where: { id: net.mgrId } });
    expect(u).toMatchObject({ role: "CRM", crmRole: "REGIONAL_MANAGER", dealerId: null, regionId: null });
    await expect(inviteUser(net.s.ownerA, { name: "X Y", email: "x@seeka.test", crmRole: "REGIONAL_MANAGER" }, "http://x"))
      .rejects.toMatchObject({ status: 403 });
  });

  it("sees only the dealers central put them on, and can set / change their targets", async () => {
    const net = await setup();
    const perf = await dealerPerformance(net.mgr, period);
    expect(perf.dealers.map((d) => d.dealerId)).toEqual([net.dealerA.id]);
    expect(perf).toMatchObject({ canSetTargets: true, canAssignManagers: false });
    await setTarget(net.mgr, target(net.dealerA.id));
    await setTarget(net.mgr, { ...target(net.dealerA.id), bookings: 7 }); // change it
    expect((await prisma.dealerTarget.findFirstOrThrow({ where: { dealerId: net.dealerA.id } })).bookings).toBe(7);
    await expect(setTarget(net.mgr, target(net.dealerB.id))).rejects.toMatchObject({ status: 403 });
    await expect(setTarget(net.s.ownerA, target(net.dealerA.id))).rejects.toMatchObject({ status: 403 }); // dealers can't
    await expect(assignSalesManager(net.mgr, net.dealerB.id, net.mgrId)).rejects.toMatchObject({ status: 403 }); // only central
  });

  it("routes leads only between their own dealers — the unassigned queue is central's", async () => {
    const net = await setup();
    const r = await captureLead(lead({ mobile: "9500000001", pinCode: "999999" }), { scope: null, createdBy: "Web" }); // no dealer for this PIN
    expect((await listLeads(net.mgr, page, { unassigned: true })).rows).toEqual([]);
    expect((await listLeads(net.mgr, page, {})).rows.map((x) => x.id)).not.toContain(r.id);
    await expect(assignLead(net.mgr, r.id, net.dealerA.id)).rejects.toMatchObject({ status: 404 });
    // Central routes it to dealer A → now the manager can work it.
    await assignLead(net.s.central, r.id, net.dealerA.id);
    await expect(assignLead(net.mgr, r.id, net.dealerB.id)).rejects.toMatchObject({ status: 403 });
    // With a second dealer of their own they may move it A → C.
    const dealerC = await prisma.dealer.create({ data: { code: "DLR-C", name: "Dealer DLR-C", lifecycleStatus: "ACTIVE" } });
    await assignSalesManager(net.s.central, dealerC.id, net.mgrId);
    const mgr2 = await scopeFor(net.mgrId);
    await assignLead(mgr2, r.id, dealerC.id, "Closer showroom");
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).dealerId).toBe(dealerC.id);
    // Dealer B's leads stay out of sight.
    await captureLead(lead({ mobile: "9500000002" }), { scope: net.s.ownerB, createdBy: "B" });
    expect((await listLeads(net.mgr, page, {})).rows.every((x) => x.dealer !== net.dealerB.name)).toBe(true);
  });

  it("a region on the login no longer adds dealers — only central's assignment counts", async () => {
    const net = await setup();
    const region = await prisma.region.create({ data: { name: "West", code: "WEST" } });
    await prisma.dealer.update({ where: { id: net.dealerB.id }, data: { regionId: region.id } });
    await prisma.user.update({ where: { id: net.mgrId }, data: { regionId: region.id } });
    const s = await scopeFor(net.mgrId);
    expect(s.dealerIds).toEqual([net.dealerA.id]);
  });
});
