"use client";

import { ClipboardList, FileEdit, Rocket, Factory } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import type { ProductionPlanStats } from "@/lib/services/production-plans";

// Pipeline KPIs across all production plans.
export function PlanAnalytics({ stats }: { stats: ProductionPlanStats }) {
  const href = "/manufacturing/production-plans";
  const items: StatItem[] = [
    {
      label: "Production plans",
      value: stats.total,
      icon: ClipboardList,
      color: "blue",
      href,
      sub: "scheduled builds",
    },
    {
      label: "Draft",
      value: stats.draft,
      icon: FileEdit,
      tone: stats.draft > 0 ? "warning" : "default",
      href,
      sub: "not released yet",
    },
    {
      label: "Released",
      value: stats.released,
      icon: Rocket,
      tone: "positive",
      href,
      sub: "confirmed for production",
    },
    {
      label: "Work orders raised",
      value: stats.convertedToWo,
      icon: Factory,
      href: "/manufacturing/work-order",
      sub: "plans sent to the floor",
    },
  ];
  return <StatCards items={items} className="mb-4" count={4} />;
}
