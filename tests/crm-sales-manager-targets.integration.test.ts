import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { inviteUser } from "@/lib/services/user-invites";
import { assignSalesManager, setTarget } from "@/lib/services/crm-performance";
import { assignLead, captureLead } from "@/lib/services/crm-leads";
import { listSalesManagers, salesManagerDetail } from "@/lib/services/crm-sales-managers";
import {
  getManagerTarget,
  managerActivity,
  progressOf,
  setManagerTarget,
} from "@/lib/services/crm-sales-manager-targets";
import { resetDb } from "./helpers";
import { lead, network, scopeFor } from "./crm-fixtures";

// Central sets a monthly target for each of Seeka's own sales managers; the
// achievement is everything the manager's dealers did that month. Central also
// tracks what each manager has been doing.

const period = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })();
const goal = { period, leads: 4, bookings: 2, deliveries: 1, bookingValue: 200000 };

async function setup() {
  const net = await network();
  const a = await inviteUser(net.s.central, { name: "Priya SM", email: "priya@seeka.test", crmRole: "REGIONAL_MANAGER" }, "http://x");
  const b = await inviteUser(net.s.central, { name: "Rohit SM", email: "rohit@seeka.test", crmRole: "REGIONAL_MANAGER" }, "http://x");
  await assignSalesManager(net.s.central, net.dealerA.id, a.id);
  await assignSalesManager(net.s.central, net.dealerB.id, b.id);
  return { ...net, priya: a.id, rohit: b.id, priyaS: await scopeFor(a.id), rohitS: await scopeFor(b.id) };
}

/** A booking at a dealer, created now. */
async function book(dealerId: string, amount: number, status: "CONFIRMED" | "COMPLETED" | "CANCELLED" = "CONFIRMED") {
  const tag = Math.random().toString(36).slice(2, 10);
  const c = await prisma.crmCustomer.create({ data: { code: `CUS-T-${tag}`, name: "Buyer", mobile: `9${Math.floor(Math.random() * 1e9).toString().padStart(9, "0")}` } });
  return prisma.booking.create({ data: { name: `BKG-T-${Math.random().toString(36).slice(2, 10)}`, customerId: c.id, dealerId, model: "City", amount, status } });
}

