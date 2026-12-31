import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import type { CrmScope } from "@/lib/crm-access";
import { recordAudit } from "@/lib/services/audit-log";
import { monthElapsed } from "@/lib/crm-targets";
import { periodEndMonth, periodKind, periodRange, targetMonths } from "@/lib/crm-period";
import {
  MANAGER_ACTIVITY_TYPES,
  type ManagerActivityItem,
  type ManagerActivityType,
  type ManagerMetric,
  type ManagerNumbers,
  type ManagerProgress,
  type ManagerTargetNumbers,
  type ManagerTargetValues,
} from "@/modules/crm/salespeople/manager-target-schema";

// Targets central sets for Seeka's own sales managers, how far along each one
// is (actuals across the dealers central put them on), and what they've been
// doing. Actions are matched on the manager's name, which is what every CRM
// write records as its actor (LeadAssignment.assignedBy, AuditLog.actor, …).

const ROLE = "REGIONAL_MANAGER";
const METRICS: ManagerMetric[] = ["leads", "bookings", "deliveries", "bookingValue"];
const PERIOD = /^\d{4}-\d{2}$/;

export const currentPeriod = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
/** [start, end) of a day / month / year in IST — same window Dealer Performance uses. */
function windowOf(period: string) {
  const r = periodRange(period);
  if (!r) throw new HttpError(422, "Use YYYY-MM-DD, YYYY-MM or YYYY for the period");
  return { start: r.from, end: r.to };
}
/** The `n` months ending with `period`, oldest first. */
function lastMonths(period: string, n: number) {
  const [y, m] = period.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}
/** Targets are set per month. */
function checkPeriod(period: string) {
  if (!PERIOD.test(period)) throw new HttpError(422, "Use YYYY-MM for the period");
}
/** Viewing works for a day, a month or a year. */
function checkViewPeriod(period: string) {
  if (!periodKind(period)) throw new HttpError(422, "Use YYYY-MM-DD, YYYY-MM or YYYY for the period");
}

/** Central sees any manager; a manager only themself. Everyone else: not found. */
export async function assertManagerVisible(s: CrmScope, id: string) {
  if (!(s.level === "central" || (s.level === "region" && s.userId === id))) throw new HttpError(404, "Sales manager not found");
  const u = await prisma.user.findFirst({ where: { id, crmRole: ROLE }, select: { id: true, name: true } }).catch(() => null);
  if (!u) throw new HttpError(404, "Sales manager not found");
  return u;
}

/** Active dealers central has put this manager on. */
export async function managerDealerIds(userId: string) {
  const ds = await prisma.dealer.findMany({ where: { salesManagerId: userId, disabled: false }, select: { id: true } });
  return ds.map((d) => d.id);
}

/** What the manager's dealers did in a month (definitions match Dealer Performance). */
export async function managerActuals(dealerIds: string[], period: string): Promise<ManagerNumbers> {
  if (!dealerIds.length) return { leads: 0, bookings: 0, deliveries: 0, bookingValue: 0 };
  const { start, end } = windowOf(period);
  const inPeriod = { gte: start, lt: end };
  const onDealers = { dealerId: { in: dealerIds } };
  const booked: Prisma.BookingWhereInput = { ...onDealers, createdAt: inPeriod, status: { not: "CANCELLED" } };
  const [leads, bookings, deliveries, value] = await Promise.all([
    prisma.lead.count({ where: { ...onDealers, createdAt: inPeriod } }),
    prisma.booking.count({ where: booked }),
    prisma.booking.count({ where: { ...onDealers, status: "COMPLETED", updatedAt: inPeriod } }),
    prisma.booking.aggregate({ where: booked, _sum: { amount: true } }),
  ]);
  return { leads, bookings, deliveries, bookingValue: Number(value._sum.amount ?? 0) };
}

type TargetRow = { leads: number | null; bookings: number | null; deliveries: number | null; bookingValue: Prisma.Decimal | number | null; setBy: string | null; updatedAt: Date };
const toNumbers = (t: TargetRow): ManagerTargetNumbers => ({
  leads: t.leads, bookings: t.bookings, deliveries: t.deliveries, bookingValue: t.bookingValue == null ? null : Number(t.bookingValue),
});

