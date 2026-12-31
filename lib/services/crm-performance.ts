import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { requireCentral } from "@/lib/crm-scope";
import type { CrmScope } from "@/lib/crm-access";
import { notify } from "@/lib/services/crm-notifications";
import { targetProgress } from "@/lib/crm-targets";
import { periodRange, previousPeriod, targetMonths } from "@/lib/crm-period";
import { bucketer, fillSeries } from "@/lib/crm-series";
import type { CrmPerformance, DealerPerfRow, TargetValues } from "@/modules/crm/performance/schema";

const round1 = (n: number) => Math.round(n * 10) / 10;
function currentPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
/** [start, end) of a day / month / year in IST. */
function windowOf(period: string) {
  const r = periodRange(period);
  if (!r) throw new HttpError(422, "Use YYYY-MM-DD, YYYY-MM or YYYY for the period");
  return { start: r.from, end: r.to };
}

// Dealer performance for a day, a month or a year (PRD §18). Every count uses
// the same window, so actuals compare like-for-like with the targets (a
// month's own, a year's months added up; a single day has none).
export async function dealerPerformance(s: CrmScope, period = currentPeriod()): Promise<CrmPerformance> {
  const { start, end } = windowOf(period);
  const inPeriod = { gte: start, lt: end };
  const dealerFilter: Prisma.DealerWhereInput = { disabled: false, ...(s.dealerIds === null ? {} : { id: { in: s.dealerIds } }) };
  const dealers = await prisma.dealer.findMany({
    where: dealerFilter, orderBy: { name: "asc" },
    select: { id: true, name: true, partyType: true, salesManager: { select: { id: true, name: true } } },
  });
  const ids = dealers.map((d) => d.id);
  const onDealers = { dealerId: { in: ids } };

  // Day-by-day trend for the month, and last month's totals to compare with.
  const pr = windowOf(previousPeriod(period));
  const inPrev = { gte: pr.start, lt: pr.end };
  const extrasQ = Promise.all([
    prisma.lead.findMany({ where: { ...onDealers, createdAt: inPeriod }, select: { createdAt: true } }),
    prisma.booking.findMany({ where: { ...onDealers, createdAt: inPeriod, status: { not: "CANCELLED" } }, select: { createdAt: true } }),
    prisma.booking.findMany({ where: { ...onDealers, status: "COMPLETED", updatedAt: inPeriod }, select: { updatedAt: true } }),
    prisma.lead.count({ where: { ...onDealers, createdAt: inPrev } }),
    prisma.lead.count({ where: { ...onDealers, createdAt: inPrev, status: "CONVERTED" } }),
    prisma.testDrive.count({ where: { ...onDealers, scheduledAt: inPrev } }),
    prisma.booking.count({ where: { ...onDealers, createdAt: inPrev, status: { not: "CANCELLED" } } }),
    prisma.booking.count({ where: { ...onDealers, status: "COMPLETED", updatedAt: inPrev } }),
  ]);

  const [leadsByStatus, accepted, rejected, responses, contacted, tdAll, tdDone, quotesShared, bookings, deliveries, fuDone, overdue, targets] =
    await Promise.all([
      prisma.lead.groupBy({ by: ["dealerId", "status", "origin"], _count: true, where: { ...onDealers, createdAt: inPeriod } }),
      prisma.leadAssignment.groupBy({ by: ["toDealerId"], _count: true, where: { toDealerId: { in: ids }, response: "ACCEPTED", at: inPeriod } }),
      prisma.leadAssignment.groupBy({ by: ["toDealerId"], _count: true, where: { toDealerId: { in: ids }, response: { in: ["REJECTED", "TIMED_OUT"] }, at: inPeriod } }),
      prisma.leadAssignment.findMany({ where: { toDealerId: { in: ids }, respondedAt: { not: null }, at: inPeriod, type: { not: "MANUAL" } }, select: { toDealerId: true, at: true, respondedAt: true } }),
      prisma.lead.groupBy({ by: ["dealerId"], _count: true, where: { ...onDealers, createdAt: inPeriod, activities: { some: { type: { in: ["CALL", "WHATSAPP", "SMS", "EMAIL", "MEETING", "VISIT"] } } } } }),
      prisma.testDrive.groupBy({ by: ["dealerId"], _count: true, where: { ...onDealers, scheduledAt: inPeriod } }),
      prisma.testDrive.groupBy({ by: ["dealerId"], _count: true, where: { ...onDealers, scheduledAt: inPeriod, status: "COMPLETED" } }),
      prisma.quotation.groupBy({ by: ["dealerId"], _count: true, where: { ...onDealers, createdAt: inPeriod, status: { in: ["SHARED", "ACCEPTED", "REVISED"] } } }),
      prisma.booking.groupBy({ by: ["dealerId"], _count: true, where: { ...onDealers, createdAt: inPeriod, status: { not: "CANCELLED" } } }),
      prisma.booking.groupBy({ by: ["dealerId"], _count: true, where: { ...onDealers, status: "COMPLETED", updatedAt: inPeriod } }),
      prisma.followUp.findMany({ where: { status: "COMPLETED", completedAt: inPeriod, lead: onDealers }, select: { lead: { select: { dealerId: true } } } }),
      prisma.followUp.findMany({ where: { status: "PENDING", scheduledAt: { lt: new Date() }, lead: onDealers }, select: { lead: { select: { dealerId: true } } } }),
      prisma.dealerTarget.findMany({ where: { period: { in: targetMonths(period) }, dealerId: { in: ids } } }),
    ]);

  const perDealer = new Map<string, DealerPerfRow>();
  for (const d of dealers)
    perDealer.set(d.id, {
      dealerId: d.id, dealer: d.name, partyType: d.partyType, salesManager: d.salesManager, leads: 0, accepted: 0, rejected: 0, avgResponseHours: null, contacted: 0,
      converted: 0, lost: 0, open: 0, conversionPct: 0,
      seeka: { leads: 0, converted: 0, conversionPct: 0 }, own: { leads: 0, converted: 0, conversionPct: 0 }, testDrives: 0, testDrivesCompleted: 0, quotationsShared: 0,
      bookings: 0, deliveries: 0, followUpsCompleted: 0, overdueFollowUps: 0, target: null,
      progress: { status: "NO_TARGET", pct: null },
    });
  const add = (id: string | null | undefined, k: keyof DealerPerfRow, n: number) => {
    const r = id ? perDealer.get(id) : undefined;
    if (r) (r[k] as number) += n;
  };

  for (const g of leadsByStatus) {
    add(g.dealerId, "leads", g._count);
    const row = g.dealerId ? perDealer.get(g.dealerId) : undefined;
    if (row) {
      const side = g.origin === "DEALER" ? row.own : row.seeka;
      side.leads += g._count;
      if (g.status === "CONVERTED") side.converted += g._count;
    }
    if (g.status === "CONVERTED") add(g.dealerId, "converted", g._count);
    else if (g.status === "LOST") add(g.dealerId, "lost", g._count);
  }
  accepted.forEach((g) => add(g.toDealerId, "accepted", g._count));
  rejected.forEach((g) => add(g.toDealerId, "rejected", g._count));
  contacted.forEach((g) => add(g.dealerId, "contacted", g._count));
  tdAll.forEach((g) => add(g.dealerId, "testDrives", g._count));
  tdDone.forEach((g) => add(g.dealerId, "testDrivesCompleted", g._count));
  quotesShared.forEach((g) => add(g.dealerId, "quotationsShared", g._count));
  bookings.forEach((g) => add(g.dealerId, "bookings", g._count));
  deliveries.forEach((g) => add(g.dealerId, "deliveries", g._count));
  fuDone.forEach((f) => add(f.lead.dealerId, "followUpsCompleted", 1));
  overdue.forEach((f) => add(f.lead.dealerId, "overdueFollowUps", 1));

  const resp = new Map<string, number[]>();
  for (const r of responses) {
    if (!r.toDealerId || !r.respondedAt) continue;
    const list = resp.get(r.toDealerId) ?? [];
    list.push((r.respondedAt.getTime() - r.at.getTime()) / 3600_000);
    resp.set(r.toDealerId, list);
  }
  for (const [id, list] of resp) {
    const r = perDealer.get(id);
    if (r) r.avgResponseHours = round1(list.reduce((a, b) => a + b, 0) / list.length);
  }
  for (const t of targets) {
    const r = perDealer.get(t.dealerId);
    if (!r) continue;
    const was = r.target ?? { leads: 0, testDrives: 0, bookings: 0, deliveries: 0 };
    r.target = { leads: was.leads + t.leads, testDrives: was.testDrives + t.testDrives, bookings: was.bookings + t.bookings, deliveries: was.deliveries + t.deliveries };
  }

  const rows = [...perDealer.values()].map((r) => {
    r.open = r.leads - r.converted - r.lost;
    r.conversionPct = r.leads > 0 ? round1((r.converted / r.leads) * 100) : 0;
    for (const side of [r.seeka, r.own]) side.conversionPct = side.leads > 0 ? round1((side.converted / side.leads) * 100) : 0;
    const p = targetProgress(r, r.target, period);
    r.progress = { status: p.status, pct: p.pct };
    return r;
  });
  // Central sees every dealer (to assign managers and set targets); others
  // see the dealers in their scope that had activity or a target.
  // Central and a Seeka sales manager see every dealer they look after (so a
  // first target can be set); others only the ones with activity this month.
  const active = s.level === "central" || s.level === "region" ? rows : rows.filter((r) => r.leads > 0 || r.testDrives > 0 || r.bookings > 0 || r.target);
  active.sort((a, b) => b.leads - a.leads || a.dealer.localeCompare(b.dealer));
  const salesManagers = s.level === "central"
    ? await prisma.user.findMany({ where: { crmRole: "REGIONAL_MANAGER", disabled: false }, select: { id: true, name: true }, orderBy: { name: "asc" } })
    : [];
  const withTarget = active.filter((r) => r.progress.status !== "NO_TARGET");

  const sum = (k: keyof DealerPerfRow) => active.reduce((acc, r) => acc + (r[k] as number), 0);
  const totLeads = sum("leads");
  const split = (k: "seeka" | "own") => {
    const leads = active.reduce((a, r) => a + r[k].leads, 0);
    const converted = active.reduce((a, r) => a + r[k].converted, 0);
    return { leads, converted, conversionPct: leads > 0 ? round1((converted / leads) * 100) : 0 };
  };
  const totConv = sum("converted");
  const [dLeads, dBooked, dDelivered, pLeads, pConv, pTd, pBooked, pDelivered] = await extrasQ;
  const daily = fillSeries(bucketer(start, end), {
    leads: dLeads.map((x) => x.createdAt),
    bookings: dBooked.map((x) => x.createdAt),
    deliveries: dDelivered.map((x) => x.updatedAt),
  });
  return {
    period,
    canSetTargets: s.level === "central" || s.level === "region",
    canAssignManagers: s.level === "central",
    salesManagers,
    targetSummary: {
      withTarget: withTarget.length,
      achieved: withTarget.filter((r) => r.progress.status === "ACHIEVED").length,
      onTrack: withTarget.filter((r) => r.progress.status === "ON_TRACK").length,
      behind: withTarget.filter((r) => r.progress.status === "BEHIND" || r.progress.status === "MISSED").length,
    },
    totals: {
      seeka: split("seeka"),
      own: split("own"),
      leads: totLeads,
      converted: totConv,
      conversionPct: totLeads > 0 ? round1((totConv / totLeads) * 100) : 0,
      bookings: sum("bookings"),
      testDrives: sum("testDrives"),
      deliveries: sum("deliveries"),
      activeDealers: active.length,
    },
    previous: {
      leads: pLeads, converted: pConv, conversionPct: pLeads > 0 ? round1((pConv / pLeads) * 100) : 0,
      testDrives: pTd, bookings: pBooked, deliveries: pDelivered,
    },
    daily,
    dealers: active,
  };
}