describe("Seeka sales manager targets", () => {
  beforeEach(resetDb);

  it("only central can set a manager's target; managers and dealers get 403", async () => {
    const net = await setup();
    await expect(setManagerTarget(net.priyaS, net.priya, goal)).rejects.toMatchObject({ status: 403 });
    await expect(setManagerTarget(net.priyaS, net.rohit, goal)).rejects.toMatchObject({ status: 403 });
    await expect(setManagerTarget(net.s.ownerA, net.priya, goal)).rejects.toMatchObject({ status: 403 });
    const p = await setManagerTarget(net.s.central, net.priya, goal);
    expect(p).toMatchObject({ target: { leads: 4, bookings: 2, deliveries: 1, bookingValue: 200000 } });
    const row = await prisma.salesManagerTarget.findUniqueOrThrow({ where: { userId_period: { userId: net.priya, period } } });
    expect(row.setBy).toBe(net.s.central.userName);
    // Editing replaces it; all blank clears it.
    await setManagerTarget(net.s.central, net.priya, { ...goal, bookings: 5 });
    expect((await prisma.salesManagerTarget.findFirstOrThrow({ where: { userId: net.priya } })).bookings).toBe(5);
    await setManagerTarget(net.s.central, net.priya, { period, leads: null, bookings: null, deliveries: null, bookingValue: null });
    expect(await prisma.salesManagerTarget.count({ where: { userId: net.priya } })).toBe(0);
    // Not a sales manager → 404.
    await expect(setManagerTarget(net.s.central, net.s.ownerA.userId, goal)).rejects.toMatchObject({ status: 404 });
  });

  it("achievement counts only the manager's own dealers", async () => {
    const net = await setup();
    await setManagerTarget(net.s.central, net.priya, goal);
    await setManagerTarget(net.s.central, net.rohit, goal);
    await captureLead(lead({ mobile: "9300000001" }), { scope: net.s.ownerA, createdBy: "A" });
    await captureLead(lead({ mobile: "9300000002" }), { scope: net.s.ownerA, createdBy: "A" });
    await captureLead(lead({ mobile: "9300000003" }), { scope: net.s.ownerB, createdBy: "B" }); // Rohit's dealer
    await book(net.dealerA.id, 100000);
    await book(net.dealerA.id, 50000, "CANCELLED"); // doesn't count
    await book(net.dealerB.id, 900000); // Rohit's dealer

    const p = (await getManagerTarget(net.s.central, net.priya, period)).progress;
    expect(p.actual).toEqual({ leads: 2, bookings: 1, deliveries: 0, bookingValue: 100000 });
    expect(p.metrics.find((m) => m.key === "leads")).toMatchObject({ actual: 2, target: 4, pct: 50 });
    expect(p.metrics.find((m) => m.key === "bookingValue")).toMatchObject({ pct: 50 });
    const r = (await getManagerTarget(net.s.central, net.rohit, period)).progress;
    expect(r.actual).toEqual({ leads: 1, bookings: 1, deliveries: 0, bookingValue: 900000 });

    // The list carries it too, with "target not set" for anyone without one.
    await prisma.salesManagerTarget.deleteMany({ where: { userId: net.rohit } });
    const list = await listSalesManagers(net.s.central, period);
    expect(list.rows.find((x) => x.id === net.priya)?.managerTarget).toMatchObject({ actual: { leads: 2 }, status: expect.not.stringMatching("NO_TARGET") });
    expect(list.rows.find((x) => x.id === net.rohit)?.managerTarget).toMatchObject({ status: "NO_TARGET", target: null });
    // Detail: same target plus a 6-month trend ending this month.
    const d = await salesManagerDetail(net.s.central, net.priya, period);
    expect(d.managerTarget.actual.bookings).toBe(1);
    expect(d.trend).toHaveLength(6);
    expect(d.trend[5]).toMatchObject({ period, actual: { leads: 2 } });
    expect(d.canSetManagerTarget).toBe(true);
  });

  it("a manager reads their own target but not another manager's", async () => {
    const net = await setup();
    await setManagerTarget(net.s.central, net.priya, goal);
    const mine = await getManagerTarget(net.priyaS, net.priya, period);
    expect(mine).toMatchObject({ canEdit: false, progress: { target: { leads: 4 } } });
    await expect(getManagerTarget(net.priyaS, net.rohit, period)).rejects.toMatchObject({ status: 404 });
    await expect(getManagerTarget(net.s.ownerA, net.priya, period)).rejects.toMatchObject({ status: 404 });
    expect((await salesManagerDetail(net.priyaS, net.priya, period)).canSetManagerTarget).toBe(false);
  });

  it("activity feed shows the manager's lead routing and dealer targets, newest first, filterable", async () => {
    const net = await setup();
    const r = await captureLead(lead({ mobile: "9300000009", pinCode: "999999" }), { scope: null, createdBy: "Web" }); // unassigned
    // Central routes it to Priya's second dealer; she moves it between her own dealers.
    const dealerC = await prisma.dealer.create({ data: { code: "DLR-C", name: "Dealer DLR-C", lifecycleStatus: "ACTIVE" } });
    await assignSalesManager(net.s.central, dealerC.id, net.priya);
    await assignLead(net.s.central, r.id, dealerC.id);
    await assignLead(await scopeFor(net.priya), r.id, net.dealerA.id, "Nearer");
    await setTarget(net.priyaS, { dealerId: net.dealerA.id, period, leads: 10, testDrives: 4, bookings: 3, deliveries: 2 });
    await setTarget(net.s.central, { dealerId: net.dealerB.id, period, leads: 1, testDrives: 1, bookings: 1, deliveries: 1 }); // not Priya's doing

    const feed = await managerActivity(net.s.central, net.priya);
    expect(feed.items.map((x) => x.type)).toEqual(["TARGET", "ASSIGNMENT"]);
    expect(feed.items[1].title).toContain(net.dealerA.name);
    expect(feed.items[0].title).toContain(net.dealerA.name);
    expect((await managerActivity(net.s.central, net.priya, { type: "TARGET" })).items).toHaveLength(1);
    expect((await managerActivity(net.s.central, net.priya, { from: "2000-01-01", to: "2000-01-31" })).items).toHaveLength(0);
    // Rohit did nothing; Priya can see her own feed but not his.
    expect((await managerActivity(net.s.central, net.rohit)).items).toHaveLength(0);
    await expect(managerActivity(net.priyaS, net.priya)).resolves.toBeTruthy();
    await expect(managerActivity(net.priyaS, net.rohit)).rejects.toMatchObject({ status: 404 });
    // Last activity shows on central's list.
    const list = await listSalesManagers(net.s.central, period);
    expect(list.rows.find((x) => x.id === net.priya)?.lastActivityAt).toBeTruthy();
    expect(list.rows.find((x) => x.id === net.rohit)?.lastActivityAt).toBeNull();
  });

  it("progress: blank metrics have no goal; pace decides on track / behind", () => {
    const row = { leads: 10, bookings: null, deliveries: null, bookingValue: null, setBy: "C", updatedAt: new Date() };
    const zero = { leads: 0, bookings: 0, deliveries: 0, bookingValue: 0 };
    expect(progressOf("2020-01", null, zero).status).toBe("NO_TARGET");
    const past = progressOf("2020-01", row, { ...zero, leads: 5 });
    expect(past).toMatchObject({ status: "MISSED", pct: 50, metrics: [{ key: "leads" }] });
    expect(progressOf("2020-01", row, { ...zero, leads: 12 })).toMatchObject({ status: "ACHIEVED", pct: 100 });
    expect(progressOf("2999-01", row, { ...zero, leads: 1 }).status).toBe("ON_TRACK");
  });
});
