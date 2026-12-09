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
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtMoney, fmtMoneyShort } from "@/lib/format";
import type { SalesOverview as SalesOverviewData } from "@/lib/services/sales-order";

// Sales Overview KPI row at the top of the Sales Orders page — the selling-side
// mirror of the Purchase Overview, built on the shared StatCards tile. `compact`
// keeps the four headline numbers for the list page; the full grid is reserved
// for a dashboard.
export function SalesOverview({
  data,
  compact = false,
}: {
  data: SalesOverviewData;
  compact?: boolean;
}) {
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

  // Full grid for a dashboard; list page gets the headline four + one small
  // chart (delivered vs still-pending order value) in a single tidy row.
  if (!compact) {
    return (
      <section className="mb-6 space-y-3">
        <h2 className="text-sm font-semibold text-muted-foreground">Sales Overview</h2>
        <StatCards items={items} />
      </section>
    );
  }

  const shown = [items[0], items[3], items[2], items[5]];
  return (
    <section className="mb-6 space-y-3">
      <h2 className="text-sm font-semibold text-muted-foreground">Sales Overview</h2>
      <div className="grid gap-3 lg:grid-cols-3">
        <StatCards items={shown} className="lg:col-span-2 lg:grid-cols-2" />
        <CategoryBarChart
          title="Order value"
          data={[
            { name: "Delivered", value: data.deliveredValue },
            { name: "Pending", value: data.pendingValue },
          ]}
          colors={["#10b981", "#f59e0b"]}
          valueFormatter={fmtMoneyShort}
          emptyMessage="No orders yet."
          hrefFor={(n) =>
            n === "Delivered"
              ? "/selling/sales-order?status=COMPLETED"
              : "/selling/sales-order?status=TO_FULFILL"
          }
        />
      </div>
    </section>
  );
}
