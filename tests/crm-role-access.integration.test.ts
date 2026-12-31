import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { inviteUser } from "@/lib/services/user-invites";
import { assignSalesManager, dealerPerformance, setTarget } from "@/lib/services/crm-performance";
import {
  assignLead, captureLead, getLead, leadStats, listLeads, listSalespeople as leadSalespeople, respondToAssignment,
} from "@/lib/services/crm-leads";
import { assertCustomer } from "@/lib/crm-scope";
import { createFollowUp, customer360, listFollowUps } from "@/lib/services/crm-engagement";
import { listBookings } from "@/lib/services/crm-sales";
import { createComplaint, listComplaints, ticketContext } from "@/lib/services/crm-complaints";
import { COMPLAINT_CATEGORIES } from "@/lib/complaint-rules";
import { networkAnalytics, dealerAnalytics } from "@/lib/services/crm-insights";
import { crmOverview } from "@/lib/services/crm-overview";
import { routingDashboard } from "@/lib/services/crm-dashboards";
import { dealerOptions } from "@/lib/services/dealers";
import { listSalespeople } from "@/lib/services/crm-salespeople";
import { listSalesManagers, salesManagerDetail } from "@/lib/services/crm-sales-managers";
import { addPinCode, listPinCodes, requireNetworkRead } from "@/lib/services/crm-geo";
import { getRoutingSettings } from "@/lib/services/crm-routing-settings";
import { saveMessageTemplate } from "@/lib/services/crm-message-templates";
import { listPrices, upsertPrice } from "@/lib/services/crm-sales";
import { getWhatsAppSettings } from "@/lib/services/whatsapp";
import { listTeam } from "@/lib/services/user-invites";
import { createApiKey, listApiKeys } from "@/lib/services/crm-public";
import { findDuplicates } from "@/lib/services/crm-duplicates";
import { createDirectCustomer } from "@/lib/services/crm-direct-customers";
import { notify } from "@/lib/services/crm-notifications";
import { listNotifications } from "@/lib/services/notifications";
import { resetDb } from "./helpers";
import { lead, network, scopeFor } from "./crm-fixtures";

// The access rule, role by role:
//  • Seeka central sees and does everything (incl. the unassigned queue).
//  • A dealer (owner / manager) sees only its own dealership; a sales exec only
//    the leads assigned to them.
//  • A Seeka sales manager sees only the dealers central put them on — no
//    unassigned queue, no other dealer, no network configuration.

const page = { page: 1, limit: 100, search: "", sort: "" };
const period = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })();
const target = (dealerId: string) => ({ dealerId, period, leads: 10, testDrives: 4, bookings: 3, deliveries: 2 });

async function world() {
  const net = await network();
  const priya = await inviteUser(net.s.central, { name: "Priya SM", email: "priya@seeka.test", crmRole: "REGIONAL_MANAGER" }, "http://x");
  const rohit = await inviteUser(net.s.central, { name: "Rohit SM", email: "rohit@seeka.test", crmRole: "REGIONAL_MANAGER" }, "http://x");
  await assignSalesManager(net.s.central, net.dealerA.id, priya.id);
  await assignSalesManager(net.s.central, net.dealerB.id, rohit.id);
  const mgr = await scopeFor(priya.id);

  const leadA = await captureLead(lead({ mobile: "9400000001" }), { scope: net.s.ownerA, createdBy: "Owner A" });
  const leadExec = await captureLead(lead({ mobile: "9400000002" }), { scope: net.s.execA, createdBy: "Exec A" });
  const leadB = await captureLead(lead({ mobile: "9400000003" }), { scope: net.s.ownerB, createdBy: "Owner B" });
  const loose = await captureLead(lead({ mobile: "9400000004", pinCode: "999999" }), { scope: null, createdBy: "Web" }); // unassigned
  const cust = async (id: string) => (await prisma.lead.findUniqueOrThrow({ where: { id } })).customerId;
  return {
    ...net, mgr, priya: priya.id, rohit: rohit.id,
    leadA: leadA.id, leadExec: leadExec.id, leadB: leadB.id, loose: loose.id,
    custA: await cust(leadA.id), custB: await cust(leadB.id), custLoose: await cust(loose.id),
  };
}

