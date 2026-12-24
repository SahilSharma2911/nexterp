"use client";

import { CheckCircle2, Factory, PlayCircle, CircleDashed } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import type { WorkOrderStats } from "@/lib/services/work-order";

// Work-order pipeline at a glance — a single compact row. Output over time
// (units built, yield) lives in the Production Output tracker below.
export function WorkOrderAnalytics({ stats }: { stats: WorkOrderStats }) {
  const items: StatItem[] = [
    {
      label: "Work orders",
      value: stats.total,
      icon: Factory,
      color: "blue",
      sub: "total raised",
    },
    {
      label: "Not started",
      value: stats.notStarted,
      icon: CircleDashed,
      color: "teal",
      sub: "queued to build",
    },
    {
      label: "In process",
      value: stats.inProcess,
      icon: PlayCircle,
      tone: stats.inProcess > 0 ? "warning" : "default",
      sub: "on the shop floor now",
    },
    {
      label: "Completed",
      value: stats.completed,
      icon: CheckCircle2,
      tone: "positive",
      sub: "finished production",
    },
  ];
  return <StatCards items={items} className="mb-4 lg:grid-cols-4" />;
}
