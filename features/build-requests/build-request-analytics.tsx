"use client";

import { Factory, Hourglass, PackageCheck, Layers } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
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
  return <StatCards items={items} className="mb-4 lg:grid-cols-4" />;
}