/** Pure: target vs actual → per-metric %, overall % and pace for the month. */
export function progressOf(period: string, row: TargetRow | null, actual: ManagerNumbers, now = new Date()): ManagerProgress {
  const target = row ? toNumbers(row) : null;
  const metrics = target
    ? METRICS.filter((k) => (target[k] ?? 0) > 0).map((k) => ({
        key: k, actual: actual[k], target: target[k]!, pct: Math.round((actual[k] / target[k]!) * 100),
      }))
    : [];
  const base = { period, target: metrics.length ? target : null, actual, metrics, setBy: row?.setBy ?? null, updatedAt: row?.updatedAt.toISOString() ?? null };
  if (!metrics.length) return { ...base, pct: null, status: "NO_TARGET" };
  const pct = Math.round(metrics.reduce((a, m) => a + Math.min(m.pct, 100), 0) / metrics.length);
  const elapsed = monthElapsed(period, now);
  const status = metrics.every((m) => m.actual >= m.target) ? "ACHIEVED"
    : elapsed >= 1 ? "MISSED"
      : pct >= Math.round(elapsed * 100) ? "ON_TRACK" : "BEHIND";
  return { ...base, pct, status };
}

/** One manager's day / month / year — `dealerIds` may be passed when already known. */
export async function managerProgress(userId: string, period: string, dealerIds?: string[]): Promise<ManagerProgress> {
  checkViewPeriod(period);
  const ids = dealerIds ?? (await managerDealerIds(userId));
  const months = targetMonths(period);
  const [rows, actual] = await Promise.all([
    months.length ? prisma.salesManagerTarget.findMany({ where: { userId, period: { in: months } } }) : Promise.resolve([]),
    managerActuals(ids, period),
  ]);
  return progressOf(period, sumTargets(rows), actual);
}

/** A year's target = its months added up (a metric with no month set stays unset). */
function sumTargets(rows: TargetRow[]): TargetRow | null {
  if (!rows.length) return null;
  if (rows.length === 1) return rows[0];
  const add = (k: "leads" | "bookings" | "deliveries") => rows.some((r) => r[k] != null) ? rows.reduce((t, r) => t + (r[k] ?? 0), 0) : null;
  const value = rows.some((r) => r.bookingValue != null) ? rows.reduce((t, r) => t + Number(r.bookingValue ?? 0), 0) : null;
  const latest = rows.reduce((a, b) => (a.updatedAt > b.updatedAt ? a : b));
  return {
    leads: add("leads"), bookings: add("bookings"), deliveries: add("deliveries"),
    bookingValue: value,
    setBy: latest.setBy, updatedAt: latest.updatedAt,
  };
}

/** Last `months` months ending at `period`: target vs achieved per month. */
export async function managerTrend(userId: string, period: string, dealerIds: string[], months = 6) {
  checkViewPeriod(period);
  // A year shows its 12 months; a day or a month, the months up to it.
  const periods = periodKind(period) === "year" ? targetMonths(period) : lastMonths(periodEndMonth(period), months);
  const rows = await prisma.salesManagerTarget.findMany({ where: { userId, period: { in: periods } } });
  const byPeriod = new Map(rows.map((r) => [r.period, r]));
  return Promise.all(periods.map(async (p) => {
    const pr = progressOf(p, byPeriod.get(p) ?? null, await managerActuals(dealerIds, p));
    return { period: p, target: pr.target, actual: pr.actual, pct: pr.pct, status: pr.status };
  }));
}

/** GET a manager's target for a month: central, or the manager themself. */
export async function getManagerTarget(s: CrmScope, id: string, period = currentPeriod()) {
  checkViewPeriod(period);
  const u = await assertManagerVisible(s, id);
  return { person: u, canEdit: s.level === "central", progress: await managerProgress(u.id, period) };
}

/** Central sets (or clears, when every metric is blank) a manager's monthly target. */
export async function setManagerTarget(s: CrmScope, id: string, v: ManagerTargetValues) {
  if (s.level !== "central") throw new HttpError(403, "Only the Seeka central team can set a sales manager's target.");
  checkPeriod(v.period);
  const u = await prisma.user.findFirst({ where: { id, crmRole: ROLE }, select: { id: true, name: true } }).catch(() => null);
  if (!u) throw new HttpError(404, "Sales manager not found");
  const data = { leads: v.leads, bookings: v.bookings, deliveries: v.deliveries, bookingValue: v.bookingValue, setBy: s.userName };
  const empty = METRICS.every((k) => v[k] == null || v[k] === 0);
  if (empty) await prisma.salesManagerTarget.deleteMany({ where: { userId: u.id, period: v.period } });
  else
    await prisma.salesManagerTarget.upsert({
      where: { userId_period: { userId: u.id, period: v.period } },
      update: data,
      create: { userId: u.id, period: v.period, ...data },
    });
  await recordAudit(prisma, {
    entity: "SalesManagerTarget", entityId: u.id, entityLabel: `${u.name} ${v.period}`,
    action: empty ? "MANAGER_TARGET_CLEARED" : "MANAGER_TARGET_SET", actor: s.userName, detail: { ...v },
  });
  return managerProgress(u.id, v.period);
}

