"use client";

import { Factory, Hourglass, PackageCheck, Layers } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtQty } from "@/lib/format";

// Production inbox KPIs: dealer/distributor demand handed to Production.
export function BuildRequestAnalytics({
  total,
  unitsToBuild,
  sentToProduction,
  awaiting,
}: {
  total: number;
  unitsToBuild: number;
  sentToProduction: number;
  awaiting: number;
}) {
  const items: StatItem[] = [
    {
      label: "Build requests",
      value: total,
      icon: Layers,
      color: "blue",
      sub: "from the dealer network",
    },
    {
      label: "Units to build",
      value: fmtQty(unitsToBuild),
      icon: Factory,
      tone: unitsToBuild > 0 ? "warning" : "default",
      sub: "total shortfall to manufacture",
    },
    {
      label: "Awaiting production",
      value: awaiting,
      icon: Hourglass,
      tone: awaiting > 0 ? "negative" : "default",
      sub: "not yet sent to the floor",
    },
    {
      label: "Sent to production",
      value: sentToProduction,
      icon: PackageCheck,
      tone: "positive",
      href: "/manufacturing/production-plans",
      sub: "turned into plans / work orders",
    },
  ];
  return (
    <div className="mb-4 grid gap-3 lg:grid-cols-3">
      <StatCards items={items} className="lg:col-span-2 lg:grid-cols-2" />
      <CategoryBarChart
        title="Request status"
        data={[
          { name: "Sent to production", value: sentToProduction },
          { name: "Awaiting", value: awaiting },
        ]}
        colors={["#10b981", "#f59e0b"]}
        emptyMessage="No build requests yet."
      />
    </div>
  );
}
