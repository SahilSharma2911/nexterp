"use client";

import Link from "next/link";
import { Boxes, CheckCircle2, Layers, Wallet, Factory, ArrowRight } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtMoney, fmtQty } from "@/lib/format";

// The "result" side of manufacturing: what's been built and what's on the
// shelf. Production throughput lives on the Work Orders page; this is the
// inventory counterpart — depth, value and coverage — with a link back to
// production so the two interlinked views stay connected.
export function FinishedGoodsAnalytics({
  total,
  inStock,
  outOfStock,
  unitsOnHand,
  retailValue,
  producedRecent,
}: {
  total: number;
  inStock: number;
  outOfStock: number;
  unitsOnHand: number;
  retailValue: number;
  producedRecent: number;
}) {
  const items: StatItem[] = [
    {
      label: "Finished products",
      value: total,
      icon: Boxes,
      color: "blue",
      sub: outOfStock > 0 ? `${outOfStock} build-to-order` : "all stocked",
    },
    {
      label: "In stock",
      value: inStock,
      icon: CheckCircle2,
      tone: "positive",
      sub: "available to sell now",
    },
    {
      label: "Units on hand",
      value: fmtQty(unitsOnHand),
      icon: Layers,
      color: "violet",
      sub: "produced units in stock",
    },
    {
      label: "Stock value",
      value: fmtMoney(retailValue),
      icon: Wallet,
      color: "green",
      sub: "on-hand × selling rate",
    },
  ];

  return (
    <div className="mb-4 space-y-3">
      <StatCards items={items} className="lg:grid-cols-4" />
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CategoryBarChart
            title="Stock coverage"
            data={[
              { name: "In stock", value: inStock },
              { name: "Build to order", value: outOfStock },
            ]}
            colors={["#10b981", "#e2e8f0"]}
            emptyMessage="No finished products yet."
          />
        </div>
        {/* Interlink: what production fed into stock lately → the Work Orders view. */}
        <Link href="/manufacturing/work-order" className="group">
          <div className="flex h-full flex-col justify-between gap-2 rounded-xl border bg-card p-4 shadow-[0_1px_2px_rgb(16_24_40/0.04)] transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span className="flex size-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/20">
                <Factory className="size-[18px]" />
              </span>
              Produced · last 14 days
            </div>
            <p className="text-[26px] font-bold leading-tight tabular-nums">
              {fmtQty(producedRecent)}
              <span className="ml-1 text-sm font-medium text-muted-foreground">units</span>
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
              View production output
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </Link>
      </div>
    </div>
  );
}
