"use client";

import { ArrowLeftRight, PackageCheck, Undo2, Wallet } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtMoney, fmtQty } from "@/lib/format";

function compactMoney(v: number) {
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  return fmtMoney(v);
}

export type AllocationStats = {
  total: number;
  allocated: number;
  returned: number;
  netQty: number;
  allocatedValue: number;
  byDealer: { name: string; value: number }[];
};

// Analytics for the allocation history — movements to dealers and returns back.
export function AllocationAnalytics({ stats }: { stats: AllocationStats }) {
  const items: StatItem[] = [
    {
      label: "Movements",
      value: stats.total,
      icon: ArrowLeftRight,
      color: "blue",
      sub: "allocations & returns on record",
    },
    {
      label: "Allocated",
      value: stats.allocated,
      icon: PackageCheck,
      color: "green",
      sub: "stock transfers out to dealers",
    },
    {
      label: "Returned",
      value: stats.returned,
      icon: Undo2,
      color: "amber",
      sub: "stock returned by dealers",
    },
    {
      label: "Net value with dealers",
      value: compactMoney(stats.allocatedValue),
      icon: Wallet,
      color: "violet",
      sub: `${fmtQty(stats.netQty)} net qty out (allocated − returned)`,
    },
  ];

  return (
    <div className="space-y-3">
      <StatCards items={items} />
      <CategoryBarChart
        title="Allocated value by dealer"
        data={stats.byDealer}
        emptyMessage="No allocations yet."
        insights
      />
    </div>
  );
}
