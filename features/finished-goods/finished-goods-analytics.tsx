"use client";

import { Boxes, CheckCircle2, PackageX, Wallet } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtMoney } from "@/lib/format";

// Showroom-style KPIs for manufactured finished goods.
export function FinishedGoodsAnalytics({
  total,
  inStock,
  outOfStock,
  retailValue,
}: {
  total: number;
  inStock: number;
  outOfStock: number;
  retailValue: number;
}) {
  const items: StatItem[] = [
    {
      label: "Products",
      value: total,
      icon: Boxes,
      color: "blue",
      sub: "finished goods in the catalogue",
    },
    {
      label: "In stock",
      value: inStock,
      icon: CheckCircle2,
      tone: "positive",
      sub: "available to sell now",
    },
    {
      label: "Out of stock",
      value: outOfStock,
      icon: PackageX,
      tone: outOfStock > 0 ? "warning" : "default",
      href: "/manufacturing/production-plans",
      sub: outOfStock > 0 ? "none available — plan a build" : "all products stocked",
    },
    {
      label: "Available retail value",
      value: fmtMoney(retailValue),
      icon: Wallet,
      sub: "on-hand finished goods × selling rate",
    },
  ];
  return (
    <div className="mb-4 grid gap-3 lg:grid-cols-3">
      <StatCards items={items} className="lg:col-span-2 lg:grid-cols-2" />
      <CategoryBarChart
        title="Stock coverage"
        data={[
          { name: "In stock", value: inStock },
          { name: "Out of stock", value: outOfStock },
        ]}
        colors={["#10b981", "#e2e8f0"]}
        emptyMessage="No finished products yet."
      />
    </div>
  );
}
