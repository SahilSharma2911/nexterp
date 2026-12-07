"use client";

import { Boxes, PackageCheck, AlertTriangle, IndianRupee } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney } from "@/lib/format";
import { useItemGroupStats } from "./queries";

function compactMoney(v: number) {
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  return fmtMoney(v);
}

export function ItemGroupStats({ group }: { group: string }) {
  const { data, isLoading } = useItemGroupStats(group);

  const items: StatItem[] | undefined = data && [
    {
      label: "Items",
      value: data.total,
      icon: Boxes,
      href: `/stock/items?group=${encodeURIComponent(group)}#items-list`,
    },
    {
      label: "In stock",
      value: data.inStock,
      icon: PackageCheck,
      tone: "positive",
      href: `/stock/items?group=${encodeURIComponent(group)}#items-list`,
    },
    {
      label: "Low stock",
      value: data.lowStock,
      icon: AlertTriangle,
      tone: data.lowStock > 0 ? "warning" : undefined,
      href: "/stock/low-stock",
    },
    {
      label: "Stock value",
      value: compactMoney(data.stockValue),
      icon: IndianRupee,
      href: `/stock/items?group=${encodeURIComponent(group)}#items-list`,
    },
  ];

  return <StatCards items={items} loading={isLoading} />;
}
