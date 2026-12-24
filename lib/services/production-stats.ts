import { prisma } from "@/lib/prisma";

// Production output tracking — "how many finished goods did we actually make,
// day by day / week by week". The source of truth is the MANUFACTURE stock
// entry posted when a Work Order receives finished goods: submittedAt is the
// real completion time and its finished-item line is the units made.

export type Granularity = "day" | "week";

export type ProductionPoint = { name: string; units: number; runs: number };

export type ProductionOutput = {
  granularity: Granularity;
  series: ProductionPoint[];
  totalUnits: number;
  totalRuns: number;
  productsMade: number;
  avgPerPeriod: number;
  deltaPct: number | null;
  bestPeriod: { name: string; units: number } | null;
  // Overall quality (all-time, not windowed) so the shop-floor yield is visible.
  producedAllTime: number;
  rejectedAllTime: number;
  yieldPct: number | null;
  topProducts: { name: string; units: number }[];
};

const MON = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate());
const startOfWeek = (d: Date) => {
  const s = startOfDay(d);
  const dow = (s.getDay() + 6) % 7; // Monday = 0
  s.setDate(s.getDate() - dow);
  return s;
};
const label = (d: Date) => `${d.getDate()} ${MON[d.getMonth()]}`;

export async function productionOutput(
  granularity: Granularity = "day",
): Promise<ProductionOutput> {
  const periods = granularity === "day" ? 14 : 8;
  const now = new Date();

  // Build empty buckets ending with the current period.
  const buckets: { key: string; name: string; units: number; runs: number }[] = [];
  for (let i = periods - 1; i >= 0; i--) {
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * (granularity === "week" ? 7 : 1));
    const start = granularity === "week" ? startOfWeek(base) : startOfDay(base);
    buckets.push({ key: start.toISOString(), name: label(start), units: 0, runs: 0 });
  }
  const indexOf = new Map(buckets.map((b, i) => [b.key, i]));
  const windowStart = new Date(buckets[0].key);

  const [entries, woAgg] = await Promise.all([
    prisma.stockEntry.findMany({
      where: {
        purpose: "MANUFACTURE",
        status: "SUBMITTED",
        submittedAt: { gte: windowStart },
      },
      select: {
        submittedAt: true,
        items: {
          where: { isFinishedItem: true },
          select: { qty: true, item: { select: { itemName: true } } },
        },
      },
    }),
    prisma.workOrder.aggregate({
      _sum: { producedQty: true, rejectedQty: true },
    }),
  ]);

  const products = new Map<string, number>();
  let totalUnits = 0;
  let totalRuns = 0;

  for (const e of entries) {
    if (!e.submittedAt) continue;
    const start =
      granularity === "week" ? startOfWeek(e.submittedAt) : startOfDay(e.submittedAt);
    const bi = indexOf.get(start.toISOString());
    const units = e.items.reduce((s, i) => s + i.qty, 0);
    if (bi != null) {
      buckets[bi].units += units;
      buckets[bi].runs += 1;
    }
    totalUnits += units;
    totalRuns += 1;
    for (const i of e.items) {
      products.set(
        i.item.itemName,
        (products.get(i.item.itemName) ?? 0) + i.qty,
      );
    }
  }

  const last = buckets.at(-1)?.units ?? 0;
  const prev = buckets.at(-2)?.units ?? 0;
  const deltaPct = prev > 0 ? Math.round(((last - prev) / prev) * 100) : null;
  const best = buckets.reduce<{ name: string; units: number } | null>(
    (acc, b) => (b.units > (acc?.units ?? 0) ? { name: b.name, units: b.units } : acc),
    null,
  );

  const producedAllTime = woAgg._sum.producedQty ?? 0;
  const rejectedAllTime = woAgg._sum.rejectedQty ?? 0;
  const denom = producedAllTime + rejectedAllTime;
  const yieldPct = denom > 0 ? Math.round((producedAllTime / denom) * 1000) / 10 : null;

  const topProducts = [...products.entries()]
    .map(([name, units]) => ({ name, units }))
    .sort((a, b) => b.units - a.units)
    .slice(0, 5);

  return {
    granularity,
    series: buckets.map((b) => ({ name: b.name, units: b.units, runs: b.runs })),
    totalUnits,
    totalRuns,
    productsMade: products.size,
    avgPerPeriod: periods ? Math.round((totalUnits / periods) * 10) / 10 : 0,
    deltaPct,
    bestPeriod: best && best.units > 0 ? best : null,
    producedAllTime,
    rejectedAllTime,
    yieldPct,
    topProducts,
  };
}
