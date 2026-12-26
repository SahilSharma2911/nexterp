import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { captureLead, respondToAssignment } from "@/lib/services/crm-leads";
import { createBooking } from "@/lib/services/crm-sales";
import { dealerDetail } from "@/lib/services/dealers";
import { leadWhere } from "@/lib/crm-access";
import { assignSalesManager, dealerPerformance, setTarget } from "@/lib/services/crm-performance";
import { monthElapsed, targetProgress } from "@/lib/crm-targets";
import { makeVehicle, resetDb } from "./helpers";
import { lead, makeUser, network, scopeFor } from "./crm-fixtures";

// Central assigns a sales manager to each dealer and sets each dealer's
// monthly target; managers see only their dealers; dealers see their own
// number vs target.

const ctx = { scope: null, createdBy: "tester" };
const period = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

describe("target progress (pure)", () => {
  const z = { leads: 0, testDrives: 0, bookings: 0, deliveries: 0 };
  const mid = new Date(2026, 11, 16, 12); // ~half-way through Dec 2026

  it("no target, achieved, on track, behind, missed", () => {
    expect(targetProgress(z, null, "2026-12", mid).status).toBe("NO_TARGET");
    expect(targetProgress(z, z, "2026-12", mid).status).toBe("NO_TARGET");
    const t = { ...z, bookings: 10, deliveries: 4 };
    expect(targetProgress({ ...z, bookings: 10, deliveries: 4 }, t, "2026-12", mid)).toMatchObject({ status: "ACHIEVED", pct: 100 });
    expect(targetProgress({ ...z, bookings: 6, deliveries: 2 }, t, "2026-12", mid)).toMatchObject({ status: "ON_TRACK", pct: 55 });
    expect(targetProgress({ ...z, bookings: 2, deliveries: 0 }, t, "2026-12", mid)).toMatchObject({ status: "BEHIND", pct: 10 });
    expect(targetProgress({ ...z, bookings: 9, deliveries: 4 }, t, "2026-11", mid).status).toBe("MISSED");
    // over-achieving one metric can't hide another
    expect(targetProgress({ ...z, bookings: 30, deliveries: 0 }, t, "2026-12", mid).pct).toBe(50);
  });

  it("month elapsed", () => {
    expect(monthElapsed("2026-11", new Date(2026, 11, 5))).toBe(1);
    expect(monthElapsed("2027-01", new Date(2026, 11, 5))).toBe(0);
    expect(monthElapsed("2026-12", new Date(2026, 11, 16, 12))).toBeCloseTo(0.5, 1);
  });
});

describe("CRM — central sales managers & dealer targets", () => {
  beforeEach(resetDb);

  it("central assigns a sales manager; they see only their dealers' leads", async () => {
    const net = await network();
    const sm = await makeUser("CRM", { crmRole: "REGIONAL_MANAGER", name: "Sales Mgr" });
    const r = await captureLead(lead(), ctx); // routes to dealer A
    await respondToAssignment(net.s.ownerA, r.id, { accept: true });

    expect((await scopeFor(sm.id)).dealerIds).toEqual([]);
    await expect(assignSalesManager(net.s.ownerA, net.dealerA.id, sm.id)).rejects.toThrow();
    await expect(assignSalesManager(net.s.central, net.dealerA.id, net.ownerB.id)).rejects.toThrow(/Sales Manager \(Central\)/);
    await assignSalesManager(net.s.central, net.dealerA.id, sm.id);

    const s = await scopeFor(sm.id);
    expect(s).toMatchObject({ level: "region", dealerIds: [net.dealerA.id] });
    const visible = await prisma.lead.findMany({ where: leadWhere(s) as Prisma.LeadWhereInput, select: { id: true } });
    expect(visible.map((x) => x.id)).toEqual([r.id]);
    expect(await prisma.lead.count({ where: leadWhere(await scopeFor(sm.id)) as Prisma.LeadWhereInput })).toBe(1);
    expect(await prisma.notification.count({ where: { event: "DealerAssignedToYou", recipientUserId: sm.id } })).toBe(1);

    const perf = await dealerPerformance(net.s.central);
    expect(perf.dealers.find((d) => d.dealerId === net.dealerA.id)?.salesManager?.name).toBe("Sales Mgr");
    expect(perf.salesManagers.map((m) => m.id)).toContain(sm.id);
    expect((await dealerPerformance(s)).dealers.map((d) => d.dealerId)).toEqual([net.dealerA.id]);

    await assignSalesManager(net.s.central, net.dealerA.id, null);
    expect((await scopeFor(sm.id)).dealerIds).toEqual([]);
  });

  it("central sees every dealer and sets targets; a dealer sees only its own number vs target", async () => {
    const net = await network();
    const p = period();
    const all = await dealerPerformance(net.s.central, p);
    expect(all.dealers.map((d) => d.dealerId).sort()).toEqual([net.dealerA.id, net.dealerB.id].sort());
    expect(all.targetSummary.withTarget).toBe(0);

    await setTarget(net.s.central, { dealerId: net.dealerA.id, period: p, leads: 1, testDrives: 0, bookings: 0, deliveries: 0 });
    await expect(setTarget(net.s.ownerA, { dealerId: net.dealerA.id, period: p, leads: 99, testDrives: 0, bookings: 0, deliveries: 0 })).rejects.toThrow();
    const r = await captureLead(lead(), ctx);
    await respondToAssignment(net.s.ownerA, r.id, { accept: true });

    const own = await dealerPerformance(net.s.ownerA, p);
    expect(own.dealers).toHaveLength(1);
    expect(own.dealers[0]).toMatchObject({ dealerId: net.dealerA.id, target: { leads: 1 }, progress: { status: "ACHIEVED", pct: 100 } });
    expect(own.canSetTargets).toBe(false);
    expect(own.salesManagers).toEqual([]);
    expect((await dealerPerformance(net.s.central, p)).targetSummary).toMatchObject({ withTarget: 1, achieved: 1 });
  });

  it("the dealer's vehicle list shows who bought each vehicle", async () => {
    const net = await network();
    const r = await captureLead(lead(), ctx);
    await respondToAssignment(net.s.ownerA, r.id, { accept: true });
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    const b = await createBooking(net.s.ownerA, { customerId: l.customerId, leadId: r.id, model: "City", amount: 120000 });
    const sold = await makeVehicle("VIN-SOLD-1", { model: "City" });
    const unsold = await makeVehicle("VIN-FREE-1", { model: "City" });
    await prisma.vehicle.updateMany({ where: { id: { in: [sold.id, unsold.id] } }, data: { dealerId: net.dealerA.id } });
    await prisma.booking.update({ where: { id: b.id }, data: { vehicleId: sold.id } });

    const d = await dealerDetail(net.dealerA.id);
    const byVin = new Map(d!.recentVehicles.map((v) => [v.vin, v.customer]));
    expect(byVin.get("VIN-SOLD-1")).toMatchObject({ id: l.customerId, name: "Ravi Kumar" });
    expect(byVin.get("VIN-FREE-1")).toBeNull();
  });
});
