import type { LeadStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { complaintWhere, dealerRecordWhere, leadWhere, type CrmScope } from "@/lib/crm-access";
import { isLive, isOverdue, isWaiting, TICKET_STAGE_LABELS, TICKET_STAGES } from "@/lib/complaint-rules";
import { currentStage, pipelineStages, STAGE_LABELS, STAGE_ORDER } from "@/lib/booking-pipeline";
import { pipelineSelect, toPipelineInput } from "@/lib/services/crm-booking-pipeline";
import { dealerPerformance } from "@/lib/services/crm-performance";
import { targetProgress } from "@/lib/crm-targets";
import { bucketer, fillSeries, previousWindow } from "@/lib/crm-series";
import type {
  Conv, DealerAnalytics, DealerRank, FunnelStep, InsightFilters, NetworkAnalytics, SalespersonRow, SeriesPoint, TargetMonth,
} from "@/modules/crm/insights/schema";

// Two analytics screens over the same CRM data:
//  • networkAnalytics — Seeka central / region managers: how the whole dealer
//    network performs, dealer against dealer.
//  • dealerAnalytics — one dealership (owner / manager): its own funnel,
//    targets month by month and its salespeople.
// Both always stay inside the viewer's scope (crm-access where-builders).

const round1 = (n: number) => Math.round(n * 10) / 10;
const pctOf = (n: number, of: number) => (of > 0 ? round1((n / of) * 100) : 0);
const conv = (leads: number, converted: number): Conv => ({ leads, converted, conversionPct: pctOf(converted, leads) });
const IST = 5.5 * 3600_000;
const OPEN_BOOKING = ["DRAFT", "INITIATED", "PENDING_PAYMENT", "CONFIRMED", "UNDER_PROCESSING", "ON_HOLD"] as const;

/** YYYY-MM of a date, in IST. */
const monthKey = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 7);
/** The last `n` months (oldest first), ending with the current one. */
function lastMonths(n: number): string[] {
  const now = new Date(Date.now() + IST);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}
const monthStart = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1) - IST);
};
const monthLabel = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
};

function dateRange(f: InsightFilters) {
  const r: { gte?: Date; lt?: Date } = {};
  if (f.from) r.gte = new Date(`${f.from}T00:00:00+05:30`);
  if (f.to) r.lt = new Date(new Date(`${f.to}T00:00:00+05:30`).getTime() + 86400_000);
  return r.gte || r.lt ? r : null;
}

/** The picked window as [start, end) — only when a start date is picked; the end defaults to now. */
function pickedWindow(range: { gte?: Date; lt?: Date } | null) {
  if (!range?.gte) return null;
  const end = range.lt && range.lt.getTime() < Date.now() ? range.lt : new Date();
  return end > range.gte ? { start: range.gte, end } : null;
}

// ── shared: leads with how far each one got ────────────────────────────────

const ORDER: LeadStatus[] = [
  "NEW", "ASSIGNED", "ACCEPTED", "CONTACT_PENDING", "CONTACTED", "INTERESTED", "TEST_DRIVE_SCHEDULED",
  "TEST_DRIVE_COMPLETED", "QUOTATION_SHARED", "NEGOTIATION", "BOOKING_INITIATED", "CONVERTED",
];
const reached = (status: string, from: LeadStatus) => {
  const i = ORDER.indexOf(status as LeadStatus);
  return i >= 0 && i >= ORDER.indexOf(from);
};

const leadSelect = {
  id: true, status: true, acceptanceStatus: true, createdAt: true, origin: true, source: true, dealerId: true, salespersonId: true,
  customer: { select: { city: true } },
  dealer: { select: { region: { select: { name: true } } } },
  _count: {
    select: {
      testDrives: { where: { status: "COMPLETED" as const } },
      quotations: true,
      bookings: { where: { status: { not: "CANCELLED" as const } } },
      activities: { where: { type: { in: ["CALL", "WHATSAPP", "SMS", "EMAIL", "MEETING", "VISIT"] } } },
    },
  },
} satisfies Prisma.LeadSelect;
type LeadRow = Prisma.LeadGetPayload<{ select: typeof leadSelect }>;

