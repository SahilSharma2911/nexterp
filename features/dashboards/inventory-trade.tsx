"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  ClipboardList,
  ShoppingBag,
  ShoppingCart,
  Users,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { TrendChart } from "@/components/analytics/trend-chart";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtMoney } from "@/lib/format";

function compactMoney(v: number) {
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  return fmtMoney(v);
}

type Point = { name: string; value: number };

export type InventoryTradeData = {
  // Buying / selling blocks are optional — omitted when the viewer can't access
  // that module (see `show`). Point arrays default to empty.
  buying?: {
    monthPurchases: number;
    openPoCount: number;
    openPoValue: number;
    payables: number;
    suppliersApproved: number;
  };
  selling?: {
    monthSales: number;
    openSoCount: number;
    openSoValue: number;
    receivables: number;
    customersApproved: number;
  };
  purchasesTrend?: Point[];
  salesTrend?: Point[];
  topSuppliers?: Point[];
  poStatus?: Point[];
  supplierStatus?: Point[];
  topCustomers?: Point[];
  soStatus?: Point[];
  customerStatus?: Point[];
};

// Which halves to render — driven by the viewer's Buying / Selling permissions.
export type InventoryTradeShow = { buying: boolean; selling: boolean };

// Stock Trade on the Inventory & Supply dashboard: what's being bought in
// (supply) and sold out (demand), straight from the Buying & Selling modules.
// This is the deep home for the analytics pulled off the list pages — cards,
// trends, top suppliers and status, all in one place.
export function InventoryTrade({
  d,
  show = { buying: true, selling: true },
}: {
  d: InventoryTradeData;
  show?: InventoryTradeShow;
}) {
  const buying: StatItem[] = d.buying
    ? [
    { label: "Purchases · this month", value: compactMoney(d.buying.monthPurchases), icon: ShoppingCart, color: "blue", href: "/buying/purchase-order" },
    {
      label: "Open purchase orders",
      value: d.buying.openPoCount,
      icon: ClipboardList,
      href: "/buying/purchase-order?status=TO_FULFILL",
      sub: `${compactMoney(d.buying.openPoValue)} on order`,
    },
    { label: "Payables", value: compactMoney(d.buying.payables), icon: ArrowUpRight, color: "orange", href: "/accounts/purchase-invoice" },
    { label: "Approved suppliers", value: d.buying.suppliersApproved, icon: Building2, color: "teal", href: "/buying/suppliers" },
      ]
    : [];
  const selling: StatItem[] = d.selling
    ? [
    { label: "Sales · this month", value: compactMoney(d.selling.monthSales), icon: ShoppingBag, color: "green", href: "/selling/sales-order" },
    {
      label: "Open sales orders",
      value: d.selling.openSoCount,
      icon: ClipboardList,
      href: "/selling/sales-order?status=TO_FULFILL",
      sub: `${compactMoney(d.selling.openSoValue)} to deliver`,
    },
    { label: "Receivables", value: compactMoney(d.selling.receivables), icon: ArrowDownLeft, color: "violet", href: "/accounts/sales-invoice" },
    { label: "Approved customers", value: d.selling.customersApproved, icon: Users, color: "teal", href: "/selling/customers" },
      ]
    : [];

  return (
    <div className="space-y-4">
      {show.buying && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Buying — supply in
          </p>
          <StatCards items={buying} count={4} />
        </div>
      )}
      {show.selling && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Selling — demand out
          </p>
          <StatCards items={selling} count={4} />
        </div>
      )}

      {/* Trends — money in vs money out */}
      {(show.buying || show.selling) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {show.buying && (
            <TrendChart
              title="Purchases · last 6 months"
              data={d.purchasesTrend ?? []}
              valueFormatter={compactMoney}
            />
          )}
          {show.selling && (
            <TrendChart
              title="Sales · last 6 months"
              data={d.salesTrend ?? []}
              valueFormatter={compactMoney}
            />
          )}
        </div>
      )}

      {/* Buying — top suppliers + status mix */}
      {show.buying && (
        <div className="grid gap-4 lg:grid-cols-3">
          <CategoryBarChart
            title="Top suppliers by spend"
            data={d.topSuppliers ?? []}
            emptyMessage="No purchases yet."
            valueFormatter={compactMoney}
          />
          <CategoryBarChart
            title="Purchase orders by status"
            data={d.poStatus ?? []}
            emptyMessage="No purchase orders yet."
          />
          <CategoryBarChart
            title="Suppliers by status"
            data={d.supplierStatus ?? []}
            emptyMessage="No suppliers yet."
          />
        </div>
      )}

      {/* Selling — top customers + status mix */}
      {show.selling && (
        <div className="grid gap-4 lg:grid-cols-3">
          <CategoryBarChart
            title="Top customers by revenue"
            data={d.topCustomers ?? []}
            emptyMessage="No sales yet."
            valueFormatter={compactMoney}
          />
          <CategoryBarChart
            title="Sales orders by status"
            data={d.soStatus ?? []}
            emptyMessage="No sales orders yet."
          />
          <CategoryBarChart
            title="Customers by status"
            data={d.customerStatus ?? []}
            emptyMessage="No customers yet."
          />
        </div>
      )}
    </div>
  );
}
