"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import {
  TrendingUp,
  TrendingDown,
  Truck,
  Users,
  ShoppingCart,
  ShoppingBag,
  Wallet,
  ClipboardCheck,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { SortHeader } from "@/components/data-table/sort-header";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  TradeAnalytics,
  SupplierSummaryRow,
  CustomerSummaryRow,
} from "./schema";

function Kpi({
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{label}</p>
        <Icon className={cn("size-4 text-muted-foreground", tone)} />
      </div>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function BarList({
  title,
  rows,
}: {
  title: string;
  rows: { name: string; value: number }[];
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {rows.length === 0 && (
          <p className="text-sm text-muted-foreground">No data yet.</p>
        )}
        {rows.map((r) => (
          <div key={r.name} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate pr-2 font-medium">{r.name}</span>
              <span className="tabular-nums text-muted-foreground">
                {fmtMoney(r.value)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${(r.value / max) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function TrendCard({ data }: { data: TradeAnalytics["monthlyTrend"] }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.purchases, d.sales]));
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">
          Trade activity · last 6 months
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-end justify-between gap-3 pt-2">
          {data.map((m) => (
            <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex h-40 w-full items-end justify-center gap-1">
                <div
                  className="w-1/2 rounded-t bg-emerald-500/80"
                  style={{ height: `${(m.sales / max) * 100}%` }}
                  title={`Sales ${fmtMoney(m.sales)}`}
                />
                <div
                  className="w-1/2 rounded-t bg-sky-500/80"
                  style={{ height: `${(m.purchases / max) * 100}%` }}
                  title={`Purchases ${fmtMoney(m.purchases)}`}
                />
              </div>
              <span className="text-xs text-muted-foreground">{m.month}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-emerald-500/80" /> Sales
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-sky-500/80" /> Purchases
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

function statusBadge(s: string) {
  const tone =
    s === "APPROVED"
      ? "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400"
      : s === "REJECTED"
        ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400"
        : s === "SUSPENDED"
          ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
          : "";
  return (
    <Badge variant="outline" className={cn("text-[10px]", tone)}>
      {s}
    </Badge>
  );
}

const supplierCols: ColumnDef<SupplierSummaryRow>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <SortHeader column={column} label="Supplier" />,
    cell: ({ row }) => (
      <Link
        href={`/buying/suppliers/${row.original.id}`}
        className="font-medium text-primary hover:underline"
      >
        {row.original.name}
        <span className="ml-2 font-mono text-xs text-muted-foreground">
          {row.original.code}
        </span>
      </Link>
    ),
  },
  {
    accessorKey: "approvalStatus",
    header: "Status",
    cell: ({ row }) => statusBadge(row.original.approvalStatus),
  },
  {
    accessorKey: "orders",
    header: ({ column }) => <SortHeader column={column} label="Orders" />,
    cell: ({ row }) => (
      <span className="tabular-nums">
        {row.original.orders}
        {row.original.openOrders > 0 && (
          <span className="ml-1 text-xs text-amber-600">
            ({row.original.openOrders} open)
          </span>
        )}
      </span>
    ),
  },
  {
    accessorKey: "purchaseValue",
    header: ({ column }) => <SortHeader column={column} label="Purchase value" />,
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtMoney(row.original.purchaseValue)}</span>
    ),
  },
  {
    accessorKey: "onTimePct",
    header: ({ column }) => <SortHeader column={column} label="On-time" />,
    cell: ({ row }) =>
      row.original.onTimePct == null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span
          className={cn(
            "tabular-nums",
            row.original.onTimePct >= 90
              ? "text-green-600"
              : row.original.onTimePct >= 70
                ? "text-amber-600"
                : "text-red-600",
          )}
        >
          {row.original.onTimePct}%
        </span>
      ),
  },
  {
    accessorKey: "rejectionRate",
    header: "Rejection",
    cell: ({ row }) =>
      row.original.rejectionRate == null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span className="tabular-nums">{row.original.rejectionRate}%</span>
      ),
  },
  {
    accessorKey: "lastOrderAt",
    header: "Last order",
    cell: ({ row }) =>
      row.original.lastOrderAt ? (
        <span className="whitespace-nowrap text-muted-foreground">
          {fmtDateTime(row.original.lastOrderAt)}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
];

const customerCols: ColumnDef<CustomerSummaryRow>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <SortHeader column={column} label="Customer" />,
    cell: ({ row }) => (
      <Link
        href={`/selling/customers/${row.original.id}`}
        className="font-medium text-primary hover:underline"
      >
        {row.original.name}
        <span className="ml-2 font-mono text-xs text-muted-foreground">
          {row.original.code}
        </span>
      </Link>
    ),
  },
  {
    accessorKey: "approvalStatus",
    header: "Status",
    cell: ({ row }) => statusBadge(row.original.approvalStatus),
  },
  {
    accessorKey: "orders",
    header: ({ column }) => <SortHeader column={column} label="Orders" />,
    cell: ({ row }) => (
      <span className="tabular-nums">
        {row.original.orders}
        {row.original.openOrders > 0 && (
          <span className="ml-1 text-xs text-amber-600">
            ({row.original.openOrders} open)
          </span>
        )}
      </span>
    ),
  },
  {
    accessorKey: "salesValue",
    header: ({ column }) => <SortHeader column={column} label="Sales value" />,
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtMoney(row.original.salesValue)}</span>
    ),
  },
  {
    accessorKey: "outstanding",
    header: ({ column }) => <SortHeader column={column} label="Outstanding" />,
    cell: ({ row }) => (
      <span
        className={cn(
          "tabular-nums",
          row.original.outstanding > 0 && "text-red-600 dark:text-red-400",
        )}
      >
        {fmtMoney(row.original.outstanding)}
      </span>
    ),
  },
  {
    accessorKey: "creditUsedPct",
    header: "Credit used",
    cell: ({ row }) =>
      row.original.creditUsedPct == null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span
          className={cn(
            "tabular-nums",
            row.original.creditUsedPct >= 100
              ? "text-red-600"
              : row.original.creditUsedPct >= 80
                ? "text-amber-600"
                : "",
          )}
        >
          {row.original.creditUsedPct}%
        </span>
      ),
  },
  {
    accessorKey: "lastOrderAt",
    header: "Last order",
    cell: ({ row }) =>
      row.original.lastOrderAt ? (
        <span className="whitespace-nowrap text-muted-foreground">
          {fmtDateTime(row.original.lastOrderAt)}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
];

export function TradeDashboard({ data }: { data: TradeAnalytics }) {
  const k = data.kpis;
  const q = data.approvalQueue;
  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Sales this month" value={fmtMoney(k.monthSales)} icon={TrendingUp} tone="text-emerald-600" />
        <Kpi label="Purchases this month" value={fmtMoney(k.monthPurchases)} icon={TrendingDown} tone="text-sky-600" />
        <Kpi label="Receivables" value={fmtMoney(k.receivables)} sub="owed by customers" icon={Wallet} />
        <Kpi label="Payables" value={fmtMoney(k.payables)} sub="owed to suppliers" icon={Wallet} />
        <Kpi label="Open sales orders" value={String(k.openSoCount)} sub={fmtMoney(k.openSoValue)} icon={ShoppingBag} />
        <Kpi label="Open purchase orders" value={String(k.openPoCount)} sub={fmtMoney(k.openPoValue)} icon={ShoppingCart} />
        <Kpi label="Suppliers" value={String(k.suppliersTotal)} sub={`${k.suppliersApproved} approved`} icon={Truck} />
        <Kpi label="Customers" value={String(k.customersTotal)} sub={`${k.customersApproved} approved`} icon={Users} />
      </div>

      {/* Trend + approvals */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TrendCard data={data.monthlyTrend} />
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ClipboardCheck className="size-4" /> Pending approvals
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {[
              ["Purchase orders", q.purchaseOrders, "/buying/purchase-order"],
              ["Sales orders", q.salesOrders, "/selling/sales-order"],
              ["Suppliers", q.suppliers, "/buying/suppliers"],
              ["Customers", q.customers, "/selling/customers"],
            ].map(([label, count, href]) => (
              <Link
                key={label as string}
                href={href as string}
                className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted"
              >
                <span>{label}</span>
                <Badge variant={Number(count) > 0 ? "default" : "outline"}>
                  {count as number}
                </Badge>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Top suppliers / customers */}
      <div className="grid gap-4 lg:grid-cols-2">
        <BarList title="Top suppliers by spend" rows={data.topSuppliers} />
        <BarList title="Top customers by revenue" rows={data.topCustomers} />
      </div>

      {/* Supplier summary */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            All suppliers · {data.supplierSummary.length}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <ClientDataTable
            columns={supplierCols}
            data={data.supplierSummary}
            searchPlaceholder="Search supplier…"
            emptyMessage="No suppliers yet."
          />
        </CardContent>
      </Card>

      {/* Customer summary */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            All customers · {data.customerSummary.length}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <ClientDataTable
            columns={customerCols}
            data={data.customerSummary}
            searchPlaceholder="Search customer…"
            emptyMessage="No customers yet."
          />
        </CardContent>
      </Card>
    </div>
  );
}
