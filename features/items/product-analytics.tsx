"use client";

import Link from "next/link";
import { PackageCheck, Boxes, Wallet, AlertTriangle } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ItemThumb } from "@/components/item-art";
import { fmtMoney } from "@/lib/format";
import { useItemAnalytics, useItems } from "./queries";

function compactMoney(v: number) {
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  return fmtMoney(v);
}

// Finished-goods lens of the item analytics — same numbers, scoped to products.
export function ProductAnalytics() {
  const { data, isLoading } = useItemAnalytics("FINISHED_GOOD");

  const items: StatItem[] | undefined = data && [
    {
      label: "Total products",
      value: data.total,
      icon: PackageCheck,
      color: "violet",
      href: "/stock/products",
      sub:
        data.disabled > 0
          ? `finished goods · ${data.disabled} disabled`
          : "finished goods you sell / build",
    },
    {
      label: "In stock",
      value: data.inStock,
      icon: Boxes,
      href: "/stock/balance",
      sub: `${data.stockItems} tracked · ${data.inStock} with stock on hand`,
    },
    {
      label: "Stock value (est.)",
      value: compactMoney(data.stockValue),
      icon: Wallet,
      href: "/stock/balance",
      sub: "estimate — on-hand × valuation rate",
    },
    {
      label: "Low stock",
      value: data.lowStock,
      icon: AlertTriangle,
      href: "/stock/low-stock",
      tone: data.lowStock > 0 ? "negative" : "positive",
      sub: "on-hand below reorder level",
    },
  ];

  const groupHref = (name: string) =>
    `/stock/products?group=${encodeURIComponent(name)}`;

  return (
    <div className="space-y-3">
      <StatCards items={items} loading={isLoading} />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <CategoryBarChart
          title="Products by classification"
          data={data?.byGroup ?? []}
          emptyMessage="No products yet."
          insights
          hrefFor={groupHref}
        />
        <ProductShowcase />
      </div>
    </div>
  );
}

// A visual shelf of the finished products.
function ProductShowcase() {
  const { data, isLoading } = useItems({
    page: 1,
    limit: 8,
    q: "",
    sort: "itemName:asc",
    operationalType: "FINISHED_GOOD",
  });
  const rows = data?.rows ?? [];
  return (
    <Card className="h-full gap-4">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-bold">Showroom</CardTitle>
        <span className="text-xs text-muted-foreground">
          {data?.total ?? 0} products
        </span>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[120px] rounded-xl" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            No products yet.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {rows.map((it) => (
              <Link
                key={it.id}
                href={`/stock/products/${it.id}`}
                className="group rounded-xl border bg-card p-2.5 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_10px_24px_-12px_rgb(37_99_235/0.35)]"
              >
                <span className="relative block overflow-hidden rounded-lg">
                  <ItemThumb
                    imageUrl={it.imageUrl}
                    name={it.itemName}
                    group={it.itemGroup}
                    className="aspect-[4/3] h-auto w-full rounded-lg transition-transform duration-500 group-hover:scale-105"
                  />
                </span>
                <p className="mt-2 truncate text-[13px] font-semibold">
                  {it.itemName}
                </p>
                <p className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="truncate font-mono">{it.itemCode}</span>
                  <span className="text-[13px] font-extrabold text-primary tabular-nums">
                    {fmtMoney(it.valuationRate)}
                  </span>
                </p>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
