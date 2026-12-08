"use client";

import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  Factory,
  Package,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { fmtMoney } from "@/lib/format";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { useSession } from "@/components/session-context";
import { DashboardCharts } from "./dashboard-charts";
import { useDashboard } from "./queries";

// Quick linked count chips — jumps into the busiest queues.
function CountChip({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: React.ElementType;
  label: string;
  value: number;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-2.5 rounded-xl border bg-card px-3 py-2 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-sm"
    >
      <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="size-3.5" />
      </span>
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <span className="ml-auto text-sm font-extrabold tabular-nums">{value}</span>
      <ArrowUpRight className="size-3.5 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground" />
    </Link>
  );
}

// Company dashboard — the high-level cockpit: money, this-month flow, a few
// counts and the trend charts. Deep module detail lives in the dedicated
// Inventory / Manufacturing / Vehicle / Dealer dashboards.
export function DashboardView() {
  const { data: d, isLoading, isFetching, refetch } = useDashboard();
  const user = useSession();
  const first = user.name?.trim().split(" ")[0] || "there";

  return (
    <>
      <div className="mb-6 flex items-end justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
          Welcome back, {first}.{" "}
          <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent dark:from-blue-400 dark:to-indigo-300">
            Your network, live.
          </span>
        </h1>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={cn("size-4", isFetching && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {isLoading || !d ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-3">
          <StatCards
            items={
              [
                { label: "Stock Value", value: fmtMoney(d.kpis.stockValue), href: "/dashboards/inventory", icon: Boxes, color: "blue" },
                { label: "Cash + Bank", value: fmtMoney(d.kpis.cashBalance), href: "/accounts/trial-balance", icon: Wallet, color: "green" },
                {
                  label: "Receivables",
                  value: fmtMoney(d.kpis.receivables),
                  href: "/accounts/sales-invoice",
                  icon: ArrowDownLeft,
                  color: "violet",
                  sub:
                    d.kpis.overdueCount > 0
                      ? `${fmtMoney(d.kpis.overdueAmount)} overdue · ${d.kpis.overdueCount} invoice${d.kpis.overdueCount === 1 ? "" : "s"}`
                      : "Nothing overdue",
                },
                { label: "Payables", value: fmtMoney(d.kpis.payables), href: "/accounts/purchase-invoice", icon: ArrowUpRight, color: "orange" },
              ] as StatItem[]
            }
          />

          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
            <StatCards
              className="lg:col-span-2 lg:grid-cols-2"
              items={
                [
                  { label: "Sales · this month", value: fmtMoney(d.kpis.monthSales), href: "/selling/sales-order", icon: TrendingUp, color: "teal" },
                  { label: "Purchases · this month", value: fmtMoney(d.kpis.monthPurchases), href: "/buying/purchase-order", icon: TrendingDown, color: "amber" },
                ] as StatItem[]
              }
            />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <CountChip icon={Package} label="Items" value={d.counts.itemCount} href="/stock/items" />
              <CountChip icon={ShoppingBag} label="Open sales orders" value={d.counts.openSO} href="/selling/sales-order" />
              <CountChip icon={ShoppingCart} label="Open purchase orders" value={d.counts.openPO} href="/buying/purchase-order" />
              <CountChip icon={Factory} label="Work orders running" value={d.counts.openWO} href="/manufacturing/work-order" />
            </div>
          </div>

          <DashboardCharts
            trend={d.monthlyTrend}
            cashTrend={d.cashTrend}
            stockByWarehouse={d.stockByWarehouse}
          />
        </div>
      )}
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[88px] w-full" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[88px] w-full" />
        ))}
      </div>
      <div className="grid gap-6 pt-2 lg:grid-cols-2">
        <Skeleton className="h-[324px] w-full" />
        <Skeleton className="h-[324px] w-full" />
      </div>
    </div>
  );
}
