import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { buildScope, type CrmScope } from "@/lib/crm-access";
import { managedDealerIds } from "@/lib/crm-scope";
import { dealerPerformance } from "@/lib/services/crm-performance";
import { ACCEPTANCE_SLA_HOURS } from "@/lib/crm-rules";
import type { DealerPerfRow } from "@/modules/crm/performance/schema";
import { lastActivityAt, managerProgress, managerTrend } from "@/lib/services/crm-sales-manager-targets";
import { periodKind } from "@/lib/crm-period";

// Seeka's own sales managers — each looks after the dealers central puts them
// on. Central sees all of them; a manager can open their own page. The numbers
// come from dealerPerformance() run with the manager's own scope, so they always
// match what the manager sees on Dealer Performance.

const ROLE = "REGIONAL_MANAGER";
const OPEN_REQUEST = ["PENDING", "IN_PROGRESS"] as const;
const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** The manager's own scope, as if they were signed in. */
async function scopeOf(u: { id: string; name: string; role: string; crmRole: string | null; dealerId: string | null; regionId: string | null }) {
  return buildScope(u, await managedDealerIds(u));
}

type Totals = { leads: number; testDrives: number; bookings: number; deliveries: number };
const totals = (rows: DealerPerfRow[]) => ({
  actual: rows.reduce<Totals>((t, r) => ({ leads: t.leads + r.leads, testDrives: t.testDrives + r.testDrivesCompleted, bookings: t.bookings + r.bookings, deliveries: t.deliveries + r.deliveries }), { leads: 0, testDrives: 0, bookings: 0, deliveries: 0 }),
  target: rows.reduce<Totals>((t, r) => ({
    leads: t.leads + (r.target?.leads ?? 0), testDrives: t.testDrives + (r.target?.testDrives ?? 0),
    bookings: t.bookings + (r.target?.bookings ?? 0), deliveries: t.deliveries + (r.target?.deliveries ?? 0),
  }), { leads: 0, testDrives: 0, bookings: 0, deliveries: 0 }),
});
const pct = (a: number, t: number) => (t ? Math.round((a / t) * 100) : null);

export async function listSalesManagers(s: CrmScope, period = thisMonth()) {
  if (s.level !== "central") throw new HttpError(403, "Only the Seeka central team sees all sales managers.");
  const users = await prisma.user.findMany({
    where: { crmRole: ROLE },
    select: { id: true, name: true, email: true, role: true, crmRole: true, dealerId: true, regionId: true, disabled: true },
    orderBy: { name: "asc" },
  });
  const rows = [];
  for (const u of users) {
    const perf = await dealerPerformance(await scopeOf(u), period);
    const t = totals(perf.dealers);
    // Achievement compares like with like: only dealers that have a target.
    const onTarget = totals(perf.dealers.filter((r) => r.target)).actual;
    const ids = perf.dealers.map((d) => d.dealerId);
    const [tasks, mine, lastActive] = await Promise.all([taskCounts(u.id, perf.dealers), managerProgress(u.id, period, ids), lastActivityAt(u.name)]);
    rows.push({
      id: u.id, name: u.name, email: u.email, active: !u.disabled,
      dealers: perf.dealers.length,
      ...t.actual,
      bookingTarget: t.target.bookings,
      bookingsOnTarget: onTarget.bookings,
      achievement: pct(onTarget.bookings, t.target.bookings),
      noTarget: perf.dealers.filter((r) => r.progress.status === "NO_TARGET").length,
      behind: perf.dealers.filter((r) => r.progress.status === "BEHIND" || r.progress.status === "MISSED").length,
      openTasks: tasks,
      overdueFollowUps: perf.dealers.reduce((a, r) => a + r.overdueFollowUps, 0),
      lastActivityAt: lastActive,
      /** Central's own target for this manager (vs actuals across all their dealers). */
      managerTarget: mine,
    });
  }
  return { period, rows };
}

/** Open work for a manager: requests sent to them + dealers needing attention. */
async function taskCounts(userId: string, dealers: DealerPerfRow[]) {
  const requests = await prisma.approvalRequest.count({ where: { assigneeUserId: userId, status: { in: [...OPEN_REQUEST] } } });
  return requests + dealers.filter((r) => r.progress.status === "NO_TARGET" || r.progress.status === "BEHIND" || r.progress.status === "MISSED").length;
}

