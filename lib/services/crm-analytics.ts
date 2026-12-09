import { prisma } from "@/lib/prisma";
import { LEAD_STATUSES, STATUS_LABELS } from "@/modules/crm/leads/schema";

const round1 = (n: number) => Math.round(n * 10) / 10;

export type CrmAnalytics = {
  totals: { leads: number; converted: number; conversionPct: number; hot: number; unassigned: number };
  funnel: { name: string; value: number }[];
  bySource: { source: string; leads: number; converted: number; conversionPct: number }[];
  byTemperature: { name: string; value: number }[];
};

// Central CRM analytics incl. source attribution (conversion by lead source).
export async function crmAnalytics(): Promise<CrmAnalytics> {
  const [byStatus, byTemp, leads] = await Promise.all([
    prisma.lead.groupBy({ by: ["status"], _count: true }),
    prisma.lead.groupBy({ by: ["temperature"], _count: true }),
    prisma.lead.findMany({ select: { source: true, status: true } }),
  ]);
  const total = leads.length;
  const converted = byStatus.find((g) => g.status === "CONVERTED")?._count ?? 0;

  // Source attribution.
  const src = new Map<string, { leads: number; converted: number }>();
  for (const l of leads) {
    const cur = src.get(l.source) ?? { leads: 0, converted: 0 };
    cur.leads += 1;
    if (l.status === "CONVERTED") cur.converted += 1;
    src.set(l.source, cur);
  }
  const bySource = [...src.entries()]
    .map(([source, v]) => ({
      source,
      leads: v.leads,
      converted: v.converted,
      conversionPct: v.leads > 0 ? round1((v.converted / v.leads) * 100) : 0,
    }))
    .sort((a, b) => b.leads - a.leads);

  const statusCount = (s: string) => byStatus.find((g) => g.status === s)?._count ?? 0;
  const tempCount = (t: string) => byTemp.find((g) => g.temperature === t)?._count ?? 0;

  return {
    totals: {
      leads: total,
      converted,
      conversionPct: total > 0 ? round1((converted / total) * 100) : 0,
      hot: tempCount("HOT"),
      unassigned: statusCount("NEW"),
    },
    funnel: LEAD_STATUSES.map((s) => ({ name: STATUS_LABELS[s], value: statusCount(s) })).filter((x) => x.value > 0),
    bySource,
    byTemperature: [
      { name: "Hot", value: tempCount("HOT") },
      { name: "Warm", value: tempCount("WARM") },
      { name: "Cold", value: tempCount("COLD") },
    ],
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
