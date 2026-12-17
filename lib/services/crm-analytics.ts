import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { leadWhere, type CrmScope } from "@/lib/crm-access";
import { LEAD_STATUSES, STATUS_LABELS } from "@/modules/crm/leads/schema";

const round1 = (n: number) => Math.round(n * 10) / 10;

export type CrmAnalyticsFilters = {
  from?: string; // YYYY-MM-DD
  to?: string;
  regionId?: string;
  dealerId?: string;
  source?: string;
  model?: string;
  salespersonId?: string;
};

export type CrmAnalytics = {
  totals: {
    leads: number; converted: number; lost: number; conversionPct: number; hot: number;
    unassigned: number; pendingAcceptance: number; overdueFollowUps: number; testDrives: number; bookings: number;
  };
  funnel: { name: string; value: number }[];
  bySource: { source: string; leads: number; converted: number; conversionPct: number }[];
  byTemperature: { name: string; value: number }[];
  byDealer: { name: string; value: number }[];
  options: { dealers: { id: string; name: string }[]; regions: { id: string; name: string }[]; sources: string[]; models: string[] };
};

// CRM analytics with the PRD §20.1 filters, always inside the viewer's scope.
export async function crmAnalytics(s: CrmScope, f: CrmAnalyticsFilters = {}): Promise<CrmAnalytics> {
  const and: Prisma.LeadWhereInput[] = [leadWhere(s) as Prisma.LeadWhereInput];
  if (f.from) and.push({ createdAt: { gte: new Date(`${f.from}T00:00:00+05:30`) } });
  if (f.to) and.push({ createdAt: { lt: new Date(new Date(`${f.to}T00:00:00+05:30`).getTime() + 86400_000) } });
  if (f.dealerId) and.push({ dealerId: f.dealerId });
  if (f.regionId) and.push({ dealer: { regionId: f.regionId } });
  if (f.source) and.push({ source: f.source });
  if (f.model) and.push({ interestedModel: { contains: f.model, mode: "insensitive" } });
  if (f.salespersonId) and.push({ salespersonId: f.salespersonId });
  const where: Prisma.LeadWhereInput = { AND: and };

  const [byStatus, byTemp, leads, byDealer, pending, overdue, testDrives, bookings, dealerOpts, regionOpts, modelOpts] = await Promise.all([
    prisma.lead.groupBy({ by: ["status"], where, _count: true }),
    prisma.lead.groupBy({ by: ["temperature"], where, _count: true }),
    prisma.lead.groupBy({ by: ["source", "status"], where, _count: true }),
    prisma.lead.groupBy({ by: ["dealerId"], where, _count: true }),
    prisma.lead.count({ where: { AND: [...and, { acceptanceStatus: "PENDING" }] } }),
    prisma.followUp.count({ where: { status: "PENDING", scheduledAt: { lt: new Date() }, lead: where } }),
    prisma.testDrive.count({ where: { lead: where } }),
    prisma.booking.count({ where: { lead: where, status: { not: "CANCELLED" } } }),
    prisma.dealer.findMany({ where: { disabled: false, ...(s.dealerIds === null ? {} : { id: { in: s.dealerIds } }) }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    s.level === "central" ? prisma.region.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
    prisma.lead.findMany({ where: leadWhere(s) as Prisma.LeadWhereInput, distinct: ["interestedModel"], select: { interestedModel: true }, take: 100 }),
  ]);

  const statusCount = (st: string) => byStatus.find((g) => g.status === st)?._count ?? 0;
  const tempCount = (t: string) => byTemp.find((g) => g.temperature === t)?._count ?? 0;
  const total = byStatus.reduce((acc, g) => acc + g._count, 0);
  const converted = statusCount("CONVERTED");

  const src = new Map<string, { leads: number; converted: number }>();
  for (const g of leads) {
    const cur = src.get(g.source) ?? { leads: 0, converted: 0 };
    cur.leads += g._count;
    if (g.status === "CONVERTED") cur.converted += g._count;
    src.set(g.source, cur);
  }
  const dealerName = new Map(dealerOpts.map((d) => [d.id, d.name]));

  return {
    totals: {
      leads: total,
      converted,
      lost: statusCount("LOST"),
      conversionPct: total > 0 ? round1((converted / total) * 100) : 0,
      hot: tempCount("HOT"),
      // The unassigned queue = leads with no dealer (central view only).
      unassigned: byDealer.filter((g) => g.dealerId === null).reduce((acc, g) => acc + g._count, 0),
      pendingAcceptance: pending,
      overdueFollowUps: overdue,
      testDrives,
      bookings,
    },
    funnel: LEAD_STATUSES.map((st) => ({ name: STATUS_LABELS[st], value: statusCount(st) })).filter((x) => x.value > 0),
    bySource: [...src.entries()]
      .map(([source, v]) => ({ source, leads: v.leads, converted: v.converted, conversionPct: v.leads > 0 ? round1((v.converted / v.leads) * 100) : 0 }))
      .sort((a, b) => b.leads - a.leads),
    byTemperature: [
      { name: "Hot", value: tempCount("HOT") },
      { name: "Warm", value: tempCount("WARM") },
      { name: "Cold", value: tempCount("COLD") },
    ],
    byDealer: byDealer
      .filter((g) => g.dealerId)
      .map((g) => ({ name: dealerName.get(g.dealerId!) ?? "Other", value: g._count }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 12),
    options: {
      dealers: dealerOpts,
      regions: regionOpts,
      sources: [...src.keys()].sort(),
      models: modelOpts.map((m) => m.interestedModel).filter(Boolean).sort() as string[],
    },
  };
}

// Derived lead score (no table) — buying-intent 0–100 from temperature +
// pipeline stage. Advisory; configurable rules are a later enhancement.
export function scoreLead(status: string, temperature: string | null): { score: number; scoreBand: string } {
  let s = temperature === "HOT" ? 60 : temperature === "WARM" ? 35 : temperature === "COLD" ? 15 : 25;
  const stageBonus: Record<string, number> = {
    CONTACTED: 5, INTERESTED: 10, TEST_DRIVE_SCHEDULED: 15, TEST_DRIVE_COMPLETED: 20,
    QUOTATION_SHARED: 25, NEGOTIATION: 30, BOOKING_INITIATED: 38, CONVERTED: 40,
  };
  s += stageBonus[status] ?? 0;
  if (status === "LOST") s = 0;
  s = Math.min(100, s);
  const scoreBand = s >= 70 ? "Hot" : s >= 40 ? "Warm" : "Cold";
  return { score: s, scoreBand };
}
