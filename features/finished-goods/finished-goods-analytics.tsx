"use client";

import Link from "next/link";
import { Boxes, Layers, Wallet, PackageX, Factory, ArrowRight, Truck } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtMoney, fmtQty } from "@/lib/format";
import type { FinishedGoodsAnalytics as FGAnalytics } from "@/lib/services/finished-goods";

// The "result" side of manufacturing: what's built, what it's worth, and where
// every finished unit sits on its journey to the customer. Production throughput
// (build rate, yield) lives on the Work Orders page — linked from here.
export function FinishedGoodsAnalytics({
  data,
  producedRecent,
}: {
  data: FGAnalytics;
  producedRecent: number;
}) {
  const items: StatItem[] = [
    {
      label: "Units on hand",
      value: fmtQty(data.unitsOnHand),
      icon: Layers,
      color: "blue",
      sub: `${data.inStock} of ${data.total} models in stock`,
    },
    {
      label: "Stock value (at cost)",
      value: fmtMoney(data.stockValue),
      icon: Wallet,
      color: "green",
      sub: "on-hand finished goods",
    },
    {
      label: "In the pipeline",
      value: fmtQty(data.pipeline),
      icon: Truck,
      color: "violet",
      sub: "units allocated → at dealer, not yet delivered",
    },
    {
      label: "Build to order",
      value: data.outOfStock,
      icon: PackageX,
      tone: data.outOfStock > 0 ? "warning" : "positive",
      sub: data.outOfStock > 0 ? "models with no stock" : "every model stocked",
    },
  ];

  return (
    <div className="mb-4 space-y-3">
      <StatCards items={items} className="lg:grid-cols-4" />
      <div className="grid gap-3 lg:grid-cols-3">
        {/* Where every finished unit is on the way to the customer. */}
        <CategoryBarChart
          title="Finished units · lifecycle"
          data={data.lifecycle}
          emptyMessage="No finished units tracked yet."
          colors={["#2563eb", "#8b5cf6", "#06b6d4", "#f59e0b", "#14b8a6", "#10b981", "#64748b"]}
        />
        {/* Which models we're holding the most of. */}
        <CategoryBarChart
          title="Most-stocked models"
          data={data.topByStock}
          valueFormatter={(v) => `${fmtQty(v)} units`}
          emptyMessage="Nothing in stock yet."
        />
        {/* Interlink: what production fed into stock lately → Work Orders. */}
        <Link href="/manufacturing/work-order" className="group">
          <div className="flex h-full flex-col justify-between gap-2 rounded-xl border bg-card p-4 shadow-[0_1px_2px_rgb(16_24_40/0.04)] transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span className="flex size-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/20">
                <Factory className="size-[18px]" />
              </span>
              Produced · last 14 days
            </div>
            <div>
              <p className="text-[26px] font-bold leading-tight tabular-nums">
                {fmtQty(producedRecent)}
                <span className="ml-1 text-sm font-medium text-muted-foreground">units built</span>
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Boxes className="size-3.5" /> {fmtQty(data.delivered)} delivered to date
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
              See production output
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </Link>
      </div>
    </div>
  );
}
