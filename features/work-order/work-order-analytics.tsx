"use client";

import { CheckCircle2, Factory, PlayCircle, PackageCheck } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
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
  return <StatCards items={items} className="mb-4" count={4} />;
}
