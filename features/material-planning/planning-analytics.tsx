"use client";

import { AlertTriangle, CheckCircle2, ClipboardList, Wallet } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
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
  return (
    <div className="mb-4 grid gap-3 lg:grid-cols-3">
      <StatCards items={items} className="lg:col-span-2 lg:grid-cols-2" />
      <CategoryBarChart
        title="Buildability"
        data={[
          { name: "Can build now", value: canBuild },
          { name: "Covered by incoming", value: coveredByIncoming },
          { name: "Must procure", value: mustProcure },
        ]}
        colors={["#10b981", "#2563eb", "#ef4444"]}
        emptyMessage="No saved plans yet."
        hrefFor={() => runsHref}
      />
    </div>
  );
}
