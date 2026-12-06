"use client";

import {
  IndianRupee,
  ShoppingCart,
  PackageCheck,
  Clock,
  Stamp,
  AlertTriangle,
  PackageOpen,
  CheckCircle2,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney } from "@/lib/format";
import type { PurchaseOverview as PurchaseOverviewData } from "@/lib/services/purchase-order";

// Purchase Overview KPI row at the top of the Purchase Orders page — built on
// the shared StatCards tile so it matches the dashboard look.
export function PurchaseOverview({ data }: { data: PurchaseOverviewData }) {
  const items: StatItem[] = [
    {
      label: "Total PO Value",
      value: fmtMoney(data.totalValue),
      sub: "Value of orders created",
      icon: IndianRupee,
      color: "blue",
    },
    {
      label: "Total Purchase Orders",
      value: data.totalCount,
      sub: "Orders created",
      icon: ShoppingCart,
      color: "violet",
    },
    {
      label: "Received Value",
      value: fmtMoney(data.receivedValue),
      sub: "Value of accepted receipts",
      icon: PackageCheck,
      tone: "positive",
    },
    {
      label: "Pending Value",
      value: fmtMoney(data.pendingValue),
      sub: "Remaining order commitment",
      icon: Clock,
      tone: "warning",
    },
    {
      label: "Pending Approvals",
      value: data.pendingApprovals,
      sub: "Awaiting approval",
      icon: Stamp,
      tone: data.pendingApprovals > 0 ? "warning" : "default",
    },
    {
      label: "Overdue Orders",
      value: data.overdue,
      sub: "Delivery date passed",
      icon: AlertTriangle,
      tone: data.overdue > 0 ? "negative" : "default",
    },
    {
      label: "Partially Received",
      value: data.partiallyReceived,
      sub: "Balance pending",
      icon: PackageOpen,
      color: "teal",
    },
    {
      label: "Completed Orders",
      value: data.completed,
      sub: "Receipt completed",
      icon: CheckCircle2,
      tone: "positive",
    },
  ];

  return (
    <section className="mb-6 space-y-3">
      <h2 className="text-sm font-semibold text-muted-foreground">
        Purchase Overview
      </h2>
      <StatCards items={items} />
    </section>
  );
}
