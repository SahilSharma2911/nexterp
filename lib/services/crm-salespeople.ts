import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { canApproveDiscount, type CrmScope } from "@/lib/crm-access";
import { lastDays, periodRange } from "@/lib/crm-period";

// Salespeople across the network and how each is doing. Central sees every
// dealership's team, a regional manager their area, a dealer owner / manager
// their own team. Numbers cover leads handed to the salesperson.

const CLOSED = ["CONVERTED", "LOST"] as const;
const SALES_ROLES = ["SALES_EXECUTIVE"];

/** Dealerships whose team this user may see. null = all. */
function teamDealers(s: CrmScope): string[] | null {
  if (s.level === "central") return null;
  if (s.level === "region") return s.dealerIds ?? [];
  if (s.level === "dealer" && canApproveDiscount(s) && s.dealerId) return s.dealerIds ?? [s.dealerId];
  throw new HttpError(403, "Only the central team, regional managers and dealer owners / managers can see salespeople.");
}

type Range = { from: Date; to: Date };
/** A picked day / month / year, else the last N days. */
const windowFor = (days: number, period?: string | null): Range => periodRange(period) ?? lastDays(days);

export type SalespersonRow = {
  id: string; name: string; email: string; dealerId: string | null; dealer: string | null; active: boolean;
  openLeads: number; assigned: number; testDrives: number; bookings: number; delivered: number;
  lost: number; conversion: number; bookedValue: number; overdueFollowUps: number; lastActivityAt: string | null;
};

/** Per-salesperson numbers for these users over the period. */
async function metrics(ids: string[], range: Range) {
  const { from, to } = range;
  const now = new Date();
  const mine = { salespersonId: { in: ids } };
  const [open, assigned, lost, drives, books, delivered, overdue, acts] = await Promise.all([
    prisma.lead.groupBy({ by: ["salespersonId"], _count: true, where: { ...mine, status: { notIn: [...CLOSED] } } }),
    prisma.lead.groupBy({ by: ["salespersonId"], _count: true, where: { ...mine, createdAt: { gte: from, lt: to } } }),
    prisma.lead.groupBy({ by: ["salespersonId"], _count: true, where: { ...mine, status: "LOST", updatedAt: { gte: from, lt: to } } }),
    prisma.testDrive.findMany({ where: { status: "COMPLETED", scheduledAt: { gte: from, lt: to }, lead: mine }, select: { lead: { select: { salespersonId: true } } } }),
    prisma.booking.findMany({ where: { status: { not: "CANCELLED" }, createdAt: { gte: from, lt: to }, lead: mine }, select: { amount: true, lead: { select: { salespersonId: true } } } }),
    prisma.booking.findMany({ where: { status: "COMPLETED", updatedAt: { gte: from, lt: to }, lead: mine }, select: { lead: { select: { salespersonId: true } } } }),
    prisma.followUp.findMany({ where: { status: "PENDING", scheduledAt: { lt: now }, lead: mine }, select: { lead: { select: { salespersonId: true } } } }),
    prisma.crmActivity.groupBy({ by: ["leadId"], _max: { at: true }, where: { lead: mine } }),
  ]);
  const count = (rows: { salespersonId: string | null; _count: number }[]) => new Map(rows.map((r) => [r.salespersonId, r._count]));
  const tally = <T,>(rows: T[], key: (r: T) => string | null | undefined, add: (r: T) => number = () => 1) => {
    const m = new Map<string, number>();
    for (const r of rows) { const k = key(r); if (k) m.set(k, (m.get(k) ?? 0) + add(r)); }
    return m;
  };
  // Last activity per salesperson: their leads' latest logged activity.
  const leadOwner = new Map(
    (await prisma.lead.findMany({ where: { id: { in: acts.map((a) => a.leadId).filter(Boolean) as string[] } }, select: { id: true, salespersonId: true } }))
      .map((l) => [l.id, l.salespersonId]),
  );
  const last = new Map<string, Date>();
  for (const a of acts) {
    const owner = a.leadId ? leadOwner.get(a.leadId) : null;
    if (owner && a._max.at && (!last.has(owner) || last.get(owner)! < a._max.at)) last.set(owner, a._max.at);
  }
  return {
    open: count(open), assigned: count(assigned), lost: count(lost),
    drives: tally(drives, (r) => r.lead?.salespersonId),
    books: tally(books, (r) => r.lead?.salespersonId),
    value: tally(books, (r) => r.lead?.salespersonId, (r) => Number(r.amount)),
    delivered: tally(delivered, (r) => r.lead?.salespersonId),
    overdue: tally(overdue, (r) => r.lead.salespersonId),
    last,
  };
}