const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort();

describe("CRM role access", () => {
  beforeEach(resetDb);

  it("leads: central all + unassigned; dealer own; exec assigned; manager own dealers, no queue", async () => {
    const w = await world();
    expect(ids((await listLeads(w.s.central, page, {})).rows)).toEqual([w.leadA, w.leadExec, w.leadB, w.loose].sort());
    expect(ids((await listLeads(w.s.central, page, { unassigned: true })).rows)).toEqual([w.loose]);
    expect(ids((await listLeads(w.s.ownerA, page, {})).rows)).toEqual([w.leadA, w.leadExec].sort());
    expect(ids((await listLeads(w.s.execA, page, {})).rows)).toEqual([w.leadExec]);
    expect(ids((await listLeads(w.mgr, page, {})).rows)).toEqual([w.leadA, w.leadExec].sort());
    for (const s of [w.s.ownerA, w.s.execA, w.mgr]) {
      expect((await listLeads(s, page, { unassigned: true })).rows).toEqual([]);
      expect((await leadStats(s)).unassigned).toBe(0);
      await expect(getLead(s, w.loose)).rejects.toMatchObject({ status: 404 });
      await expect(getLead(s, w.leadB)).rejects.toMatchObject({ status: 404 });
    }
    expect((await leadStats(w.s.central)).unassigned).toBe(1);
  });

  it("customers, follow-ups, bookings, tickets: only the viewer's own dealers", async () => {
    const w = await world();
    await createFollowUp(w.s.ownerB, { leadId: w.leadB, customerId: w.custB, type: "Call", scheduledAt: new Date(Date.now() + 86400_000).toISOString() });
    await createFollowUp(w.s.ownerA, { leadId: w.leadA, customerId: w.custA, type: "Call", scheduledAt: new Date(Date.now() + 86400_000).toISOString() });
    await prisma.booking.create({ data: { name: "BKG-T-B", customerId: w.custB, dealerId: w.dealerB.id, leadId: w.leadB, model: "City", amount: 100000, status: "CONFIRMED" } });
    await prisma.booking.create({ data: { name: "BKG-T-A", customerId: w.custA, dealerId: w.dealerA.id, leadId: w.leadA, model: "City", amount: 100000, status: "CONFIRMED" } });
    const t = { category: COMPLAINT_CATEGORIES[0], priority: "MEDIUM" as const };
    await createComplaint(w.s.ownerB, { ...t, customerId: w.custB, subject: "B ticket" });
    await createComplaint(w.s.ownerA, { ...t, customerId: w.custA, subject: "A ticket" });

    for (const s of [w.s.ownerA, w.mgr]) {
      await expect(assertCustomer(s, w.custB)).rejects.toMatchObject({ status: 404 });
      await expect(assertCustomer(s, w.custLoose)).rejects.toMatchObject({ status: 404 });
      await expect(customer360(s, w.custB)).rejects.toMatchObject({ status: 404 });
      await assertCustomer(s, w.custA);
      expect((await listFollowUps(s)).map((f) => f.leadId)).toEqual([w.leadA]);
      expect((await listBookings(s)).map((b) => b.name)).toEqual(["BKG-T-A"]);
      expect((await listComplaints(s)).rows.map((r) => r.subject)).toEqual(["A ticket"]);
    }
    expect((await listBookings(w.s.central)).map((b) => b.name).sort()).toEqual(["BKG-T-A", "BKG-T-B"]);
    expect((await listComplaints(w.s.central)).rows).toHaveLength(2);
  });

  it("a shared customer's other-dealer bookings stay out of the ticket form", async () => {
    const w = await world();
    // Dealer A captures the same person dealer B already sold to.
    await prisma.booking.create({ data: { name: "BKG-T-B", customerId: w.custB, dealerId: w.dealerB.id, leadId: w.leadB, model: "City", amount: 1, status: "CONFIRMED" } });
    await captureLead(lead({ mobile: "9400000003" }), { scope: w.s.ownerA, createdBy: "Owner A" });
    expect((await ticketContext(w.s.ownerA, w.custB)).bookings).toEqual([]);
    expect((await ticketContext(w.s.central, w.custB)).bookings).toHaveLength(1);
  });

  it("adding a customer another dealer already has doesn't reveal who they are", async () => {
    const w = await world();
    const b = await prisma.crmCustomer.findUniqueOrThrow({ where: { id: w.custB } });
    await prisma.crmCustomer.update({ where: { id: w.custB }, data: { name: "Secret Sharma" } });
    const err = await createDirectCustomer(w.s.ownerA, {
      name: "Someone", mobile: b.mobile, email: "someone@example.test", pinCode: "411001",
    } as never).catch((e) => e);
    expect(err).toMatchObject({ status: 409 });
    expect(String(err.message)).not.toContain("Secret Sharma");
    expect(String(err.message)).not.toContain(b.code);
  });

  it("lead history names other dealerships only for central", async () => {
    const w = await world();
    // Routed to A (primary for 411001); A rejects → goes to B.
    const r = await captureLead(lead({ mobile: "9400000009" }), { scope: null, createdBy: "Web" });
    await respondToAssignment(w.s.ownerA, r.id, { accept: false, note: "Too far" });
    const seenByB = await getLead(w.s.ownerB, r.id);
    expect(JSON.stringify(seenByB.assignments)).not.toContain(w.dealerA.name);
    expect(JSON.stringify((await getLead(w.s.central, r.id)).assignments)).toContain(w.dealerA.name);
  });

  it("performance, analytics, overview: own dealers only, no network totals", async () => {
    const w = await world();
    const perfA = await dealerPerformance(w.s.ownerA, period);
    expect(perfA.dealers.map((d) => d.dealerId)).toEqual([w.dealerA.id]);
    expect(perfA).toMatchObject({ canSetTargets: false, canAssignManagers: false, salesManagers: [] });
    const perfM = await dealerPerformance(w.mgr, period);
    expect(perfM.dealers.map((d) => d.dealerId)).toEqual([w.dealerA.id]);
    expect(perfM).toMatchObject({ canSetTargets: true, canAssignManagers: false, salesManagers: [] });
    expect(perfM.totals.leads).toBe(2);
    expect((await dealerPerformance(w.s.central, period)).totals.leads).toBe(3);
    await setTarget(w.mgr, target(w.dealerA.id));
    await expect(setTarget(w.mgr, target(w.dealerB.id))).rejects.toMatchObject({ status: 403 });
    await expect(setTarget(w.s.ownerA, target(w.dealerA.id))).rejects.toMatchObject({ status: 403 });

    await expect(networkAnalytics(w.s.ownerA)).rejects.toMatchObject({ status: 403 });
    const net = await networkAnalytics(w.mgr);
    expect(net.totals.leads).toBe(2);
    expect((await networkAnalytics(w.s.central)).totals.leads).toBe(4);
    await expect(dealerAnalytics(w.s.ownerA, { dealerId: w.dealerB.id })).rejects.toMatchObject({ status: 403 });
    await expect(dealerAnalytics(w.mgr, { dealerId: w.dealerB.id })).rejects.toMatchObject({ status: 403 });

    for (const s of [w.s.ownerA, w.mgr]) {
      const o = await crmOverview(s);
      expect(o.kpis.leads).toBe(2);
      expect(o.attention.map((a) => a.key)).not.toContain("unassigned");
      expect(o.dealers.every((d) => d.id === w.dealerA.id)).toBe(true);
    }
    expect((await crmOverview(w.s.central)).attention.find((a) => a.key === "unassigned")?.count).toBe(1);
  });

  it("dealer pickers and salespeople: own dealers only", async () => {
    const w = await world();
    expect((await dealerOptions(w.mgr.dealerIds)).map((d) => d.id)).toEqual([w.dealerA.id]);
    expect((await dealerOptions(w.s.ownerA.dealerIds)).map((d) => d.id)).toEqual([w.dealerA.id]);
    expect((await dealerOptions(w.s.central.dealerIds)).map((d) => d.id).sort()).toEqual([w.dealerA.id, w.dealerB.id].sort());

    await expect(leadSalespeople(w.s.ownerA, w.dealerB.id)).rejects.toMatchObject({ status: 403 });
    await expect(leadSalespeople(w.mgr, w.dealerB.id)).rejects.toMatchObject({ status: 403 });
    const team = await listSalespeople(w.mgr, {});
    expect(team.rows.every((r) => r.dealerId === w.dealerA.id)).toBe(true);
    expect(team.dealers.map((d) => d.id)).toEqual([w.dealerA.id]);
    await expect(listSalespeople(w.mgr, { dealerId: w.dealerB.id })).rejects.toMatchObject({ status: 403 });
  });

  it("a sales manager sees only themself among the managers, and no unassigned to-do", async () => {
    const w = await world();
    await expect(listSalesManagers(w.mgr, period)).rejects.toMatchObject({ status: 403 });
    await expect(salesManagerDetail(w.mgr, w.rohit, period)).rejects.toMatchObject({ status: 404 });
    const me = await salesManagerDetail(w.mgr, w.priya, period);
    expect(me.tasks.map((t) => t.kind)).not.toContain("UNASSIGNED");
    expect(me.dealers.map((d) => d.id)).toEqual([w.dealerA.id]);
  });

  it("configuration refuses dealers and sales managers", async () => {
    const w = await world();
    for (const s of [w.s.ownerA, w.mgr]) {
      expect(() => requireNetworkRead(s)).toThrow();
      await expect(routingDashboard(s)).rejects.toMatchObject({ status: 403 });
      await expect(getRoutingSettings(s)).rejects.toMatchObject({ status: 403 });
      await expect(saveMessageTemplate(s, { key: "LeadAssigned", name: "x", body: "y", active: true } as never)).rejects.toMatchObject({ status: 403 });
      await expect(upsertPrice(s, { model: "City", exShowroom: 1, maxDiscount: 0 })).rejects.toMatchObject({ status: 403 });
      await expect(getWhatsAppSettings(s)).rejects.toMatchObject({ status: 403 });
      await expect(findDuplicates(s)).rejects.toMatchObject({ status: 403 });
      await expect(addPinCode(s, { pinCode: "400001", dealerId: w.dealerA.id })).rejects.toMatchObject({ status: 403 });
    }
    // Reading prices is fine (quotations need them).
    await expect(listPrices()).resolves.toBeTruthy();
    // Team logins / API keys: a dealer owner manages only its own; a manager none.
    await expect(listTeam(w.mgr)).rejects.toMatchObject({ status: 403 });
    await expect(listApiKeys(w.mgr)).rejects.toMatchObject({ status: 403 });
    expect((await listTeam(w.s.ownerA)).members.every((m) => m.dealerId === w.dealerA.id)).toBe(true);
    await createApiKey(w.s.central, { name: "B site", source: "Website", dealerId: w.dealerB.id });
    await createApiKey(w.s.ownerA, { name: "A site", source: "Website" });
    expect((await listApiKeys(w.s.ownerA)).map((k) => k.name)).toEqual(["A site"]);
  });

  it("only central works the unassigned queue; a manager moves leads only between their own dealers", async () => {
    const w = await world();
    await expect(assignLead(w.mgr, w.loose, w.dealerA.id)).rejects.toMatchObject({ status: 404 });
    await expect(assignLead(w.s.ownerA, w.loose, w.dealerA.id)).rejects.toMatchObject({ status: 403 });
    await expect(assignLead(w.mgr, w.leadA, w.dealerB.id, "x")).rejects.toMatchObject({ status: 403 });
    await assignLead(w.s.central, w.loose, w.dealerA.id);
    expect(ids((await listLeads(w.mgr, page, {})).rows)).toContain(w.loose);
  });

  it("central can add the lead's PIN to the dealer's coverage while assigning; nobody else can", async () => {
    const w = await world();
    await expect(assignLead(w.mgr, w.leadA, w.dealerA.id, "x", { addPinToCoverage: true })).rejects.toMatchObject({ status: 403 });
    await expect(assignLead(w.s.ownerA, w.leadA, w.dealerA.id, "x", { addPinToCoverage: true })).rejects.toMatchObject({ status: 403 });

    const r = await assignLead(w.s.central, w.loose, w.dealerB.id, null, { addPinToCoverage: true });
    expect(r.pinAdded).toBe("999999");
    const pins = (await listPinCodes()).filter((p) => p.pinCode === "999999");
    expect(pins).toMatchObject([{ dealerId: w.dealerB.id, isPrimary: true }]); // no primary before → primary
    // The next lead from that PIN routes to dealer B automatically.
    const next = await captureLead(lead({ mobile: "9400000010", pinCode: "999999" }), { scope: null, createdBy: "Web" });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: next.id } })).dealerId).toBe(w.dealerB.id);
    // Already served → nothing added.
    const again = await captureLead(lead({ mobile: "9400000011", pinCode: "999999" }), { scope: null, createdBy: "Web" });
    await prisma.lead.update({ where: { id: again.id }, data: { dealerId: null } });
    expect((await assignLead(w.s.central, again.id, w.dealerB.id, null, { addPinToCoverage: true })).pinAdded).toBeNull();
  });

  it("the header bell never shows a sales manager central's CRM broadcasts", async () => {
    const w = await world();
    await notify({ event: "LeadUnassigned", message: "A lead has no dealer", entityType: "Lead", entityId: w.loose });
    const viewer = (id: string) => ({ id, role: "CRM" as const, n: ["crm", "dms"] as never });
    expect((await listNotifications(viewer(w.priya))).some((n) => n.message === "A lead has no dealer")).toBe(false);
    expect((await listNotifications(viewer(w.central.id))).some((n) => n.message === "A lead has no dealer")).toBe(true);
  });

  it("a sales manager's own lead goes to the dealer they pick — only one of theirs, never routing", async () => {
    const w = await world();
    await expect(captureLead(lead({ mobile: "9400000011" }), { scope: w.mgr, createdBy: "Priya SM" })).rejects.toMatchObject({ status: 422 });
    await expect(captureLead(lead({ mobile: "9400000012" }), { scope: w.mgr, createdBy: "Priya SM", forDealerId: w.dealerB.id })).rejects.toMatchObject({ status: 403 });
    expect(await prisma.crmCustomer.count({ where: { mobile: { in: ["9400000011", "9400000012"] } } })).toBe(0); // refused before anything is saved

    const r = await captureLead(lead({ mobile: "9400000013", pinCode: "999999" }), { scope: w.mgr, createdBy: "Priya SM", forDealerId: w.dealerA.id });
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    expect(l).toMatchObject({ dealerId: w.dealerA.id, status: "ASSIGNED", acceptanceStatus: "PENDING", origin: "CENTRAL" });
    expect(ids((await listLeads(w.mgr, page, {})).rows)).toContain(r.id); // stays in their sight
    // Anyone else's pick is ignored — their leads follow the normal rules.
    const own = await captureLead(lead({ mobile: "9400000014" }), { scope: w.s.ownerA, createdBy: "Owner A", forDealerId: w.dealerB.id });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: own.id } })).dealerId).toBe(w.dealerA.id);
  });
});
