import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, respondToAssignment, setSalesperson } from "@/lib/services/crm-leads";
import { createBooking, updateBooking } from "@/lib/services/crm-sales";
import { createComplaint } from "@/lib/services/crm-complaints";
import { dealerPerformance, setTarget } from "@/lib/services/crm-performance";
import { dealerAnalytics, networkAnalytics } from "@/lib/services/crm-insights";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// Two analytics screens: Network Analytics (Seeka central — every dealer) and
// Dealer Analytics (one dealership — its own funnel, targets and salespeople).

const ctx = { scope: null, createdBy: "tester" };
const period = () => {
  const d = new Date(Date.now() + 5.5 * 3600_000);
  return d.toISOString().slice(0, 7);
};

async function seed() {
  const net = await network();
  // Two Seeka leads for dealer A (one booked + delivered), one rejected by A → B.
  const l1 = await captureLead(lead({ mobile: "9000000001", source: "Website", city: "Pune" }), ctx);
  await respondToAssignment(net.s.ownerA, l1.id, { accept: true });
  await setSalesperson(net.s.ownerA, l1.id, net.execA.id);
  const c1 = (await prisma.lead.findUniqueOrThrow({ where: { id: l1.id } })).customerId;
  const b = await createBooking(net.s.execA, { customerId: c1, leadId: l1.id, model: "City", amount: 5000 });
  await updateBooking(net.s.ownerA, b.id, { status: "CONFIRMED", paymentStatus: "Token received" });
  await prisma.booking.update({ where: { id: b.id }, data: { status: "COMPLETED" } });
  await prisma.lead.update({ where: { id: l1.id }, data: { status: "CONVERTED" } });

  const l2 = await captureLead(lead({ mobile: "9000000002", source: "Google Ads" }), ctx);
  await respondToAssignment(net.s.ownerA, l2.id, { accept: false, note: "Too far" });

  // Dealer A's own walk-in, plus a ticket past its SLA.
  const own = await captureLead(lead({ mobile: "9000000003", source: "Walk-in" }), { scope: net.s.ownerA, createdBy: "Owner A" });
  const c3 = (await prisma.lead.findUniqueOrThrow({ where: { id: own.id } })).customerId;
  const t = await createComplaint(net.s.ownerA, { customerId: c3, category: "BATTERY", priority: "HIGH", subject: "Range dropped" });
  await prisma.crmComplaint.update({ where: { id: t.id }, data: { dueAt: new Date(Date.now() - 3600_000) } });

  await setTarget(net.s.central, { dealerId: net.dealerA.id, period: period(), leads: 4, testDrives: 0, bookings: 1, deliveries: 1 });
  return { net, l1, l2, own };
}

describe("CRM — network analytics (Seeka central)", () => {
  beforeEach(resetDb);

  it("ranks dealers with Seeka vs own leads, rejections, tickets past SLA and this month's target", async () => {
    const { net } = await seed();
    const n = await networkAnalytics(net.s.central);

    expect(n.totals).toMatchObject({ leads: 3, converted: 1, bookings: 1, deliveries: 1, ticketsPastSla: 1 });
    expect(n.totals.seeka).toMatchObject({ leads: 2, converted: 1 });
    expect(n.totals.own).toMatchObject({ leads: 1, converted: 0 });
    expect(n.funnel.map((s) => [s.key, s.count])).toEqual([
      ["captured", 3], ["accepted", 2], ["contacted", 1], ["testDrive", 1], ["quoted", 1], ["booked", 1], ["delivered", 1],
    ]);

    const a = n.dealers.find((d) => d.dealerId === net.dealerA.id)!;
    expect(a).toMatchObject({ seeka: { leads: 1, converted: 1 }, own: { leads: 1, converted: 0 }, rejected: 1, accepted: 1, bookings: 1, deliveries: 1, openTickets: 1, ticketsPastSla: 1 });
    expect(a.target?.status).toBeDefined();
    expect(n.dealers[0].dealerId).toBe(net.dealerA.id); // best conversion first
    expect(n.bySource.find((x) => x.source === "Website")).toMatchObject({ leads: 1, converted: 1, conversionPct: 100 });
    expect(n.byCity.find((x) => x.name === "Pune")?.leads).toBe(1);
    expect(n.trend).toHaveLength(6);
    expect(n.trend.at(-1)).toMatchObject({ leads: 3, bookings: 1, deliveries: 1 });

    // filters
    expect((await networkAnalytics(net.s.central, { dealerId: net.dealerB.id })).totals.leads).toBe(1);
    expect((await networkAnalytics(net.s.central, { source: "Walk-in" })).totals.leads).toBe(1);
  });

  it("is for central / region only", async () => {
    const { net } = await seed();
    await expect(networkAnalytics(net.s.ownerA)).rejects.toThrow(/central team/);
    await expect(networkAnalytics(net.s.execA)).rejects.toThrow(/central team/);
  });
});

