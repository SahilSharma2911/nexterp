"use client";

import { CheckCircle2, ClipboardList, Clock, PackageCheck } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";

// KPI row for the Purchase Requisitions list — mirrors the analytics header on
// the other Stock-Trade pages. Counts are computed server-side and passed as
// plain numbers (icons are attached here, client-side).
export function RequisitionAnalytics({
  total,
  pending,
  partlyOrdered,
  ordered,
}: {
  total: number;
  pending: number;
  partlyOrdered: number;
  ordered: number;
}) {
  const items: StatItem[] = [
    {
      label: "Total requests",
      value: total,
      icon: ClipboardList,
      color: "blue",
      sub: "raised from material planning",
    },
    {
      label: "Awaiting purchasing",
      value: pending,
      icon: Clock,
      tone: pending > 0 ? "warning" : "default",
      sub: "pending — not yet ordered",
    },
    {
      label: "Partly ordered",
      value: partlyOrdered,
      icon: PackageCheck,
      color: "violet",
      sub: "some lines on a PO",
    },
    {
      label: "Fully ordered",
      value: ordered,
      icon: CheckCircle2,
      tone: ordered > 0 ? "positive" : "default",
      sub: "all lines turned into POs",
    },
  ];
  return <StatCards items={items} className="mb-4" />;
}