const contacted = (l: LeadRow) => reached(l.status, "CONTACTED") || l._count.activities > 0;
const testDriven = (l: LeadRow) => reached(l.status, "TEST_DRIVE_COMPLETED") || l._count.testDrives > 0;

function funnelOf(leads: LeadRow[]): FunnelStep[] {
  const n = leads.length;
  const count = (fn: (l: LeadRow) => boolean) => leads.filter(fn).length;
  return [
    { key: "captured", label: "Leads", count: n },
    { key: "accepted", label: "Accepted by dealer", count: count((l) => reached(l.status, "ACCEPTED") || l.acceptanceStatus === "ACCEPTED") },
    { key: "contacted", label: "Contacted", count: count(contacted) },
    { key: "testDrive", label: "Test drive done", count: count(testDriven) },
    { key: "quoted", label: "Quotation shared", count: count((l) => reached(l.status, "QUOTATION_SHARED") || l._count.quotations > 0) },
    { key: "booked", label: "Booked", count: count((l) => l._count.bookings > 0) },
    { key: "delivered", label: "Delivered", count: count((l) => l.status === "CONVERTED") },
  ].map((x) => ({ ...x, pct: pctOf(x.count, n) }));
}

function bySourceOf(leads: LeadRow[]) {
  const m = new Map<string, { leads: number; converted: number }>();
  for (const l of leads) {
    const cur = m.get(l.source) ?? { leads: 0, converted: 0 };
    cur.leads++;
    if (l.status === "CONVERTED") cur.converted++;
    m.set(l.source, cur);
  }
  return [...m.entries()]
    .map(([source, v]) => ({ source, ...conv(v.leads, v.converted) }))
    .sort((a, b) => b.leads - a.leads);
}

async function filterOptions(lw: Prisma.LeadWhereInput) {
  const [sources, models] = await Promise.all([
    prisma.lead.findMany({ where: lw, distinct: ["source"], select: { source: true }, take: 100 }),
    prisma.lead.findMany({ where: { AND: [lw, { interestedModel: { not: null } }] }, distinct: ["interestedModel"], select: { interestedModel: true }, take: 100 }),
  ]);
  return {
    sources: sources.map((s) => s.source).sort(),
    models: models.map((m) => m.interestedModel!).filter(Boolean).sort(),
  };
}

// ── Seeka central: the whole network ───────────────────────────────────────