describe("CRM — dealer analytics (one dealership)", () => {
  beforeEach(resetDb);

  it("a dealer owner sees only their own funnel, targets month by month and salespeople", async () => {
    const { net } = await seed();
    const d = await dealerAnalytics(net.s.ownerA);

    expect(d.dealer?.id).toBe(net.dealerA.id);
    expect(d.options.dealers).toEqual([]); // can't switch dealers
    expect(d.totals).toMatchObject({ leads: 2, converted: 1, bookings: 1, deliveries: 1, openTickets: 1, ticketsPastSla: 1 });
    expect(d.targets).toHaveLength(6);
    expect(d.targets.at(-1)).toMatchObject({ period: period(), actual: { leads: 2, bookings: 1, deliveries: 1 }, target: { leads: 4, bookings: 1, deliveries: 1 } });

    const exec = d.salespeople.find((p) => p.id === net.execA.id)!;
    expect(exec).toMatchObject({ leads: 1, bookings: 1, converted: 1, conversionPct: 100 });
    expect(d.salespeople.find((p) => p.id === null)).toMatchObject({ name: "Not assigned yet", leads: 1 });
    expect(d.tickets.byStage.reduce((a, s) => a + s.count, 0)).toBe(1);

    // asking for another dealer is refused
    await expect(dealerAnalytics(net.s.ownerA, { dealerId: net.dealerB.id })).rejects.toThrow(/Not your dealership/);
    // salesperson filter
    expect((await dealerAnalytics(net.s.ownerA, { salespersonId: net.execA.id })).totals.leads).toBe(1);
  });

  it("central can open any dealer; a sales executive sees only their own row", async () => {
    const { net } = await seed();
    const b = await dealerAnalytics(net.s.central, { dealerId: net.dealerB.id });
    expect(b.dealer?.id).toBe(net.dealerB.id);
    expect(b.totals.leads).toBe(1);
    expect(b.options.dealers.map((x) => x.id).sort()).toEqual([net.dealerA.id, net.dealerB.id].sort());

    const e = await dealerAnalytics(net.s.execA);
    expect(e.salespeople.map((p) => p.id)).toEqual([net.execA.id]);
    expect(e.options.salespeople).toEqual([]);
  });
});

describe("CRM analytics — trend over the picked dates and change vs the period before", () => {
  beforeEach(resetDb);
  const DAY = 86400_000;
  const istDate = (msAgo: number) => new Date(Date.now() + 5.5 * 3600_000 - msAgo).toISOString().slice(0, 10);

  it("network: day-by-day series for the last 7 days and totals for the 7 days before", async () => {
    const { net, l2 } = await seed();
    const from = istDate(6 * DAY);
    const n = await networkAnalytics(net.s.central, { from });
    expect(n.seriesUnit).toBe("day");
    expect(n.series).toHaveLength(7);
    expect(n.series.reduce((a, p) => a + p.leads, 0)).toBe(n.totals.leads);
    expect(n.series.reduce((a, p) => a + p.bookings, 0)).toBe(n.totals.bookings);
    expect(n.previous).toMatchObject({ leads: 0, bookings: 0 });

    // A lead from nine days ago moves out of this week and into the one before.
    await prisma.lead.update({ where: { id: l2.id }, data: { createdAt: new Date(Date.now() - 9 * DAY) } });
    const again = await networkAnalytics(net.s.central, { from });
    expect(again.totals.leads).toBe(2);
    expect(again.previous?.leads).toBe(1);
    // No dates picked: six months, nothing to compare with.
    const all = await networkAnalytics(net.s.central);
    expect(all.seriesUnit).toBe("month");
    expect(all.series).toHaveLength(6);
    expect(all.previous).toBeNull();
  });

  it("dealer: own series and previous totals stay inside the dealership", async () => {
    const { net } = await seed();
    const d = await dealerAnalytics(net.s.ownerA, { from: istDate(6 * DAY) });
    expect(d.series.reduce((a, p) => a + p.leads, 0)).toBe(2); // dealer B's lead is not counted
    expect(d.series.reduce((a, p) => a + (p.testDrives ?? 0), 0)).toBeGreaterThanOrEqual(0);
    expect(d.previous).toMatchObject({ leads: 0, converted: 0, bookings: 0 });
    const all = await dealerAnalytics(net.s.ownerA);
    expect(all.previous).toBeNull();
    expect(all.series.reduce((a, p) => a + p.leads, 0)).toBe(2);
  });

  it("dealer performance: day-by-day through the month and last month's totals", async () => {
    const { net, own } = await seed();
    const p = await dealerPerformance(net.s.central);
    expect(p.daily.length).toBeGreaterThanOrEqual(28);
    expect(p.daily.reduce((a, x) => a + x.leads, 0)).toBe(p.totals.leads);
    expect(p.previous).toMatchObject({ leads: 0, bookings: 0 });

    // Move a lead to the middle of last month.
    const [y, m] = p.period.split("-").map(Number);
    await prisma.lead.update({ where: { id: own.id }, data: { createdAt: new Date(Date.UTC(y, m - 2, 15)) } });
    expect((await dealerPerformance(net.s.central)).previous.leads).toBe(1);
    // A dealer owner only sees their own dealership's numbers.
    expect((await dealerPerformance(net.s.ownerB)).previous.leads).toBe(0);
  });
});
