"use client";

import { useState } from "react";
import { Factory, Boxes, Wallet, Ban, Activity, CheckCircle2, Package, Layers, PackagePlus } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { TrendChart } from "@/components/analytics/trend-chart";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtMoneyShort, fmtQty } from "@/lib/format";
import type {
  ProductionStoreAnalytics as Data,
  Granularity,
} from "@/lib/services/production-stores";

const GRAINS: { key: Granularity; label: string }[] = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
];

export function ProductionStoreAnalytics({ data }: { data: Data }) {
  const [grain, setGrain] = useState<Granularity>("weekly");
  const k = data.kpis;

  const production: StatItem[] = [
    {
      label: "Units produced",
      value: fmtQty(k.producedUnits),
      icon: Factory,
      color: "blue",
      sub: `across ${k.totalWorkOrders} work order${k.totalWorkOrders === 1 ? "" : "s"}`,
    },
    {
      label: "Reject rate",
      value: k.rejectRate == null ? "—" : `${k.rejectRate}%`,
      icon: Ban,
      color: k.rejectRate && k.rejectRate > 5 ? "rose" : "green",
      tone: k.rejectRate && k.rejectRate > 5 ? "warning" : "default",
      sub: "of produced + rejected",
    },
    {
      label: "Active work orders",
      value: k.activeWorkOrders,
      icon: Activity,
      color: "violet",
      sub: "not started or in progress",
    },
    {
      label: "Completed",
      value: k.completedWorkOrders,
      icon: CheckCircle2,
      color: "green",
      sub: "work orders done here",
    },
  ];

  const inventory: StatItem[] = [
    {
      label: "Items on hand",
      value: k.itemsOnHand,
      icon: Package,
      color: "teal",
      sub: "distinct materials in store",
    },
    {
      label: "Units on hand",
      value: fmtQty(k.unitsOnHand),
      icon: Layers,
      color: "blue",
      sub: "total quantity held",
    },
    {
      label: "On-hand value",
      value: fmtMoney(k.wipValue),
      icon: Wallet,
      color: "amber",
      sub: "WIP value in this store",
    },
    {
      label: "Materials received",
      value: fmtMoney(k.receivedValue),
      icon: PackagePlus,
      color: "violet",
      sub: "value transferred in",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <Boxes className="size-4" /> Team performance
        </h2>
        {/* Daily / Weekly / Monthly toggle for the trends. */}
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

      <StatCards items={production} className="lg:grid-cols-4" />

      <div>
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <Package className="size-3.5" /> Inventory in this store
        </p>
        <StatCards items={inventory} className="lg:grid-cols-4" />
      </div>

      {/* Over-time trends — switch granularity with the toggle above. */}
      <div className="grid gap-4 lg:grid-cols-2">
        <TrendChart
          title={`Units produced · ${grain}`}
          data={data.output[grain]}
          valueFormatter={(v) => fmtQty(v)}
        />
        <TrendChart
          title={`Materials received · ${grain}`}
          data={data.received[grain]}
          valueFormatter={(v) => fmtMoneyShort(v)}
        />
      </div>

      {/* Mix + what's on hand. */}
      <div className="grid gap-4 lg:grid-cols-2">
        <CategoryBarChart
          title="Work orders by status"
          data={data.woStatus}
          valueFormatter={(v) => String(v)}
          emptyMessage="No work orders built here yet."
        />
        <CategoryBarChart
          title="On-hand value by material"
          data={data.topMaterials}
          valueFormatter={(v) => fmtMoney(v)}
          emptyMessage="Nothing in this store yet."
        />
      </div>
    </div>
  );
}