// ── Activity ────────────────────────────────────────────────────────────────

/** When the manager last did anything in the CRM (null = never). */
export async function lastActivityAt(name: string): Promise<string | null> {
  const [a, b, c, d, e] = await Promise.all([
    prisma.leadAssignment.aggregate({ where: { assignedBy: name }, _max: { at: true } }),
    prisma.auditLog.aggregate({ where: { actor: name }, _max: { createdAt: true } }),
    prisma.crmActivity.aggregate({ where: { createdBy: name }, _max: { at: true } }),
    prisma.followUp.aggregate({ where: { completedBy: name }, _max: { completedAt: true } }),
    prisma.followUp.aggregate({ where: { salesperson: name }, _max: { createdAt: true } }),
  ]);
  const all = [a._max.at, b._max.createdAt, c._max.at, d._max.completedAt, e._max.createdAt].filter((x): x is Date => !!x);
  return all.length ? new Date(Math.max(...all.map((x) => x.getTime()))).toISOString() : null;
}

const ACTIVITY_LABEL: Record<string, string> = {
  CALL: "Logged a call", WHATSAPP: "Sent a WhatsApp", SMS: "Sent an SMS", EMAIL: "Sent an email", MEETING: "Logged a meeting",
  VISIT: "Logged a visit", DEMO: "Logged a demo", TEST_DRIVE: "Logged a test drive", FOLLOW_UP: "Logged a follow-up", NOTE: "Added a note", OTHER: "Logged an activity",
};
const STATUS_LABEL = (s: unknown) => (typeof s === "string" ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ") : "—");
/** Lead audit actions that LeadAssignment already covers. */
const ASSIGN_ACTIONS = new Set(["MANUAL", "REASSIGN", "AUTO", "UNASSIGNED"]);

export type ActivityFilter = { type?: string | null; from?: string | null; to?: string | null; limit?: number };

/** Newest-first feed of what a sales manager did: routing, targets, contacts, follow-ups, status changes. */
export async function managerActivity(s: CrmScope, id: string, f: ActivityFilter = {}) {
  const u = await assertManagerVisible(s, id);
  const type = f.type && (MANAGER_ACTIVITY_TYPES as string[]).includes(f.type) ? (f.type as ManagerActivityType) : null;
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  if ((f.from && !DAY.test(f.from)) || (f.to && !DAY.test(f.to))) throw new HttpError(422, "Use YYYY-MM-DD for dates");
  // Dates are India days.
  const gte = f.from ? new Date(`${f.from}T00:00:00+05:30`) : undefined;
  const lt = f.to ? new Date(new Date(`${f.to}T00:00:00+05:30`).getTime() + 86_400_000) : undefined;
  const range = gte || lt ? { ...(gte ? { gte } : {}), ...(lt ? { lt } : {}) } : undefined;
  const take = Math.min(Math.max(f.limit ?? 100, 1), 300);
  const want = (t: ManagerActivityType) => !type || type === t;
  const name = u.name;

  const [assignments, audits, activities, fuDone, fuMade] = await Promise.all([
    want("ASSIGNMENT")
      ? prisma.leadAssignment.findMany({
          where: { assignedBy: name, ...(range ? { at: range } : {}) }, orderBy: { at: "desc" }, take,
          select: { id: true, leadId: true, type: true, reason: true, fromDealerId: true, toDealerId: true, at: true, lead: { select: { name: true } } },
        })
      : [],
    prisma.auditLog.findMany({
      where: { actor: name, ...(range ? { createdAt: range } : {}) }, orderBy: { createdAt: "desc" }, take,
      select: { id: true, entity: true, entityId: true, entityLabel: true, action: true, reason: true, detail: true, createdAt: true },
    }),
    want("ACTIVITY")
      ? prisma.crmActivity.findMany({
          where: { createdBy: name, ...(range ? { at: range } : {}) }, orderBy: { at: "desc" }, take,
          select: { id: true, type: true, title: true, summary: true, leadId: true, at: true, customer: { select: { name: true } } },
        })
      : [],
    want("FOLLOW_UP")
      ? prisma.followUp.findMany({
          where: { completedBy: name, ...(range ? { completedAt: range } : { completedAt: { not: null } }) }, orderBy: { completedAt: "desc" }, take,
          select: { id: true, leadId: true, outcome: true, completedAt: true, customer: { select: { name: true } } },
        })
      : [],
    want("FOLLOW_UP")
      ? prisma.followUp.findMany({
          where: { salesperson: name, ...(range ? { createdAt: range } : {}) }, orderBy: { createdAt: "desc" }, take,
          select: { id: true, leadId: true, type: true, scheduledAt: true, createdAt: true, customer: { select: { name: true } } },
        })
      : [],
  ]);

  const dealerIds = [...new Set(assignments.flatMap((a) => [a.fromDealerId, a.toDealerId]).filter((x): x is string => !!x))];
  const dealers = new Map((await prisma.dealer.findMany({ where: { id: { in: dealerIds } }, select: { id: true, name: true } })).map((d) => [d.id, d.name]));
  const dn = (x: string | null) => (x ? dealers.get(x) ?? "a dealer" : "no dealer");
  const day = (d: Date) => d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

  const items: ManagerActivityItem[] = [];
  for (const a of assignments)
    items.push({
      id: `la-${a.id}`, type: "ASSIGNMENT",
      title: a.type === "REASSIGN" ? `Reassigned ${a.lead.name} from ${dn(a.fromDealerId)} to ${dn(a.toDealerId)}` : `Assigned ${a.lead.name} to ${dn(a.toDealerId)}`,
      detail: a.reason, href: `/crm/leads/${a.leadId}`, at: a.at.toISOString(),
    });
  for (const r of audits) {
    const d = (r.detail ?? {}) as Record<string, unknown>;
    let t: ManagerActivityType = "OTHER";
    let title = `${STATUS_LABEL(r.action)} · ${r.entity}${r.entityLabel ? ` ${r.entityLabel}` : ""}`;
    let detail: string | null = r.reason;
    let href: string | null = null;
    if (r.entity === "Lead" && ASSIGN_ACTIONS.has(r.action)) continue; // shown from LeadAssignment
    if (r.entity === "DealerTarget" && r.action === "TARGET_SET") {
      t = "TARGET";
      title = `Set dealer target · ${r.entityLabel ?? "dealer"}`;
      detail = ["leads", "testDrives", "bookings", "deliveries"].map((k) => `${k === "testDrives" ? "test drives" : k} ${d[k] ?? 0}`).join(" · ");
      href = `/crm/performance${typeof d.period === "string" ? `?period=${d.period}` : ""}`;
    } else if (r.entity === "Lead" && r.action === "STATUS_CHANGED") {
      t = "STATUS";
      title = `${r.entityLabel ?? "Lead"}: ${STATUS_LABEL(d.from)} → ${STATUS_LABEL(d.to)}`;
      href = `/crm/leads/${r.entityId}`;
    } else if (r.entity === "Lead" && r.action === "SALESPERSON_SET") {
      t = "ASSIGNMENT";
      title = `Gave ${r.entityLabel ?? "a lead"} to ${typeof d.salesperson === "string" ? d.salesperson : "a salesperson"}`;
      href = `/crm/leads/${r.entityId}`;
    } else if (r.entity === "FollowUp") {
      t = "FOLLOW_UP";
      title = r.action === "CANCELLED" ? "Cancelled a follow-up" : r.action === "RESCHEDULED" ? "Rescheduled a follow-up" : `Follow-up ${STATUS_LABEL(r.action).toLowerCase()}`;
      if (typeof d.to === "string") detail = `to ${day(new Date(d.to))}`;
    } else if (r.entity === "Lead") {
      href = `/crm/leads/${r.entityId}`;
    }
    if (want(t)) items.push({ id: `au-${r.id}`, type: t, title, detail, href, at: r.createdAt.toISOString() });
  }
  for (const a of activities)
    items.push({
      id: `ac-${a.id}`, type: "ACTIVITY",
      title: `${ACTIVITY_LABEL[a.type] ?? "Logged an activity"} · ${a.customer.name}`,
      detail: a.title || a.summary, href: a.leadId ? `/crm/leads/${a.leadId}` : null, at: a.at.toISOString(),
    });
  for (const x of fuDone)
    items.push({ id: `fd-${x.id}`, type: "FOLLOW_UP", title: `Completed a follow-up · ${x.customer.name}`, detail: x.outcome, href: `/crm/leads/${x.leadId}`, at: x.completedAt!.toISOString() });
  for (const x of fuMade)
    items.push({
      id: `fs-${x.id}`, type: "FOLLOW_UP", title: `Scheduled a follow-up · ${x.customer.name}`,
      detail: `${x.type ? `${x.type} · ` : ""}due ${day(x.scheduledAt)}`, href: `/crm/leads/${x.leadId}`, at: x.createdAt.toISOString(),
    });

  items.sort((a, b) => b.at.localeCompare(a.at));
  return { person: u, items: items.slice(0, take) };
}
