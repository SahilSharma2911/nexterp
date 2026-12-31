import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACCEPTANCE_SLA_HOURS } from "@/lib/crm-rules";
import { requireCentral } from "@/lib/crm-scope";
import { dealerRecordWhere, followUpWhere, leadWhere, type CrmScope } from "@/lib/crm-access";
import { average, fmtDuration, minutesToAssign, routingMode, testDriveFunnel, type AssignmentLike } from "@/lib/crm-dashboards";
import type { RoutingDashboard, TestDriveDashboard } from "@/modules/crm/dashboards/schema";

const since = (days: number) => new Date(Date.now() - days * 86400_000);
const clampDays = (d?: number | null) => Math.min(365, Math.max(1, Number(d) || 30));

// ── Lead routing ────────────────────────────────────────────────────────────
export async function routingDashboard(s: CrmScope, f: { days?: number | null; regionId?: string | null } = {}): Promise<RoutingDashboard> {
  // Routing (and the unassigned queue it reports) is the central team's.
  requireCentral(s);
  const days = clampDays(f.days);
  const where: Prisma.LeadWhereInput = {
    AND: [
      leadWhere(s) as Prisma.LeadWhereInput,
      { createdAt: { gte: since(days) } },
      ...(f.regionId ? [{ dealer: { regionId: f.regionId } }] : []),
    ],
  };
  const leads = await prisma.lead.findMany({
    where, take: 5000, orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, dealerId: true, dealer: { select: { id: true, name: true, city: true, state: true, region: { select: { name: true } } } } },
  });
  const assignments = await prisma.leadAssignment.findMany({
    where: { leadId: { in: leads.map((l) => l.id) } },
    select: { leadId: true, type: true, toDealerId: true, at: true, response: true, respondedAt: true },
  });
  const byLead = new Map<string, AssignmentLike[]>();
  for (const a of assignments) byLead.set(a.leadId, [...(byLead.get(a.leadId) ?? []), a]);

  let auto = 0, manual = 0, unassigned = 0;
  const waits: number[] = [];
  const regions = new Map<string, number>();
  const dealers = new Map<string, { id: string; name: string; city: string | null; state: string | null; count: number }>();
  for (const l of leads) {
    const h = byLead.get(l.id) ?? [];
    const mode = routingMode(l, h);
    if (mode === "AUTO") auto++; else if (mode === "MANUAL") manual++; else unassigned++;
    const w = minutesToAssign(l, h);
    if (w != null) waits.push(w);
    const region = l.dealer ? l.dealer.region?.name ?? "No region" : "Unassigned";
    regions.set(region, (regions.get(region) ?? 0) + 1);
    if (l.dealer) {
      const cur = dealers.get(l.dealer.id) ?? { id: l.dealer.id, name: l.dealer.name, city: l.dealer.city, state: l.dealer.state, count: 0 };
      cur.count++;
      dealers.set(l.dealer.id, cur);
    }
  }
  const responded = assignments.filter((a) => a.respondedAt && a.toDealerId);
  const responseMins = responded.map((a) => (a.respondedAt!.getTime() - a.at.getTime()) / 60_000);

  // Recent routing decisions (any lead in scope, newest first).
  const recent = await prisma.leadAssignment.findMany({
    where: { lead: leadWhere(s) as Prisma.LeadWhereInput },
    orderBy: { at: "desc" }, take: 15,
    select: {
      id: true, type: true, at: true, reason: true, assignedBy: true, response: true, toDealerId: true,
      lead: { select: { id: true, name: true, interestedModel: true, customer: { select: { name: true } } } },
    },
  });
  const dealerNames = new Map(
    (await prisma.dealer.findMany({
      where: { id: { in: [...new Set(recent.map((r) => r.toDealerId).filter(Boolean) as string[])] } },
      select: { id: true, name: true },
    })).map((d) => [d.id, d.name]),
  );
  const total = leads.length;
  const pct = (n: number) => (total ? Math.round((n / total) * 1000) / 10 : 0);
  const avg = average(waits);
  return {
    days,
    kpis: {
      total, auto, manual, unassigned, autoPct: pct(auto), manualPct: pct(manual), unassignedPct: pct(unassigned),
      avgAssignMinutes: avg, avgAssign: fmtDuration(avg),
      accepted: responded.filter((a) => a.response === "ACCEPTED").length,
      rejected: responded.filter((a) => a.response === "REJECTED").length,
      timedOut: responded.filter((a) => a.response === "TIMED_OUT").length,
      avgResponse: fmtDuration(average(responseMins.filter((_, i) => responded[i].response === "ACCEPTED"))),
    },
    regions: [...regions.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    dealers: [...dealers.values()].sort((a, b) => b.count - a.count),
    criteria: [
      { title: "Geography", text: "The lead's PIN code decides the dealers it can go to; the PIN's primary dealer comes first." },
      { title: "Vehicle interest", text: "Only dealers authorised for the model the customer wants are considered." },
      { title: "Dealer capacity", text: "Dealers at their open-lead limit are skipped; the lightest load wins a tie." },
      { title: "Priority & loyalty", text: "A returning customer goes back to their dealer; otherwise higher routing priority wins." },
      { title: "Acceptance SLA", text: `A dealer has ${ACCEPTANCE_SLA_HOURS} h to accept; after that the lead is rerouted automatically.` },
    ],
    recent: recent.map((r) => ({
      id: r.id, leadId: r.lead.id, lead: r.lead.name, customer: r.lead.customer.name, model: r.lead.interestedModel,
      type: r.type, dealer: r.toDealerId ? dealerNames.get(r.toDealerId) ?? "Dealer" : null,
      by: r.assignedBy, response: r.response, reason: r.reason, at: r.at.toISOString(),
    })),
  };
}