export async function networkAnalytics(s: CrmScope, f: InsightFilters = {}): Promise<NetworkAnalytics> {
  if (s.level !== "central" && s.level !== "region") throw new HttpError(403, "Network analytics is for the Seeka central team.");
  const range = dateRange(f);
  const now = new Date();

  const dealerWhere: Prisma.DealerWhereInput = {
    disabled: false,
    ...(s.dealerIds === null ? {} : { id: { in: s.dealerIds } }),
    ...(f.dealerId ? { id: s.dealerIds === null || s.dealerIds.includes(f.dealerId) ? f.dealerId : "00000000-0000-0000-0000-000000000000" } : {}),
    ...(f.regionId ? { regionId: f.regionId } : {}),
  };
  const dealers = await prisma.dealer.findMany({ where: dealerWhere, select: { id: true, name: true, region: { select: { name: true } } }, orderBy: { name: "asc" } });
  const ids = dealers.map((d) => d.id);
  const narrowed = !!(f.dealerId || f.regionId);

  // Leads: scope + filters. Unassigned leads only count when no dealer / region is picked.
  const lw = leadWhere(s) as Prisma.LeadWhereInput;
  const leadAnd: Prisma.LeadWhereInput[] = [lw];
  if (range) leadAnd.push({ createdAt: range });
  if (narrowed) leadAnd.push({ dealerId: { in: ids } });
  if (f.source) leadAnd.push({ source: f.source });
  if (f.model) leadAnd.push({ interestedModel: { contains: f.model, mode: "insensitive" } });
  const leadFilter: Prisma.LeadWhereInput = { AND: leadAnd };

  // Bookings: same dealers / model / source, dated by when they were made.
  const bookAnd: Prisma.BookingWhereInput[] = [dealerRecordWhere(s) as Prisma.BookingWhereInput, { status: { not: "CANCELLED" } }];
  if (narrowed) bookAnd.push({ dealerId: { in: ids } });
  if (f.model) bookAnd.push({ model: { contains: f.model, mode: "insensitive" } });
  if (f.source) bookAnd.push({ lead: { source: f.source } });

  const ticketAnd: Prisma.CrmComplaintWhereInput[] = [complaintWhere(s) as Prisma.CrmComplaintWhereInput];
  if (narrowed) ticketAnd.push({ dealerId: { in: ids } });

  const trendFrom = monthStart(lastMonths(6)[0]);
  const leadTrendAnd = leadAnd.filter((w) => !("createdAt" in w));
  // Trend across the picked dates, and the same numbers for the window just before them.
  const win = pickedWindow(range);
  const prev = win ? previousWindow(win.start, win.end) : null;
  const seriesQ = win
    ? Promise.all([
        prisma.booking.findMany({ where: { AND: [...bookAnd, { createdAt: { gte: win.start, lt: win.end } }] }, select: { createdAt: true } }),
        prisma.booking.findMany({ where: { AND: [...bookAnd, { status: "COMPLETED" }, { updatedAt: { gte: win.start, lt: win.end } }] }, select: { updatedAt: true } }),
      ])
    : null;
  const prevQ = prev
    ? Promise.all([
        prisma.lead.count({ where: { AND: [...leadTrendAnd, { createdAt: prev }] } }),
        prisma.lead.count({ where: { AND: [...leadTrendAnd, { createdAt: prev }, { status: "CONVERTED" }] } }),
        prisma.booking.count({ where: { AND: [...bookAnd, { createdAt: prev }] } }),
        prisma.booking.count({ where: { AND: [...bookAnd, { status: "COMPLETED" }, { updatedAt: prev }] } }),
      ])
    : null;

  const [leads, booked, delivered, openBookings, tickets, rated, assignments, trendLeads, trendBookings, trendDeliveries, regions, opts, perf] =
    await Promise.all([
      prisma.lead.findMany({ where: leadFilter, select: leadSelect }),
      prisma.booking.groupBy({ by: ["dealerId"], _count: true, where: { AND: [...bookAnd, ...(range ? [{ createdAt: range }] : [])] } }),
      prisma.booking.groupBy({ by: ["dealerId"], _count: true, where: { AND: [...bookAnd, { status: "COMPLETED" }, ...(range ? [{ updatedAt: range }] : [])] } }),
      prisma.booking.findMany({
        where: { AND: [...bookAnd, { status: { in: [...OPEN_BOOKING] } }] },
        select: { dealerId: true, financeStatus: true, expectedDeliveryAt: true },
      }),
      prisma.crmComplaint.findMany({ where: { AND: [...ticketAnd, { status: { in: ["OPEN", "IN_PROGRESS", "REOPENED", "WAITING_CUSTOMER", "WAITING_INTERNAL"] } }] }, select: { dealerId: true, status: true, dueAt: true } }),
      prisma.crmComplaint.findMany({ where: { AND: [...ticketAnd, { rating: { not: null } }, ...(range ? [{ closedAt: range }] : [])] }, select: { dealerId: true, rating: true } }),
      prisma.leadAssignment.findMany({
        // Only leads Seeka handed over — a dealer's own walk-in is "accepted" by itself.
        where: { toDealerId: { in: ids }, ...(range ? { at: range } : {}), response: { not: null }, lead: { origin: { not: "DEALER" } } },
        select: { toDealerId: true, response: true, type: true, at: true, respondedAt: true },
      }),
      prisma.lead.findMany({ where: { AND: [...leadTrendAnd, { createdAt: { gte: trendFrom } }] }, select: { createdAt: true } }),
      prisma.booking.findMany({ where: { AND: [...bookAnd, { createdAt: { gte: trendFrom } }] }, select: { createdAt: true } }),
      prisma.booking.findMany({ where: { AND: [...bookAnd, { status: "COMPLETED" }, { updatedAt: { gte: trendFrom } }] }, select: { updatedAt: true } }),
      s.level === "central" ? prisma.region.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
      filterOptions(lw),
      dealerPerformance(s),
    ]);

  // Per dealer.
  const rank = new Map<string, DealerRank & { _resp: number[]; _ratings: number[] }>();
  for (const d of dealers)
    rank.set(d.id, {
      dealerId: d.id, dealer: d.name, region: d.region?.name ?? null, leads: 0, seeka: conv(0, 0), own: conv(0, 0),
      accepted: 0, rejected: 0, avgResponseHours: null, converted: 0, conversionPct: 0, bookings: 0, deliveries: 0,
      openTickets: 0, ticketsPastSla: 0, avgRating: null, loansRejected: 0, deliveryDelays: 0, target: null,
      _resp: [], _ratings: [],
    });
  for (const l of leads) {
    const r = l.dealerId ? rank.get(l.dealerId) : undefined;
    if (!r) continue;
    r.leads++;
    const side = l.origin === "DEALER" ? r.own : r.seeka;
    side.leads++;
    if (l.status === "CONVERTED") { r.converted++; side.converted++; }
  }
  booked.forEach((g) => { const r = g.dealerId ? rank.get(g.dealerId) : undefined; if (r) r.bookings += g._count; });
  delivered.forEach((g) => { const r = g.dealerId ? rank.get(g.dealerId) : undefined; if (r) r.deliveries += g._count; });
  for (const b of openBookings) {
    const r = b.dealerId ? rank.get(b.dealerId) : undefined;
    if (!r) continue;
    if (b.financeStatus === "REJECTED") r.loansRejected++;
    if (b.expectedDeliveryAt && b.expectedDeliveryAt < now) r.deliveryDelays++;
  }
  for (const t of tickets) {
    const r = t.dealerId ? rank.get(t.dealerId) : undefined;
    if (!r) continue;
    r.openTickets++;
    if (isOverdue(t, now)) r.ticketsPastSla++;
  }
  rated.forEach((t) => { const r = t.dealerId ? rank.get(t.dealerId) : undefined; if (r && t.rating) r._ratings.push(t.rating); });
  for (const a of assignments) {
    const r = a.toDealerId ? rank.get(a.toDealerId) : undefined;
    if (!r) continue;
    if (a.response === "ACCEPTED") r.accepted++;
    else if (a.response === "REJECTED" || a.response === "TIMED_OUT") r.rejected++;
    if (a.respondedAt && a.type !== "MANUAL") r._resp.push((a.respondedAt.getTime() - a.at.getTime()) / 3600_000);
  }
  const perfBy = new Map(perf.dealers.map((d) => [d.dealerId, d]));
  const allResp: number[] = [];
  const allRatings: number[] = [];
  const rows: DealerRank[] = [...rank.values()].map(({ _resp, _ratings, ...r }) => {
    allResp.push(..._resp);
    allRatings.push(..._ratings);
    const p = perfBy.get(r.dealerId)?.progress;
    return {
      ...r,
      seeka: conv(r.seeka.leads, r.seeka.converted),
      own: conv(r.own.leads, r.own.converted),
      conversionPct: pctOf(r.converted, r.leads),
      avgResponseHours: _resp.length ? round1(_resp.reduce((a, b) => a + b, 0) / _resp.length) : null,
      avgRating: _ratings.length ? round1(_ratings.reduce((a, b) => a + b, 0) / _ratings.length) : null,
      target: p && p.status !== "NO_TARGET" ? { status: p.status, pct: p.pct } : null,
    };
  });
  // Best first: conversion, then volume.
  rows.sort((a, b) => b.conversionPct - a.conversionPct || b.bookings - a.bookings || b.leads - a.leads || a.dealer.localeCompare(b.dealer));

  // Regions and cities.
  const group = (key: (l: LeadRow) => string | null | undefined) => {
    const m = new Map<string, { leads: number; converted: number }>();
    for (const l of leads) {
      const k = key(l)?.trim();
      if (!k) continue;
      const cur = m.get(k) ?? { leads: 0, converted: 0 };
      cur.leads++;
      if (l.status === "CONVERTED") cur.converted++;
      m.set(k, cur);
    }
    return [...m.entries()].map(([name, v]) => ({ name, ...conv(v.leads, v.converted) })).sort((a, b) => b.leads - a.leads);
  };

  const months = lastMonths(6);
  const bucket = (dates: Date[]) => {
    const m = new Map<string, number>();
    dates.forEach((d) => m.set(monthKey(d), (m.get(monthKey(d)) ?? 0) + 1));
    return m;
  };
  const tl = bucket(trendLeads.map((x) => x.createdAt));
  const tb = bucket(trendBookings.map((x) => x.createdAt));
  const td = bucket(trendDeliveries.map((x) => x.updatedAt));
  const trend = months.map((m) => ({ month: monthLabel(m), leads: tl.get(m) ?? 0, bookings: tb.get(m) ?? 0, deliveries: td.get(m) ?? 0 }));

  let series: SeriesPoint[] = months.map((m, i) => ({ key: m, label: trend[i].month, leads: trend[i].leads, bookings: trend[i].bookings, deliveries: trend[i].deliveries }));
  let seriesUnit: NetworkAnalytics["seriesUnit"] = "month";
  if (win && seriesQ) {
    const [sb, sd] = await seriesQ;
    const b = bucketer(win.start, win.end);
    series = fillSeries(b, { leads: leads.map((l) => l.createdAt), bookings: sb.map((x) => x.createdAt), deliveries: sd.map((x) => x.updatedAt) });
    seriesUnit = b.unit;
  }
  let previous: NetworkAnalytics["previous"] = null;
  if (prevQ) {
    const [pl, pc, pb, pd] = await prevQ;
    previous = { leads: pl, converted: pc, conversionPct: pctOf(pc, pl), bookings: pb, deliveries: pd };
  }

  const seeka = leads.filter((l) => l.origin !== "DEALER");
  const own = leads.filter((l) => l.origin === "DEALER");
  const converted = leads.filter((l) => l.status === "CONVERTED").length;
  const withTarget = rows.filter((r) => r.target);
  return {
    totals: {
      leads: leads.length,
      seeka: conv(seeka.length, seeka.filter((l) => l.status === "CONVERTED").length),
      own: conv(own.length, own.filter((l) => l.status === "CONVERTED").length),
      converted,
      conversionPct: pctOf(converted, leads.length),
      bookings: booked.reduce((a, g) => a + g._count, 0),
      deliveries: delivered.reduce((a, g) => a + g._count, 0),
      avgResponseHours: allResp.length ? round1(allResp.reduce((a, b) => a + b, 0) / allResp.length) : null,
      openTickets: tickets.length,
      ticketsPastSla: tickets.filter((t) => isOverdue(t, now)).length,
      loansRejected: openBookings.filter((b) => b.financeStatus === "REJECTED").length,
      deliveryDelays: openBookings.filter((b) => b.expectedDeliveryAt && b.expectedDeliveryAt < now).length,
      dealersWithTarget: withTarget.length,
      dealersOnTarget: withTarget.filter((r) => r.target!.status === "ACHIEVED" || r.target!.status === "ON_TRACK").length,
    },
    funnel: funnelOf(leads),
    trend,
    series,
    seriesUnit,
    previous,
    dealers: rows,
    byRegion: group((l) => l.dealer?.region?.name ?? (l.dealerId ? "No region" : null)),
    byCity: group((l) => l.customer.city).slice(0, 12),
    bySource: bySourceOf(leads),
    options: {
      dealers: (await prisma.dealer.findMany({ where: { disabled: false, ...(s.dealerIds === null ? {} : { id: { in: s.dealerIds } }) }, select: { id: true, name: true }, orderBy: { name: "asc" } })),
      regions,
      ...opts,
    },
  };
}