export async function listSalespeople(
  s: CrmScope,
  f: { days?: number; period?: string; dealerId?: string; q?: string; status?: string; sort?: string } = {},
) {
  const scope = teamDealers(s);
  const days = Math.min(Math.max(f.days ?? 30, 1), 365);
  if (f.dealerId && scope && !scope.includes(f.dealerId)) throw new HttpError(403, "That dealership isn't in your area.");
  const where: Prisma.UserWhereInput = {
    crmRole: { in: SALES_ROLES },
    dealerId: f.dealerId ? f.dealerId : scope ? { in: scope } : { not: null },
    ...(f.status === "active" ? { disabled: false } : f.status === "disabled" ? { disabled: true } : {}),
    ...(f.q ? { OR: [{ name: { contains: f.q, mode: "insensitive" } }, { email: { contains: f.q, mode: "insensitive" } }] } : {}),
  };
  const users = await prisma.user.findMany({
    where, select: { id: true, name: true, email: true, disabled: true, dealerId: true, dealer: { select: { name: true } } },
    orderBy: { name: "asc" }, take: 1000,
  });
  const m = await metrics(users.map((u) => u.id), windowFor(days, f.period));
  const rows: SalespersonRow[] = users.map((u) => {
    const assigned = m.assigned.get(u.id) ?? 0;
    const bookings = m.books.get(u.id) ?? 0;
    return {
      id: u.id, name: u.name, email: u.email, dealerId: u.dealerId, dealer: u.dealer?.name ?? null, active: !u.disabled,
      openLeads: m.open.get(u.id) ?? 0, assigned, testDrives: m.drives.get(u.id) ?? 0, bookings,
      delivered: m.delivered.get(u.id) ?? 0, lost: m.lost.get(u.id) ?? 0,
      conversion: assigned ? Math.round((bookings / assigned) * 1000) / 10 : 0,
      bookedValue: m.value.get(u.id) ?? 0, overdueFollowUps: m.overdue.get(u.id) ?? 0,
      lastActivityAt: m.last.get(u.id)?.toISOString() ?? null,
    };
  });
  const SORTS: Record<string, (a: SalespersonRow, b: SalespersonRow) => number> = {
    bookings: (a, b) => b.bookings - a.bookings || b.conversion - a.conversion,
    conversion: (a, b) => b.conversion - a.conversion || b.bookings - a.bookings,
    open: (a, b) => b.openLeads - a.openLeads,
    overdue: (a, b) => b.overdueFollowUps - a.overdueFollowUps,
    value: (a, b) => b.bookedValue - a.bookedValue,
    name: (a, b) => a.name.localeCompare(b.name),
  };
  rows.sort(SORTS[f.sort ?? "bookings"] ?? SORTS.bookings);
  const sum = (k: keyof SalespersonRow) => rows.reduce((t, r) => t + (r[k] as number), 0);
  const assignedAll = sum("assigned");
  return {
    days,
    summary: {
      salespeople: rows.length, active: rows.filter((r) => r.active).length,
      assigned: assignedAll, bookings: sum("bookings"), delivered: sum("delivered"),
      conversion: assignedAll ? Math.round((sum("bookings") / assignedAll) * 1000) / 10 : 0,
      overdueFollowUps: sum("overdueFollowUps"),
    },
    rows,
    dealers: s.level === "central" || s.level === "region"
      ? await prisma.dealer.findMany({ where: scope ? { id: { in: scope } } : {}, select: { id: true, name: true }, orderBy: { name: "asc" } })
      : [],
  };
}