// ── Test drives & follow-ups ────────────────────────────────────────────────
export async function testDriveDashboard(s: CrmScope, f: { days?: number | null } = {}): Promise<TestDriveDashboard> {
  const days = clampDays(f.days);
  const from = since(days);
  const scope = dealerRecordWhere(s) as Prisma.TestDriveWhereInput;
  const drives = await prisma.testDrive.findMany({
    where: { AND: [scope, { scheduledAt: { gte: from } }] },
    take: 5000,
    select: {
      status: true, satisfaction: true, scheduledAt: true,
      dealer: { select: { city: true } },
      lead: { select: { temperature: true, bookings: { orderBy: { createdAt: "asc" }, take: 1, select: { createdAt: true } } } },
    },
  });
  const funnel = testDriveFunnel(drives.map((d) => ({
    status: d.status, satisfaction: d.satisfaction, scheduledAt: d.scheduledAt,
    leadTemperature: d.lead?.temperature ?? null, leadBookingAt: d.lead?.bookings[0]?.createdAt ?? null,
  })));

  // Per city: today's drives (IST calendar day) and the whole period; cancelled ones don't count.
  const istDay = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const todayKey = istDay(new Date());
  const cityMap = new Map<string, { city: string; today: number; period: number }>();
  for (const d of drives) {
    if (d.status === "CANCELLED") continue;
    const city = d.dealer?.city?.trim() || "No city";
    const c = cityMap.get(city) ?? { city, today: 0, period: 0 };
    c.period++;
    if (istDay(d.scheduledAt) === todayKey) c.today++;
    cityMap.set(city, c);
  }
  const byCity = [...cityMap.values()].sort((a, b) => b.today - a.today || b.period - a.period || a.city.localeCompare(b.city));

  const upcoming = await prisma.testDrive.findMany({
    where: { AND: [scope, { status: { in: ["REQUESTED", "SCHEDULED", "CONFIRMED", "RESCHEDULED"] }, scheduledAt: { gte: new Date(Date.now() - 3600_000) } }] },
    orderBy: { scheduledAt: "asc" }, take: 8,
    select: { id: true, model: true, scheduledAt: true, status: true, leadId: true, customerId: true, customer: { select: { name: true } }, dealer: { select: { name: true } } },
  });
  const soon = new Date(Date.now() + 24 * 3600_000);
  const fuScope = followUpWhere(s) as Prisma.FollowUpWhereInput;
  const [dueFollowUps, dueCount] = await Promise.all([
    prisma.followUp.findMany({
      where: { AND: [fuScope, { status: "PENDING", scheduledAt: { lte: soon } }] },
      orderBy: { scheduledAt: "asc" }, take: 8,
      select: { id: true, type: true, scheduledAt: true, leadId: true, customerId: true, customer: { select: { name: true } } },
    }),
    prisma.followUp.count({ where: { AND: [fuScope, { status: "PENDING", scheduledAt: { lte: soon } }] } }),
  ]);

  // Messages to customers whose leads this user can see.
  const commsWhere: Prisma.CommunicationLogWhereInput =
    s.dealerIds === null
      ? { createdAt: { gte: from } }
      : { createdAt: { gte: from }, leadId: { in: (await prisma.lead.findMany({ where: leadWhere(s) as Prisma.LeadWhereInput, select: { id: true }, take: 5000 })).map((l) => l.id) } };
  const [messages, recentComms] = await Promise.all([
    prisma.communicationLog.groupBy({ by: ["status"], where: commsWhere, _count: true }),
    prisma.communicationLog.findMany({
      where: commsWhere, orderBy: { createdAt: "desc" }, take: 10,
      select: { id: true, channel: true, body: true, status: true, recipient: true, createdAt: true, customerId: true, leadId: true },
    }),
  ]);
  const names = new Map(
    (await prisma.crmCustomer.findMany({
      where: { id: { in: recentComms.map((m) => m.customerId).filter(Boolean) as string[] } },
      select: { id: true, name: true },
    })).map((c) => [c.id, c.name]),
  );
  const now = Date.now();
  return {
    days,
    kpis: {
      scheduled: funnel.scheduled, completed: funnel.completed, completedPct: funnel.completedPct,
      followUpsDue: dueCount,
      messagesSent: messages.find((m) => m.status === "SENT")?._count ?? 0,
      messagesTotal: messages.reduce((t, m) => t + m._count, 0),
      booked: funnel.booked, conversionRate: funnel.conversionRate,
    },
    funnel: [
      { label: "Test drives scheduled", count: funnel.scheduled, pct: 100 },
      { label: "Test drives completed", count: funnel.completed, pct: funnel.completedPct },
      { label: "Interested", count: funnel.interested, pct: funnel.interestedPct },
      { label: "Booked", count: funnel.booked, pct: funnel.bookedPct },
    ],
    byCity,
    upcoming: upcoming.map((t) => ({
      id: t.id, leadId: t.leadId, customerId: t.customerId, customer: t.customer.name, model: t.model, dealer: t.dealer?.name ?? null,
      at: t.scheduledAt.toISOString(), status: t.status,
    })),
    followUps: dueFollowUps.map((x) => ({
      id: x.id, leadId: x.leadId, customerId: x.customerId, customer: x.customer.name, type: x.type, at: x.scheduledAt.toISOString(),
      overdue: x.scheduledAt.getTime() < now,
    })),
    recentComms: recentComms.map((m) => ({
      id: m.id, customer: m.customerId ? names.get(m.customerId) ?? m.recipient : m.recipient, channel: m.channel,
      body: m.body, status: m.status, at: m.createdAt.toISOString(), leadId: m.leadId, customerId: m.customerId,
    })),
  };
}
