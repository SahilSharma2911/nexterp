import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, getLead, respondToAssignment } from "@/lib/services/crm-leads";
import { dealerPerformance } from "@/lib/services/crm-performance";
import { testDriveDashboard } from "@/lib/services/crm-dashboards";
import { listFollowUps, scheduleTestDrive } from "@/lib/services/crm-engagement";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// From the 22 Dec review: Seeka-vs-dealer conversion credit, test drives by
// city, website accessories on the lead, and call / WhatsApp follow-ups.

const ctx = { scope: null, createdBy: "tester" };

describe("CRM — 22 Dec review follow-ups", () => {
  beforeEach(resetDb);

  it("a website lead is Seeka's, a dealer walk-in is the dealer's own — and conversion is split", async () => {
    const net = await network();
    const web = await captureLead(lead({ accessories: ["Helmet", "Helmet", " Extended warranty "] }), ctx);
    await respondToAssignment(net.s.ownerA, web.id, { accept: true });
    const walkIn = await captureLead(lead({ mobile: "9123456780", name: "Walk In", source: "Walk-in" }), { scope: net.s.ownerA, createdBy: "Owner A" });
    await prisma.lead.update({ where: { id: walkIn.id }, data: { status: "CONVERTED" } });

    const w = await getLead(net.s.central, web.id);
    expect(w).toMatchObject({ origin: "CENTRAL", accessories: ["Helmet", "Extended warranty"] });
    expect((await getLead(net.s.central, walkIn.id)).origin).toBe("DEALER");

    const perf = await dealerPerformance(net.s.central);
    const a = perf.dealers.find((d) => d.dealerId === net.dealerA.id)!;
    expect(a.seeka).toMatchObject({ leads: 1, converted: 0, conversionPct: 0 });
    expect(a.own).toMatchObject({ leads: 1, converted: 1, conversionPct: 100 });
    expect(perf.totals.own.converted).toBe(1);
  });

  it("test drives are counted per dealer city, today and over the period", async () => {
    const net = await network();
    await prisma.dealer.update({ where: { id: net.dealerA.id }, data: { city: "Pune" } });
    const r = await captureLead(lead(), ctx);
    await respondToAssignment(net.s.ownerA, r.id, { accept: true });
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    const soon = new Date(Date.now() + 5 * 60_000);
    await scheduleTestDrive(net.s.ownerA, { customerId: l.customerId, leadId: r.id, model: "City", scheduledAt: soon.toISOString() });
    const d = await testDriveDashboard(net.s.central, { days: 30 });
    expect(d.byCity).toEqual([expect.objectContaining({ city: "Pune", period: 1 })]);
    expect(d.byCity[0].today).toBeLessThanOrEqual(1);
  });

  it("follow-up rows carry the customer's mobile for one-tap call / WhatsApp", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx);
    await respondToAssignment(net.s.ownerA, r.id, { accept: true });
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    await prisma.followUp.create({ data: { leadId: r.id, customerId: l.customerId, type: "Call", scheduledAt: new Date() } });
    const rows = await listFollowUps(net.s.ownerA, { scope: "pending" });
    expect(rows[0]).toMatchObject({ mobile: "9876543210", customerId: l.customerId });
  });
});
