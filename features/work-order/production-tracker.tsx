"use client";

import { useState } from "react";
import { Factory, Repeat, Boxes, Gauge, TrendingUp, TrendingDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { TrendChart } from "@/components/analytics/trend-chart";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { fmtQty } from "@/lib/format";
import { useProductionOutput } from "./queries";

type Granularity = "day" | "week";

export function ProductionTracker() {
  const [g, setG] = useState<Granularity>("day");
  const { data, isLoading } = useProductionOutput(g);
  const unit = g === "day" ? "day" : "week";

  const d = data;
  const delta = d?.deltaPct ?? null;
  const deltaSub =
    delta == null
      ? `avg ${d ? fmtQty(d.avgPerPeriod) : 0}/${unit}`
      : `${delta >= 0 ? "+" : ""}${delta}% vs last ${unit}`;

  const kpis: StatItem[] = [
    {
      label: `Units made · last ${g === "day" ? "14 days" : "8 weeks"}`,
      value: fmtQty(d?.totalUnits ?? 0),
      icon: delta != null && delta < 0 ? TrendingDown : TrendingUp,
      color: "blue",
      tone: delta == null ? "default" : delta >= 0 ? "positive" : "warning",
      sub: deltaSub,
    },
    {
      label: "Production runs",
      value: d?.totalRuns ?? 0,
      icon: Repeat,
      color: "violet",
      sub: d?.bestPeriod ? `best ${unit}: ${fmtQty(d.bestPeriod.units)} on ${d.bestPeriod.name}` : "receipts posted",
    },
    {
      label: "Products made",
      value: d?.productsMade ?? 0,
      icon: Boxes,
      color: "amber",
      sub: "distinct finished goods",
    },
    {
      label: "First-pass yield",
      value: d?.yieldPct != null ? `${d.yieldPct}%` : "—",
      icon: Gauge,
      color: "green",
      tone: d?.yieldPct == null ? "default" : d.yieldPct >= 95 ? "positive" : d.yieldPct >= 85 ? "warning" : "negative",
      sub: `${fmtQty(d?.rejectedAllTime ?? 0)} rejected all-time`,
    },
  ];

  return (
    <div className="mb-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Factory className="size-4 text-muted-foreground" />
            Production output
          </h2>
          <p className="text-xs text-muted-foreground">
            Units your work orders completed — the build rate, {g === "day" ? "day by day" : "week by week"}
          </p>
        </div>
        <div className="inline-flex rounded-lg border p-0.5">
          {(["day", "week"] as Granularity[]).map((opt) => (
            <Button
              key={opt}
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setG(opt)}
              className={cn(
                "h-7 px-3 text-xs capitalize",
                g === opt && "bg-muted font-semibold",
              )}
            >
              {opt === "day" ? "Daily" : "Weekly"}
            </Button>
          ))}
        </div>
      </div>

      {isLoading && !d ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <StatCards items={kpis} className="lg:grid-cols-4" />
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <TrendChart
                title={`Units produced / ${unit}`}
                data={(d?.series ?? []).map((p) => ({ name: p.name, value: p.units }))}
                valueFormatter={(v) => fmtQty(v)}
                height={240}
              />
            </div>
            <CategoryBarChart
              title="Top products made"
              data={(d?.topProducts ?? []).map((p) => ({ name: p.name, value: p.units }))}
              valueFormatter={(v) => `${fmtQty(v)} units`}
              emptyMessage="Nothing produced in this window yet."
            />
          </div>
        </>
      )}
    </div>
  );
}