export async function salespersonDetail(s: CrmScope, userId: string, days = 30, period?: string | null) {
  const scope = teamDealers(s);
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, disabled: true, crmRole: true, createdAt: true, dealerId: true, dealer: { select: { name: true, code: true } } },
  });
  // Someone outside the user's area is "not found", same as a wrong id.
  if (!u || !u.dealerId || (scope && !scope.includes(u.dealerId))) throw new HttpError(404, "Salesperson not found");
  days = Math.min(Math.max(days, 1), 365);
  const m = await metrics([u.id], windowFor(days, period));
  const mine = { salespersonId: u.id };
  const now = new Date();
  const sixMonths = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const [openLeads, followUps, testDrives, bookings, activities, leadsByMonth, booksByMonth, byStatus] = await Promise.all([
    prisma.lead.findMany({
      where: { ...mine, status: { notIn: [...CLOSED] } }, orderBy: { updatedAt: "desc" }, take: 100,
      select: { id: true, name: true, status: true, temperature: true, interestedModel: true, createdAt: true, updatedAt: true, customer: { select: { name: true, mobile: true } } },
    }),
    prisma.followUp.findMany({
      where: { status: "PENDING", lead: mine }, orderBy: { scheduledAt: "asc" }, take: 50,
      select: { id: true, type: true, scheduledAt: true, leadId: true, customer: { select: { name: true } } },
    }),
    prisma.testDrive.findMany({
      where: { lead: mine, status: { in: ["SCHEDULED", "CONFIRMED", "RESCHEDULED"] } }, orderBy: { scheduledAt: "asc" }, take: 50,
      select: { id: true, model: true, scheduledAt: true, status: true, leadId: true, customer: { select: { name: true } } },
    }),
    prisma.booking.findMany({
      where: { lead: mine }, orderBy: { createdAt: "desc" }, take: 50,
      select: { id: true, name: true, model: true, amount: true, status: true, createdAt: true, customer: { select: { name: true } } },
    }),
    prisma.crmActivity.findMany({
      where: { lead: mine }, orderBy: { at: "desc" }, take: 30,
      select: { id: true, type: true, summary: true, at: true, leadId: true, createdBy: true, customer: { select: { name: true } } },
    }),
    prisma.lead.findMany({ where: { ...mine, createdAt: { gte: sixMonths } }, select: { createdAt: true } }),
    prisma.booking.findMany({ where: { lead: mine, status: { not: "CANCELLED" }, createdAt: { gte: sixMonths } }, select: { createdAt: true } }),
    prisma.lead.groupBy({ by: ["status"], _count: true, where: mine }),
  ]);
  const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;
  const trend = months.map((d) => ({
    month: d.toLocaleString("en-IN", { month: "short" }),
    leads: leadsByMonth.filter((l) => key(l.createdAt) === key(d)).length,
    bookings: booksByMonth.filter((b) => key(b.createdAt) === key(d)).length,
  }));
  const assigned = m.assigned.get(u.id) ?? 0;
  const booked = m.books.get(u.id) ?? 0;
  return {
    days,
    person: {
      id: u.id, name: u.name, email: u.email, active: !u.disabled, role: u.crmRole,
      dealerId: u.dealerId, dealer: u.dealer?.name ?? null, dealerCode: u.dealer?.code ?? null, since: u.createdAt.toISOString(),
    },
    kpis: {
      openLeads: m.open.get(u.id) ?? 0, assigned, testDrives: m.drives.get(u.id) ?? 0, bookings: booked,
      delivered: m.delivered.get(u.id) ?? 0, lost: m.lost.get(u.id) ?? 0,
      conversion: assigned ? Math.round((booked / assigned) * 1000) / 10 : 0,
      bookedValue: m.value.get(u.id) ?? 0, overdueFollowUps: m.overdue.get(u.id) ?? 0,
      lastActivityAt: m.last.get(u.id)?.toISOString() ?? null,
    },
    trend,
    byStatus: byStatus.map((r) => ({ status: r.status, count: r._count })),
    openLeads: openLeads.map((l) => ({
      id: l.id, name: l.name, status: l.status, temperature: l.temperature, model: l.interestedModel,
      customer: l.customer.name, mobile: l.customer.mobile, createdAt: l.createdAt.toISOString(), updatedAt: l.updatedAt.toISOString(),
    })),
    followUps: followUps.map((f) => ({ id: f.id, type: f.type, at: f.scheduledAt.toISOString(), leadId: f.leadId, customer: f.customer.name, overdue: f.scheduledAt < now })),
    testDrives: testDrives.map((t) => ({ id: t.id, model: t.model, at: t.scheduledAt.toISOString(), status: t.status, leadId: t.leadId, customer: t.customer.name })),
    bookings: bookings.map((b) => ({ id: b.id, name: b.name, model: b.model, amount: Number(b.amount), status: b.status, createdAt: b.createdAt.toISOString(), customer: b.customer.name })),
    activities: activities.map((a) => ({ id: a.id, type: a.type, summary: a.summary, at: a.at.toISOString(), leadId: a.leadId, by: a.createdBy, customer: a.customer.name })),
  };
}
