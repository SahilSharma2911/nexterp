"use client";

import { Share2, Boxes, Wallet, Users } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney, fmtQty } from "@/lib/format";
import { useAllocationAnalytics } from "./queries";

export function AllocationsAnalytics() {
  const { data } = useAllocationAnalytics();
  const a = data ?? { total: 0, units: 0, totalValue: 0, teams: 0 };
  const items: StatItem[] = [
    {
      label: "Allocations",
      value: a.total,
      icon: Share2,
      color: "blue",
      sub: "materials handed to teams",
    },
    {
      label: "Units moved",
      value: fmtQty(a.units),
      icon: Boxes,
      color: "violet",
      sub: "total quantity across all lines",
    },
    {
      label: "Value moved",
      value: fmtMoney(a.totalValue),
      icon: Wallet,
      color: "green",
      sub: "stock value transferred in",
    },
    {
      label: "Teams served",
      value: a.teams,
      icon: Users,
      color: "amber",
      sub: "production stores supplied",
    },
  ];
  return <StatCards items={items} className="mb-4 lg:grid-cols-4" />;
}