export async function salesManagerDetail(s: CrmScope, id: string, period = thisMonth()) {
  // Central sees anyone; a manager only their own page.
  if (!(s.level === "central" || (s.level === "region" && s.userId === id))) throw new HttpError(404, "Sales manager not found");
  if (!periodKind(period)) throw new HttpError(422, "Use YYYY-MM-DD, YYYY-MM or YYYY for the period");
  const u = await prisma.user.findFirst({
    where: { id, crmRole: ROLE },
    select: { id: true, name: true, email: true, role: true, crmRole: true, dealerId: true, regionId: true, disabled: true, createdAt: true },
  });
  if (!u) throw new HttpError(404, "Sales manager not found");
  const perf = await dealerPerformance(await scopeOf(u), period);
  const ids = perf.dealers.map((d) => d.dealerId);
  const [mine, trend, lastActive] = await Promise.all([managerProgress(u.id, period, ids), managerTrend(u.id, period, ids), lastActivityAt(u.name)]);
  const slaCutoff = new Date(Date.now() - ACCEPTANCE_SLA_HOURS * 3600_000);
  const [info, requests, waiting, unassigned] = await Promise.all([
    prisma.dealer.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, city: true, state: true } }),
    prisma.approvalRequest.findMany({
      where: { assigneeUserId: u.id, status: { in: [...OPEN_REQUEST] } }, orderBy: { createdAt: "desc" }, take: 50,
      select: { id: true, kind: true, title: true, subject: true, details: true, requestedByName: true, status: true, createdAt: true, href: true },
    }),
    prisma.lead.findMany({
      where: { dealerId: { in: ids }, acceptanceStatus: "PENDING", assignedAt: { lt: slaCutoff } }, orderBy: { assignedAt: "asc" }, take: 50,
      select: { id: true, name: true, assignedAt: true, dealer: { select: { name: true } }, customer: { select: { name: true } } },
    }),
    prisma.lead.count({ where: { dealerId: null, status: { notIn: ["LOST", "CONVERTED"] } } }),
  ]);
  const meta = new Map(info.map((d) => [d.id, d]));
  const t = totals(perf.dealers);
  const onTarget = totals(perf.dealers.filter((r) => r.target)).actual;
  const dealers = perf.dealers.map((r) => ({
    id: r.dealerId, name: r.dealer, code: meta.get(r.dealerId)?.code ?? "", city: meta.get(r.dealerId)?.city ?? null, state: meta.get(r.dealerId)?.state ?? null,
    leads: r.leads, testDrives: r.testDrivesCompleted, bookings: r.bookings, deliveries: r.deliveries, open: r.open,
    overdueFollowUps: r.overdueFollowUps, target: r.target, progress: r.progress,
    waiting: waiting.filter((l) => l.dealer?.name === r.dealer).length,
  }));

  // The to-do list: things this manager should act on now.
  const tasks = [
    ...requests.map((q) => ({
      kind: "REQUEST" as const, id: q.id, title: q.subject || q.title, detail: [q.details, q.requestedByName ? `from ${q.requestedByName}` : null].filter(Boolean).join(" · "),
      href: q.href || "/approvals", at: q.createdAt.toISOString(),
    })),
    ...dealers.filter((d) => d.progress.status === "NO_TARGET").map((d) => ({
      kind: "SET_TARGET" as const, id: `t-${d.id}`, title: `Set ${period} target for ${d.name}`, detail: "No target yet this month", href: "/crm/performance", at: null,
    })),
    ...dealers.filter((d) => d.progress.status === "BEHIND" || d.progress.status === "MISSED").map((d) => ({
      kind: "BEHIND" as const, id: `b-${d.id}`, title: `${d.name} is behind target`, detail: `${d.progress.pct ?? 0}% of the month's target`, href: `/crm/dealer-analytics?dealer=${d.id}`, at: null,
    })),
    ...waiting.map((l) => ({
      kind: "WAITING" as const, id: `w-${l.id}`, title: `${l.name} waiting for ${l.dealer?.name ?? "the dealer"} to accept`,
      detail: `${l.customer.name} · over ${ACCEPTANCE_SLA_HOURS}h`, href: `/crm/leads/${l.id}`, at: l.assignedAt?.toISOString() ?? null,
    })),
    ...(unassigned
      ? [{ kind: "UNASSIGNED" as const, id: "unassigned", title: `${unassigned} lead${unassigned === 1 ? "" : "s"} with no dealer yet`, detail: "Route them to one of your dealers", href: "/crm/leads?unassigned=1", at: null }]
      : []),
  ];

  return {
    period,
    person: { id: u.id, name: u.name, email: u.email, active: !u.disabled, since: u.createdAt.toISOString(), lastActivityAt: lastActive },
    /** Central's target for this manager this month, and how far along they are. */
    managerTarget: mine,
    /** Last 6 months: manager target vs achieved. */
    trend,
    canSetManagerTarget: s.level === "central",
    totals: {
      dealers: dealers.length, ...t.actual,
      target: t.target,
      /** Actuals of the dealers that have a target — compare these with `target`. */
      onTarget,
      achievement: pct(onTarget.bookings, t.target.bookings),
      behind: dealers.filter((d) => d.progress.status === "BEHIND" || d.progress.status === "MISSED").length,
      noTarget: dealers.filter((d) => d.progress.status === "NO_TARGET").length,
    },
    dealers,
    tasks,
  };
}
