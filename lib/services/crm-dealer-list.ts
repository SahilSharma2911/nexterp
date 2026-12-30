import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import type { CrmScope } from "@/lib/crm-access";
import { bucketer, fillSeries, previousWindow } from "@/lib/crm-series";

// Dealer Analytics — the list of dealerships with their headline numbers, for
// the central team (every dealer) and regional managers (their area). Clicking
// one opens that dealership's full analytics.

const OPEN_TICKETS = ["OPEN", "IN_PROGRESS", "REOPENED", "WAITING_CUSTOMER", "WAITING_INTERNAL"] as const;
const CLOSED_LEADS = ["CONVERTED", "LOST"] as const;

export type DealerListRow = {
  id: string; code: string; name: string; city: string | null; state: string | null; region: string | null; active: boolean;
  leads: number; openLeads: number; testDrives: number; bookings: number; delivered: number; conversion: number;
  overdueFollowUps: number; openTickets: number; salespeople: number; lastLeadAt: string | null;
};

export async function dealerList(s: CrmScope, f: { days?: number; q?: string; regionId?: string; status?: string; sort?: string } = {}) {
  if (s.level !== "central" && s.level !== "region")
    throw new HttpError(403, "The dealer list is for the central team and regional managers.");
  const days = Math.min(Math.max(f.days ?? 30, 1), 365);
  const from = new Date(Date.now() - days * 86400_000);
  const now = new Date();

  const dealers = await prisma.dealer.findMany({
    where: {
      ...(s.dealerIds === null ? {} : { id: { in: s.dealerIds } }),
      ...(f.regionId ? { regionId: f.regionId } : {}),
      ...(f.status === "active" ? { disabled: false } : f.status === "inactive" ? { disabled: true } : {}),
      ...(f.q
        ? { OR: [{ name: { contains: f.q, mode: "insensitive" } }, { code: { contains: f.q, mode: "insensitive" } }, { city: { contains: f.q, mode: "insensitive" } }] }
        : {}),
    },
    select: { id: true, code: true, name: true, city: true, state: true, disabled: true, region: { select: { name: true } } },
    orderBy: { name: "asc" },
    take: 1000,
  });
  const ids = dealers.map((d) => d.id);
  const inDealers = { dealerId: { in: ids } };
  // Network trend over the period, and the same totals for the period before it.
  const prev = previousWindow(from, now);
  const [trendLeads, trendBooks, prevLeads, prevBooks, prevDelivered] = await Promise.all([
    prisma.lead.findMany({ where: { ...inDealers, createdAt: { gte: from } }, select: { createdAt: true } }),
    prisma.booking.findMany({ where: { ...inDealers, status: { not: "CANCELLED" }, createdAt: { gte: from } }, select: { createdAt: true } }),
    prisma.lead.count({ where: { ...inDealers, createdAt: prev } }),
    prisma.booking.count({ where: { ...inDealers, status: { not: "CANCELLED" }, createdAt: prev } }),
    prisma.booking.count({ where: { ...inDealers, status: "COMPLETED", updatedAt: prev } }),
  ]);
  const b = bucketer(from, now);
  const series = fillSeries(b, { leads: trendLeads.map((x) => x.createdAt), bookings: trendBooks.map((x) => x.createdAt) });

  const [leads, open, drives, books, delivered, overdue, tickets, people, last] = await Promise.all([
    prisma.lead.groupBy({ by: ["dealerId"], _count: true, where: { ...inDealers, createdAt: { gte: from } } }),
    prisma.lead.groupBy({ by: ["dealerId"], _count: true, where: { ...inDealers, status: { notIn: [...CLOSED_LEADS] } } }),
    prisma.testDrive.groupBy({ by: ["dealerId"], _count: true, where: { ...inDealers, status: "COMPLETED", scheduledAt: { gte: from } } }),
    prisma.booking.groupBy({ by: ["dealerId"], _count: true, where: { ...inDealers, status: { not: "CANCELLED" }, createdAt: { gte: from } } }),
    prisma.booking.groupBy({ by: ["dealerId"], _count: true, where: { ...inDealers, status: "COMPLETED", updatedAt: { gte: from } } }),
    prisma.followUp.findMany({ where: { status: "PENDING", scheduledAt: { lt: now }, lead: inDealers }, select: { lead: { select: { dealerId: true } } } }),
    prisma.crmComplaint.groupBy({ by: ["dealerId"], _count: true, where: { ...inDealers, status: { in: [...OPEN_TICKETS] } } }),
    prisma.user.groupBy({ by: ["dealerId"], _count: true, where: { ...inDealers, disabled: false, crmRole: "SALES_EXECUTIVE" } }),
    prisma.lead.groupBy({ by: ["dealerId"], _max: { createdAt: true }, where: inDealers }),
  ]);
  const map = (rows: { dealerId: string | null; _count: number }[]) => new Map(rows.map((r) => [r.dealerId, r._count]));
  const L = map(leads), O = map(open), T = map(drives), B = map(books), D = map(delivered), K = map(tickets), P = map(people);
  const OD = new Map<string, number>();
  for (const x of overdue) if (x.lead.dealerId) OD.set(x.lead.dealerId, (OD.get(x.lead.dealerId) ?? 0) + 1);
  const LAST = new Map(last.map((r) => [r.dealerId, r._max.createdAt]));

  const rows: DealerListRow[] = dealers.map((d) => {
    const l = L.get(d.id) ?? 0;
    const b = B.get(d.id) ?? 0;
    return {
      id: d.id, code: d.code, name: d.name, city: d.city, state: d.state, region: d.region?.name ?? null, active: !d.disabled,
      leads: l, openLeads: O.get(d.id) ?? 0, testDrives: T.get(d.id) ?? 0, bookings: b, delivered: D.get(d.id) ?? 0,
      conversion: l ? Math.round((b / l) * 1000) / 10 : 0,
      overdueFollowUps: OD.get(d.id) ?? 0, openTickets: K.get(d.id) ?? 0, salespeople: P.get(d.id) ?? 0,
      lastLeadAt: LAST.get(d.id)?.toISOString() ?? null,
    };
  });
  const SORTS: Record<string, (a: DealerListRow, b: DealerListRow) => number> = {
    bookings: (a, b) => b.bookings - a.bookings || b.leads - a.leads,
    leads: (a, b) => b.leads - a.leads,
    conversion: (a, b) => b.conversion - a.conversion || b.bookings - a.bookings,
    overdue: (a, b) => b.overdueFollowUps - a.overdueFollowUps,
    tickets: (a, b) => b.openTickets - a.openTickets,
    name: (a, b) => a.name.localeCompare(b.name),
  };
  rows.sort(SORTS[f.sort ?? "bookings"] ?? SORTS.bookings);
  const sum = (k: keyof DealerListRow) => rows.reduce((t, r) => t + (r[k] as number), 0);
  const totalLeads = sum("leads");
  return {
    days,
    summary: {
      dealers: rows.length, active: rows.filter((r) => r.active).length,
      leads: totalLeads, bookings: sum("bookings"), delivered: sum("delivered"),
      conversion: totalLeads ? Math.round((sum("bookings") / totalLeads) * 1000) / 10 : 0,
      overdueFollowUps: sum("overdueFollowUps"), openTickets: sum("openTickets"),
    },
    /** Same totals for the `days` just before this period. */
    previous: {
      leads: prevLeads, bookings: prevBooks, delivered: prevDelivered,
      conversion: prevLeads ? Math.round((prevBooks / prevLeads) * 1000) / 10 : 0,
    },
    series,
    seriesUnit: b.unit,
    rows,
    regions: s.level === "central" ? await prisma.region.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
  };
}
