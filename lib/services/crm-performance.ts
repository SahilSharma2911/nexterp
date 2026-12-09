import { prisma } from "@/lib/prisma";
import type {
  CrmPerformance,
  DealerPerfRow,
  TargetValues,
} from "@/modules/crm/performance/schema";

const round1 = (n: number) => Math.round(n * 10) / 10;
function currentPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export async function dealerPerformance(period = currentPeriod()): Promise<CrmPerformance> {
  const [dealers, leadsByStatus, tdByDealer, bkByDealer, overdue, targets] =
    await Promise.all([
      prisma.dealer.findMany({ where: { disabled: false }, select: { id: true, name: true } }),
      prisma.lead.groupBy({ by: ["dealerId", "status"], _count: true, where: { dealerId: { not: null } } }),
      prisma.testDrive.groupBy({ by: ["dealerId"], _count: true, where: { dealerId: { not: null } } }),
      prisma.booking.groupBy({ by: ["dealerId"], _count: true, where: { dealerId: { not: null } } }),
      prisma.followUp.findMany({
        where: { status: "PENDING", scheduledAt: { lt: new Date() } },
        select: { lead: { select: { dealerId: true } } },
      }),
      prisma.dealerTarget.findMany({ where: { period } }),
    ]);

  const perDealer = new Map<string, DealerPerfRow>();
  for (const d of dealers)
    perDealer.set(d.id, {
      dealerId: d.id, dealer: d.name, leads: 0, converted: 0, lost: 0, open: 0,
      conversionPct: 0, testDrives: 0, bookings: 0, overdueFollowUps: 0, target: null,
    });

  for (const g of leadsByStatus) {
    const row = perDealer.get(g.dealerId!);
    if (!row) continue;
    row.leads += g._count;
    if (g.status === "CONVERTED") row.converted += g._count;
    else if (g.status === "LOST") row.lost += g._count;
  }
  for (const g of tdByDealer) { const r = perDealer.get(g.dealerId!); if (r) r.testDrives = g._count; }
  for (const g of bkByDealer) { const r = perDealer.get(g.dealerId!); if (r) r.bookings = g._count; }
  for (const f of overdue) {
    const id = f.lead?.dealerId;
    if (id) { const r = perDealer.get(id); if (r) r.overdueFollowUps += 1; }
  }
  for (const t of targets) {
    const r = perDealer.get(t.dealerId);
    if (r) r.target = { leads: t.leads, testDrives: t.testDrives, bookings: t.bookings, deliveries: t.deliveries };
  }

  const dealerRows = [...perDealer.values()].map((r) => {
    r.open = r.leads - r.converted - r.lost;
    r.conversionPct = r.leads > 0 ? round1((r.converted / r.leads) * 100) : 0;
    return r;
  });
  // Only show dealers with activity or a target set.
  const active = dealerRows.filter((r) => r.leads > 0 || r.testDrives > 0 || r.bookings > 0 || r.target);
  active.sort((a, b) => b.leads - a.leads);

  const totLeads = active.reduce((s, r) => s + r.leads, 0);
  const totConv = active.reduce((s, r) => s + r.converted, 0);
  return {
    period,
    totals: {
      leads: totLeads,
      converted: totConv,
      conversionPct: totLeads > 0 ? round1((totConv / totLeads) * 100) : 0,
      bookings: active.reduce((s, r) => s + r.bookings, 0),
      testDrives: active.reduce((s, r) => s + r.testDrives, 0),
      activeDealers: active.length,
    },
    dealers: active,
  };
}

export async function setTarget(v: TargetValues) {
  await prisma.dealerTarget.upsert({
    where: { dealerId_period: { dealerId: v.dealerId, period: v.period } },
    update: { leads: v.leads, testDrives: v.testDrives, bookings: v.bookings, deliveries: v.deliveries },
    create: { ...v },
  });
}
