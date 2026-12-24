"use client";

import { Share2, Boxes, Wallet, Users, TrendingUp, TrendingDown } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { TrendChart } from "@/components/analytics/trend-chart";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtMoney, fmtMoneyShort, fmtQty } from "@/lib/format";
import { useAllocationAnalytics } from "./queries";

const EMPTY = {
  total: 0,
  units: 0,
  totalValue: 0,
  teams: 0,
  thisMonthValue: 0,
  thisMonthCount: 0,
  momDeltaPct: null as number | null,
  avgValue: 0,
  series: [] as { name: string; value: number }[],
  topTeams: [] as { name: string; value: number; units: number }[],
  topItems: [] as { name: string; qty: number; value: number }[],
};

export function AllocationsAnalytics() {
  const { data } = useAllocationAnalytics();
  const a = data ?? EMPTY;

  const mom = a.momDeltaPct;
  const momSub =
    mom == null
      ? "this month so far"
      : `${mom >= 0 ? "+" : ""}${mom}% vs last month`;

  const items: StatItem[] = [
    {
      label: "Allocated this month",
      value: fmtMoney(a.thisMonthValue),
      icon: mom != null && mom < 0 ? TrendingDown : TrendingUp,
      color: "blue",
      tone: mom == null ? "default" : mom >= 0 ? "positive" : "warning",
      sub: momSub,
    },
    {
      label: "Total value moved",
      value: fmtMoney(a.totalValue),
      icon: Wallet,
      color: "green",
      sub: `avg ${fmtMoney(a.avgValue)} per allocation`,
    },
    {
      label: "Units moved",
      value: fmtQty(a.units),
      icon: Boxes,
      color: "violet",
      sub: `across ${a.total} allocation${a.total === 1 ? "" : "s"}`,
    },
    {
      label: "Teams served",
      value: a.teams,
      icon: Users,
      color: "amber",
      sub: "production stores supplied",
    },
  ];

  return (
    <div className="mb-6 space-y-4">
      <StatCards items={items} className="lg:grid-cols-4" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <TrendChart
            title="Value allocated / month"
            data={a.series}
            valueFormatter={(v) => fmtMoneyShort(v)}
          />
        </div>
        <CategoryBarChart
          title="Top teams (by value)"
          data={a.topTeams.map((t) => ({ name: t.name, value: t.value }))}
          valueFormatter={(v) => fmtMoney(v)}
          emptyMessage="No allocations yet."
        />
        <CategoryBarChart
          title="Most-allocated materials"
          data={a.topItems.map((t) => ({ name: t.name, value: t.value }))}
          valueFormatter={(v) => fmtMoney(v)}
          emptyMessage="No allocations yet."
        />
      </div>
    </div>
  );
}
