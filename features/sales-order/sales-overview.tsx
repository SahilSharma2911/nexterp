"use client";

import {
  IndianRupee,
  ClipboardList,
  Truck,
  Clock,
  Stamp,
  AlertTriangle,
  PackageOpen,
  CheckCircle2,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney } from "@/lib/format";
import type { SalesOverview as SalesOverviewData } from "@/lib/services/sales-order";

// Sales Overview KPI row at the top of the Sales Orders page — the selling-side
// mirror of the Purchase Overview, built on the shared StatCards tile.
export function SalesOverview({ data }: { data: SalesOverviewData }) {
  const items: StatItem[] = [
    {
      label: "Total Sales Value",
      value: fmtMoney(data.totalValue),
      sub: "Value of orders created",
      icon: IndianRupee,
      color: "blue",
      href: "/selling/sales-order",
    },
    {
      label: "Total Sales Orders",
      value: data.totalCount,
      sub: "Orders created",
      icon: ClipboardList,
      color: "violet",
      href: "/selling/sales-order",
    },
    {
      label: "Delivered Value",
      value: fmtMoney(data.deliveredValue),
      sub: "Value of goods shipped",
      icon: Truck,
      tone: "positive",
      href: "/selling/sales-order?status=COMPLETED",
    },
    {
      label: "Pending Value",
      value: fmtMoney(data.pendingValue),
      sub: "Remaining to deliver",
      icon: Clock,
      tone: "warning",
      href: "/selling/sales-order?status=TO_FULFILL",
    },
    {
      label: "Pending Approvals",
      value: data.pendingApprovals,
      sub: "Awaiting approval",
      icon: Stamp,
      tone: data.pendingApprovals > 0 ? "warning" : "default",
      href: "/selling/sales-order",
    },
    {
      label: "Overdue Orders",
      value: data.overdue,
      sub: "Delivery date passed",
      icon: AlertTriangle,
      tone: data.overdue > 0 ? "negative" : "default",
      href: "/selling/sales-order?status=TO_FULFILL",
    },
    {
      label: "Partially Delivered",
      value: data.partiallyDelivered,
      sub: "Balance pending",
      icon: PackageOpen,
      color: "teal",
      href: "/selling/sales-order?report=backordered",
    },
    {
      label: "Completed Orders",
      value: data.completed,
      sub: "Fully delivered",
      icon: CheckCircle2,
      tone: "positive",
      href: "/selling/sales-order?status=COMPLETED",
    },
  ];

  return (
    <section className="mb-6 space-y-3">
      <h2 className="text-sm font-semibold text-muted-foreground">Sales Overview</h2>
      <StatCards items={items} />
    </section>
  );
}
