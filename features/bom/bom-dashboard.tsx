"use client";

import {
  Layers,
  CheckCircle2,
  FileClock,
  IndianRupee,
  Factory,
  TrendingUp,
  PackageX,
  Activity,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney } from "@/lib/format";
import type { BomDashboard as BomDashboardData } from "@/lib/services/bom";

// Owner BOM dashboard — the 8 metrics from the manager's spec, each wired to
// real data. Built on the shared StatCards tile to match the other dashboards.
export function BomDashboard({ data }: { data: BomDashboardData }) {
  const items: StatItem[] = [
    {
      label: "Total BOMs",
      value: data.totalBoms,
      sub: "Product recipes on file",
      icon: Layers,
      color: "blue",
    },
    {
      label: "Approved BOMs",
      value: data.approvedBoms,
      sub: "Production-ready",
      icon: CheckCircle2,
      tone: "positive",
    },
    {
      label: "Draft / Pending",
      value: data.draftPendingBoms,
      sub: "Awaiting approval",
      icon: FileClock,
      tone: data.draftPendingBoms > 0 ? "warning" : "default",
    },
    {
      label: "Average BOM Cost",
      value: fmtMoney(data.avgBomCost),
      sub: "Material cost per product",
      icon: IndianRupee,
      color: "violet",
    },
    {
      label: "Planned Material Cost",
      value: fmtMoney(data.plannedMaterialCost),
      sub: "Est. cost of planned production",
      icon: Factory,
      color: "teal",
    },
    {
      label: "BOM Cost Variance",
      value:
        (data.costVariance >= 0 ? "+" : "") +
        fmtMoney(data.costVariance) +
        (data.costVariancePct != null ? ` (${data.costVariancePct}%)` : ""),
      sub: "Component rates vs costed rates",
      icon: TrendingUp,
      tone: data.costVariance > 0 ? "negative" : "positive",
    },
    {
      label: "Material Shortage",
      value: data.shortageComponents,
      sub:
        data.shortageComponents > 0
          ? data.shortageNames.join(", ") +
            (data.shortageComponents > data.shortageNames.length ? " …" : "")
          : "All components in stock",
      icon: PackageX,
      tone: data.shortageComponents > 0 ? "negative" : "positive",
    },
    {
      label: "BOM Utilization",
      value:
        data.bomUtilizationPct == null ? "—" : `${data.bomUtilizationPct}%`,
      sub: `${data.bomsUsed} of ${data.approvedBoms} approved in production`,
      icon: Activity,
      tone:
        data.bomUtilizationPct != null && data.bomUtilizationPct < 50
          ? "warning"
          : "default",
    },
  ];

  return (
    <section className="mb-6 space-y-3">
      <h2 className="text-sm font-semibold text-muted-foreground">BOM Overview</h2>
      <StatCards items={items} />
    </section>
  );
}
