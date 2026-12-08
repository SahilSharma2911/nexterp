"use client";

import { Boxes, CheckCircle2, PackageX, Wallet } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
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
  return <StatCards items={items} className="mb-4" count={4} />;
}
