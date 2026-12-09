"use client";

import { CheckCircle2, Factory, PlayCircle, PackageCheck } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtQty } from "@/lib/format";
import type { WorkOrderStats } from "@/lib/services/work-order";

// Production throughput at a glance across all work orders.
export function WorkOrderAnalytics({ stats }: { stats: WorkOrderStats }) {
  const href = "/manufacturing/work-order";
  const items: StatItem[] = [
    {
      label: "Work orders",
      value: stats.total,
      icon: Factory,
      color: "blue",
      href,
      sub: `${stats.notStarted} not started`,
    },
    {
      label: "In process",
      value: stats.inProcess,
      icon: PlayCircle,
      tone: stats.inProcess > 0 ? "warning" : "default",
      href,
      sub: "on the shop floor now",
    },
    {
      label: "Completed",
      value: stats.completed,
      icon: CheckCircle2,
      tone: "positive",
      href,
      sub: "finished production",
    },
    {
      label: "Units produced",
      value: fmtQty(stats.producedQty),
      icon: PackageCheck,
      sub:
        stats.rejectedQty > 0
          ? `${fmtQty(stats.rejectedQty)} rejected in QC`
          : "no QC rejections",
    },
  ];
  return (
    <div className="mb-4 grid gap-3 lg:grid-cols-3">
      <StatCards items={items} className="lg:col-span-2 lg:grid-cols-2" />
      <CategoryBarChart
        title="Work orders by status"
        data={[
          { name: "Completed", value: stats.completed },
          { name: "In process", value: stats.inProcess },
          { name: "Not started", value: stats.notStarted },
        ]}
        colors={["#10b981", "#f59e0b", "#94a3b8"]}
        emptyMessage="No work orders yet."
        hrefFor={() => href}
      />
    </div>
  );
}