/**
 * Monthly targets are Seeka's goals for a dealer: set by the central team, or
 * by the Seeka sales manager for the dealers they look after.
 */
export async function setTarget(s: CrmScope, v: TargetValues) {
  if (!(s.level === "central" || (s.level === "region" && (s.dealerIds ?? []).includes(v.dealerId))))
    throw new HttpError(403, "Only the Seeka central team or this dealer's Seeka sales manager can set its target.");
  const d = await prisma.dealer.findUnique({ where: { id: v.dealerId }, select: { name: true } });
  if (!d) throw new HttpError(404, "Dealer not found");
  await prisma.dealerTarget.upsert({
    where: { dealerId_period: { dealerId: v.dealerId, period: v.period } },
    update: { leads: v.leads, testDrives: v.testDrives, bookings: v.bookings, deliveries: v.deliveries },
    create: { ...v },
  });
  await recordAudit(prisma, { entity: "DealerTarget", entityId: v.dealerId, entityLabel: `${d.name} ${v.period}`, action: "TARGET_SET", actor: s.userName, detail: { ...v } });
}

/** Central puts a sales manager (CRM role "Sales Manager (Central)") on a dealer / distributor. */
export async function assignSalesManager(s: CrmScope, dealerId: string, userId: string | null) {
  requireCentral(s);
  const d = await prisma.dealer.findUnique({ where: { id: dealerId }, select: { name: true, salesManagerId: true } });
  if (!d) throw new HttpError(404, "Dealer not found");
  if (userId) {
    const u = await prisma.user.findFirst({ where: { id: userId, disabled: false }, select: { crmRole: true } });
    if (!u || u.crmRole !== "REGIONAL_MANAGER")
      throw new HttpError(422, "Pick a Seeka Sales Manager login.");
  }
  if (d.salesManagerId === userId) return;
  await prisma.dealer.update({ where: { id: dealerId }, data: { salesManagerId: userId } });
  await recordAudit(prisma, {
    entity: "Dealer", entityId: dealerId, entityLabel: d.name, action: "SALES_MANAGER_SET", actor: s.userName,
    detail: { from: d.salesManagerId, to: userId },
  });
  if (userId)
    await notify({
      event: "DealerAssignedToYou", userIds: [userId], central: false, severity: "INFO",
      message: `${d.name} is now one of your dealers — you'll see its leads, bookings and target.`,
    });
}
