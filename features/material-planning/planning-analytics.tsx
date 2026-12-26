"use client";

import { AlertTriangle, CheckCircle2, ClipboardList, Wallet } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney } from "@/lib/format";

// Headline KPIs rolled up from the saved material-plan runs, so planners see the
// overall shortage picture at a glance. Numbers are computed server-side.
export function MaterialPlanningAnalytics({
  totalPlans,
  bomsPlanned,
  canBuild,
  coveredByIncoming,
  mustProcure,
  valueToProcure,
}: {
  totalPlans: number;
  bomsPlanned: number;
  canBuild: number;
  coveredByIncoming: number;
  mustProcure: number;
  valueToProcure: number;
}) {
  const runsHref = "/manufacturing/material-planning/runs";
  const items: StatItem[] = [
    {
      label: "Saved plans",
      value: totalPlans,
      icon: ClipboardList,
      color: "blue",
      href: runsHref,
      sub: `${bomsPlanned} product${bomsPlanned === 1 ? "" : "s"} planned`,
    },
    {
      label: "Can build now",
      value: canBuild,
      icon: CheckCircle2,
      tone: "positive",
      href: runsHref,
      sub: "enough stock on hand",
    },
    {
      label: "Needs procurement",
      value: mustProcure,
      icon: AlertTriangle,
      tone: mustProcure > 0 ? "negative" : "default",
      href: runsHref,
      sub:
        coveredByIncoming > 0
          ? `${coveredByIncoming} more covered by incoming`
          : "net shortage — must buy",
    },
    {
      label: "Value to procure",
      value: fmtMoney(valueToProcure),
      icon: Wallet,
      tone: valueToProcure > 0 ? "warning" : "default",
      href: "/buying/purchase-requisition",
      sub: "shortfall across plans",
    },
  ];
  return <StatCards items={items} className="mb-4 lg:grid-cols-4" />;
}