// ── One dealership ─────────────────────────────────────────────────────────

export async function dealerAnalytics(s: CrmScope, f: InsightFilters = {}): Promise<DealerAnalytics> {
  const visible = await prisma.dealer.findMany({
    where: { disabled: false, ...(s.dealerIds === null ? {} : { id: { in: s.dealerIds } }) },
    select: { id: true, name: true }, orderBy: { name: "asc" },
  });
  // A dealer login sees its own dealership; central / region pick one to look at.
  const dealer = (f.dealerId ? visible.find((d) => d.id === f.dealerId) : null)
    ?? (s.dealerId ? visible.find((d) => d.id === s.dealerId) : null)
    ?? visible[0] ?? null;
  if (f.dealerId && dealer?.id !== f.dealerId) throw new HttpError(403, "Not your dealership.");
  const options = { dealers: s.level === "central" || s.level === "region" ? visible : [], salespeople: [] as { id: string; name: string }[], sources: [] as string[], models: [] as string[] };
  if (!dealer) return emptyDealer(options);

  const range = dateRange(f);
  const now = new Date();
  const lw = { AND: [leadWhere(s) as Prisma.LeadWhereInput, { dealerId: dealer.id }] };
  const leadAnd: Prisma.LeadWhereInput[] = [lw];
  if (range) leadAnd.push({ createdAt: range });
  if (f.source) leadAnd.push({ source: f.source });
  if (f.model) leadAnd.push({ interestedModel: { contains: f.model, mode: "insensitive" } });
  if (f.salespersonId) leadAnd.push({ salespersonId: f.salespersonId === "none" ? null : f.salespersonId });
  const leadFilter: Prisma.LeadWhereInput = { AND: leadAnd };
  const sales = s.level === "sales";

  const bookAnd: Prisma.BookingWhereInput[] = [dealerRecordWhere(s) as Prisma.BookingWhereInput, { dealerId: dealer.id }, { status: { not: "CANCELLED" } }];
  if (f.model) bookAnd.push({ model: { contains: f.model, mode: "insensitive" } });
  if (f.source) bookAnd.push({ lead: { source: f.source } });
  if (f.salespersonId) bookAnd.push({ lead: { salespersonId: f.salespersonId === "none" ? null : f.salespersonId } });

  const months = lastMonths(6);
  const trendFrom = monthStart(months[0]);

  // Trend across the picked dates (last six months when none), and the same
  // numbers for the window just before them.
  const leadNoDate = leadAnd.filter((w) => !("createdAt" in w));
  const win = pickedWindow(range) ?? { start: trendFrom, end: now };
  const explicit = !!pickedWindow(range);
  const prev = explicit ? previousWindow(win.start, win.end) : null;
  const winR = { gte: win.start, lt: win.end };
  const seriesQ = Promise.all([
    explicit ? Promise.resolve(null) : prisma.lead.findMany({ where: { AND: [...leadNoDate, { createdAt: winR }] }, select: { createdAt: true } }),
    prisma.testDrive.findMany({ where: { dealerId: dealer.id, status: "COMPLETED", scheduledAt: winR, lead: { AND: leadNoDate } }, select: { scheduledAt: true } }),
    prisma.booking.findMany({ where: { AND: [...bookAnd, { createdAt: winR }] }, select: { createdAt: true } }),
    prisma.booking.findMany({ where: { AND: [...bookAnd, { status: "COMPLETED" }, { updatedAt: winR }] }, select: { updatedAt: true } }),
  ]);
  const prevQ = prev
    ? Promise.all([
        prisma.lead.findMany({ where: { AND: [...leadNoDate, { createdAt: prev }] }, select: leadSelect }),
        prisma.booking.count({ where: { AND: [...bookAnd, { createdAt: prev }] } }),
        prisma.booking.count({ where: { AND: [...bookAnd, { status: "COMPLETED" }, { updatedAt: prev }] } }),
      ])
    : null;

  const [leads, followDone, followOverdue, bookingsMade, deliveriesDone, openBookings, tickets, rated, resolved, users, opts, tLeads, tDrives, tBookings, tDeliveries, targets] =
    await Promise.all([
      prisma.lead.findMany({ where: leadFilter, select: leadSelect }),
      prisma.followUp.findMany({ where: { status: "COMPLETED", ...(range ? { completedAt: range } : {}), lead: leadFilter }, select: { lead: { select: { salespersonId: true } } } }),
      prisma.followUp.findMany({ where: { status: "PENDING", scheduledAt: { lt: now }, lead: { AND: leadAnd.filter((w) => !("createdAt" in w)) } }, select: { lead: { select: { salespersonId: true } } } }),
      prisma.booking.findMany({ where: { AND: [...bookAnd, ...(range ? [{ createdAt: range }] : [])] }, select: { lead: { select: { salespersonId: true } } } }),
      prisma.booking.count({ where: { AND: [...bookAnd, { status: "COMPLETED" }, ...(range ? [{ updatedAt: range }] : [])] } }),
      prisma.booking.findMany({ where: { AND: [...bookAnd, { status: { in: [...OPEN_BOOKING] } }] }, select: pipelineSelect }),
      prisma.crmComplaint.findMany({ where: { AND: [complaintWhere(s) as Prisma.CrmComplaintWhereInput, { dealerId: dealer.id }, { status: { in: ["OPEN", "IN_PROGRESS", "REOPENED", "WAITING_CUSTOMER", "WAITING_INTERNAL"] } }] }, select: { status: true, dueAt: true, stage: true } }),
      prisma.crmComplaint.findMany({ where: { AND: [complaintWhere(s) as Prisma.CrmComplaintWhereInput, { dealerId: dealer.id }, { rating: { not: null } }, ...(range ? [{ closedAt: range }] : [])] }, select: { rating: true } }),
      prisma.crmComplaint.count({ where: { AND: [complaintWhere(s) as Prisma.CrmComplaintWhereInput, { dealerId: dealer.id }, { status: { in: ["RESOLVED", "CLOSED"] } }, ...(range ? [{ resolvedAt: range }] : [])] } }),
      prisma.user.findMany({ where: { dealerId: dealer.id, disabled: false }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      filterOptions(lw),
      // Month-by-month actuals use the same rules as Dealer Performance.
      prisma.lead.findMany({ where: { AND: [lw, { createdAt: { gte: trendFrom } }] }, select: { createdAt: true } }),
      prisma.testDrive.findMany({ where: { dealerId: dealer.id, scheduledAt: { gte: trendFrom }, ...(sales ? { lead: leadWhere(s) as Prisma.LeadWhereInput } : {}) }, select: { scheduledAt: true } }),
      prisma.booking.findMany({ where: { dealerId: dealer.id, status: { not: "CANCELLED" }, createdAt: { gte: trendFrom }, ...(sales ? { lead: leadWhere(s) as Prisma.LeadWhereInput } : {}) }, select: { createdAt: true } }),
      prisma.booking.findMany({ where: { dealerId: dealer.id, status: "COMPLETED", updatedAt: { gte: trendFrom }, ...(sales ? { lead: leadWhere(s) as Prisma.LeadWhereInput } : {}) }, select: { updatedAt: true } }),
      prisma.dealerTarget.findMany({ where: { dealerId: dealer.id, period: { in: months } } }),
    ]);

  // Salesperson leaderboard (a sales executive only ever sees their own row).
  const names = new Map(users.map((u) => [u.id, u.name]));
  const people = new Map<string, SalespersonRow>();
  const row = (id: string | null) => {
    const k = id ?? "none";
    let r = people.get(k);
    if (!r) {
      r = { id, name: id ? names.get(id) ?? "Former staff" : "Not assigned yet", leads: 0, contacted: 0, followUpsDone: 0, overdueFollowUps: 0, testDrives: 0, bookings: 0, converted: 0, conversionPct: 0 };
      people.set(k, r);
    }
    return r;
  };
  if (!sales && !f.salespersonId) users.forEach((u) => row(u.id));
  for (const l of leads) {
    const r = row(l.salespersonId);
    r.leads++;
    if (contacted(l)) r.contacted++;
    if (testDriven(l)) r.testDrives++;
    if (l.status === "CONVERTED") r.converted++;
  }
  followDone.forEach((x) => row(x.lead.salespersonId).followUpsDone++);
  followOverdue.forEach((x) => row(x.lead.salespersonId).overdueFollowUps++);
  bookingsMade.forEach((x) => row(x.lead?.salespersonId ?? null).bookings++);
  const salespeople = [...people.values()]
    .map((r) => ({ ...r, conversionPct: pctOf(r.converted, r.leads) }))
    .filter((r) => r.id !== null || r.leads > 0)
    .sort((a, b) => b.bookings - a.bookings || b.converted - a.converted || b.leads - a.leads || a.name.localeCompare(b.name));

  // Targets month by month.
  const bucket = (dates: Date[]) => {
    const m = new Map<string, number>();
    dates.forEach((d) => m.set(monthKey(d), (m.get(monthKey(d)) ?? 0) + 1));
    return m;
  };
  const ml = bucket(tLeads.map((x) => x.createdAt));
  const mt = bucket(tDrives.map((x) => x.scheduledAt));
  const mb = bucket(tBookings.map((x) => x.createdAt));
  const md = bucket(tDeliveries.map((x) => x.updatedAt));
  const tBy = new Map(targets.map((t) => [t.period, t]));
  const targetRows: TargetMonth[] = months.map((period) => {
    const actual = { leads: ml.get(period) ?? 0, testDrives: mt.get(period) ?? 0, bookings: mb.get(period) ?? 0, deliveries: md.get(period) ?? 0 };
    const t = tBy.get(period);
    const target = t ? { leads: t.leads, testDrives: t.testDrives, bookings: t.bookings, deliveries: t.deliveries } : null;
    const p = targetProgress(actual, target, period, now);
    return { period, label: monthLabel(period), actual, target, status: p.status, pct: p.pct };
  });

  // Open bookings by the stage they're waiting on.
  const stageCount = new Map<string, number>();
  for (const b of openBookings) {
    const st = currentStage(pipelineStages(toPipelineInput(b)));
    stageCount.set(st.key, (stageCount.get(st.key) ?? 0) + 1);
  }

  const ratings = rated.map((r) => r.rating!).filter(Boolean);
  const avgRating = ratings.length ? round1(ratings.reduce((a, b) => a + b, 0) / ratings.length) : null;
  const tdDone = leads.filter(testDriven);
  const converted = leads.filter((l) => l.status === "CONVERTED").length;

  const [sLeads, sDrives, sBooked, sDelivered] = await seriesQ;
  const b = bucketer(win.start, win.end);
  const series = fillSeries(b, {
    leads: (sLeads ?? leads).map((l) => l.createdAt),
    testDrives: sDrives.map((x) => x.scheduledAt),
    bookings: sBooked.map((x) => x.createdAt),
    deliveries: sDelivered.map((x) => x.updatedAt),
  });
  let previous: DealerAnalytics["previous"] = null;
  if (prevQ) {
    const [pl, pb, pd] = await prevQ;
    const pc = pl.filter((l) => l.status === "CONVERTED").length;
    previous = { leads: pl.length, converted: pc, conversionPct: pctOf(pc, pl.length), testDrivesDone: pl.filter(testDriven).length, bookings: pb, deliveries: pd };
  }
  return {
    dealer,
    totals: {
      leads: leads.length,
      converted,
      conversionPct: pctOf(converted, leads.length),
      testDrivesDone: tdDone.length,
      bookings: bookingsMade.length,
      deliveries: deliveriesDone,
      tdToBookingPct: pctOf(tdDone.filter((l) => l._count.bookings > 0).length, tdDone.length),
      overdueFollowUps: followOverdue.length,
      openTickets: tickets.length,
      ticketsPastSla: tickets.filter((t) => isOverdue(t, now)).length,
      avgRating,
    },
    funnel: funnelOf(leads),
    series,
    seriesUnit: b.unit,
    previous,
    targets: targetRows,
    salespeople,
    bySource: bySourceOf(leads),
    bookingsByStage: STAGE_ORDER.filter((k) => k !== "DELIVERED").map((k) => ({ key: k, label: STAGE_LABELS[k], count: stageCount.get(k) ?? 0 })),
    tickets: {
      open: tickets.length,
      pastSla: tickets.filter((t) => isOverdue(t, now)).length,
      waiting: tickets.filter((t) => isWaiting(t.status)).length,
      resolved,
      avgRating,
      byStage: TICKET_STAGES.map((st) => ({ stage: st, label: TICKET_STAGE_LABELS[st], count: tickets.filter((t) => isLive(t.status) && t.stage === st).length })),
    },
    options: { ...options, salespeople: sales ? [] : users, ...opts },
  };
}

function emptyDealer(options: DealerAnalytics["options"]): DealerAnalytics {
  return {
    dealer: null,
    totals: { leads: 0, converted: 0, conversionPct: 0, testDrivesDone: 0, bookings: 0, deliveries: 0, tdToBookingPct: 0, overdueFollowUps: 0, openTickets: 0, ticketsPastSla: 0, avgRating: null },
    funnel: [], series: [], seriesUnit: "day", previous: null, targets: [], salespeople: [], bySource: [], bookingsByStage: [],
    tickets: { open: 0, pastSla: 0, waiting: 0, resolved: 0, avgRating: null, byStage: [] },
    options,
  };
}
