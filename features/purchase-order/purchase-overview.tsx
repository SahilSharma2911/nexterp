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
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtMoney, fmtMoneyShort } from "@/lib/format";
import type { PurchaseOverview as PurchaseOverviewData } from "@/lib/services/purchase-order";

// Purchase Overview KPI row at the top of the Purchase Orders page — built on
// the shared StatCards tile so it matches the dashboard look. `compact` keeps
// just the four headline numbers for the list page; the full eight-card grid
// is reserved for a dashboard.
export function PurchaseOverview({
  data,
  compact = false,
}: {
  data: PurchaseOverviewData;
  compact?: boolean;
}) {
  const items: StatItem[] = [
    {
      label: "Total PO Value",
      value: fmtMoney(data.totalValue),
      sub: "Value of orders created",
      icon: IndianRupee,
      color: "blue",
      href: "/buying/purchase-order",
    },
    {
      label: "Total Purchase Orders",
      value: data.totalCount,
      sub: "Orders created",
      icon: ShoppingCart,
      color: "violet",
      href: "/buying/purchase-order",
    },
    {
      label: "Received Value",
      value: fmtMoney(data.receivedValue),
      sub: "Value of accepted receipts",
      icon: PackageCheck,
      tone: "positive",
      href: "/buying/purchase-order?status=COMPLETED",
    },
    {
      label: "Pending Value",
      value: fmtMoney(data.pendingValue),
      sub: "Remaining order commitment",
      icon: Clock,
      tone: "warning",
      href: "/buying/purchase-order?status=TO_FULFILL",
    },
    {
      label: "Pending Approvals",
      value: data.pendingApprovals,
      sub: "Awaiting approval",
      icon: Stamp,
      tone: data.pendingApprovals > 0 ? "warning" : "default",
      href: "/buying/purchase-order?approval=PENDING",
    },
    {
      label: "Overdue Orders",
      value: data.overdue,
      sub: "Delivery date passed",
      icon: AlertTriangle,
      tone: data.overdue > 0 ? "negative" : "default",
      href: "/buying/purchase-order?report=delayed",
    },
    {
      label: "Partially Received",
      value: data.partiallyReceived,
      sub: "Balance pending",
      icon: PackageOpen,
      color: "teal",
      href: "/buying/purchase-order?status=TO_FULFILL",
    },
    {
      label: "Completed Orders",
      value: data.completed,
      sub: "Receipt completed",
      icon: CheckCircle2,
      tone: "positive",
      href: "/buying/purchase-order?status=COMPLETED",
    },
  ];

  // Full grid for a dashboard; list page gets the headline four + one small
  // chart (received vs still-pending order value) in a single tidy row.
  if (!compact) {
    return (
      <section className="mb-6 space-y-3">
        <h2 className="text-sm font-semibold text-muted-foreground">
          Purchase Overview
        </h2>
        <StatCards items={items} />
      </section>
    );
  }

  const shown = [items[0], items[3], items[2], items[5]];
  return (
    <section className="mb-6 space-y-3">
      <h2 className="text-sm font-semibold text-muted-foreground">
        Purchase Overview
      </h2>
      <div className="grid gap-3 lg:grid-cols-3">
        <StatCards items={shown} className="lg:col-span-2 lg:grid-cols-2" />
        <CategoryBarChart
          title="Order value"
          data={[
            { name: "Received", value: data.receivedValue },
            { name: "Pending", value: data.pendingValue },
          ]}
          colors={["#10b981", "#f59e0b"]}
          valueFormatter={fmtMoneyShort}
          emptyMessage="No orders yet."
          hrefFor={(n) =>
            n === "Received"
              ? "/buying/purchase-order?status=COMPLETED"
              : "/buying/purchase-order?status=TO_FULFILL"
          }
        />
      </div>
    </section>
  );
}
