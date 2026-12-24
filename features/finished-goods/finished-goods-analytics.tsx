"use client";

import { useState } from "react";
import Link from "next/link";
import { Layers, Wallet, PackageX, Truck, Factory, ArrowRight } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { TrendChart } from "@/components/analytics/trend-chart";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty } from "@/lib/format";
import type { FinishedGoodsAnalytics as FGAnalytics } from "@/lib/services/finished-goods";
import type { Granularity } from "@/lib/services/production-stores";

const GRAINS: { key: Granularity; label: string }[] = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
];

// Compact "result of manufacturing" cockpit: what's built, its value, the build
// rate over time, and which team built it — all in two tight rows.
export function FinishedGoodsAnalytics({ data }: { data: FGAnalytics }) {
  const [grain, setGrain] = useState<Granularity>("weekly");

  const stats: StatItem[] = [
    {
      label: "Units produced",
      value: fmtQty(data.unitsOnHand),
      icon: Layers,
      color: "blue",
      sub: `${data.inStock} of ${data.total} models built`,
    },
    {
      label: "Produced value",
      value: fmtMoney(data.stockValue),
      icon: Wallet,
      color: "green",
      sub: "at cost, via work orders",
    },
    {
      label: "In the pipeline",
      value: fmtQty(data.pipeline),
      icon: Truck,
      color: "violet",
      sub: `${fmtQty(data.delivered)} delivered to date`,
    },
    {
      label: "Not yet built",
      value: data.outOfStock,
      icon: PackageX,
      tone: data.outOfStock > 0 ? "warning" : "positive",
      sub: data.outOfStock > 0 ? "models never produced" : "every model built",
    },
  ];

  return (
    <div className="mb-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
          <Factory className="size-4" /> Production results
        </span>
        <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs">
          {GRAINS.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setGrain(g.key)}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium transition-colors",
                grain === g.key
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      <StatCards items={stats} className="lg:grid-cols-4" />

      <div className="grid gap-3 lg:grid-cols-2">
        {/* Build rate over time (switches with the toggle above). */}
        <TrendChart
          title={`Units built · ${grain}`}
          data={data.buildSeries[grain]}
          height={190}
          valueFormatter={(v) => fmtQty(v)}
        />
        {/* Who built them — produced per department (team). */}
        <CategoryBarChart
          title="Built by department"
          data={data.byDepartment}
          valueFormatter={(v) => `${fmtQty(v)} built`}
          emptyMessage="No work-order output yet."
          height={190}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <CategoryBarChart
          title="Finished units · lifecycle"
          data={data.lifecycle}
          height={170}
          emptyMessage="No finished units tracked yet."
          colors={["#2563eb", "#8b5cf6", "#06b6d4", "#f59e0b", "#14b8a6", "#10b981", "#64748b"]}
        />
        <CategoryBarChart
          title="Most-produced models"
          data={data.topByStock}
          height={170}
          valueFormatter={(v) => `${fmtQty(v)} built`}
          emptyMessage="Nothing built yet."
        />
        {/* Interlink to the production detail. */}
        <Link href="/manufacturing/work-order" className="group">
          <div className="flex h-full flex-col justify-between gap-2 rounded-xl border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span className="flex size-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/20">
                <Factory className="size-[18px]" />
              </span>
              Production output
            </div>
            <p className="text-sm text-muted-foreground">
              See build rate, yield and every work order feeding finished goods.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
              Open Work Orders
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </Link>
      </div>
    </div>
  );
}
