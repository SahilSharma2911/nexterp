"use client";

import Link from "next/link";
import {
  Share2,
  ClipboardList,
  Undo2,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  Clock,
  Boxes,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { TrendChart } from "@/components/analytics/trend-chart";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtMoney, fmtMoneyShort, fmtQty } from "@/lib/format";
import { useDealerOverview } from "./queries";
import type { DealerOverviewRecent } from "./schema";

const DOT: Record<DealerOverviewRecent["tone"], string> = {
  blue: "bg-blue-500",
  amber: "bg-amber-500",
  emerald: "bg-emerald-500",
  rose: "bg-rose-500",
  slate: "bg-slate-400",
};
const KIND_ICON = {
  allocation: Share2,
  request: ClipboardList,
  return: Undo2,
} as const;

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return `${Math.floor(d / 30)}mo ago`;
}

export function DealerOverview() {
  const { data, isLoading } = useDealerOverview();

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[92px] w-full" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[200px] w-full" />
          ))}
        </div>
      </div>
    );
  }

  const { alloc, req, ret, onHand } = data;
  const mom = alloc.momDeltaPct;
  const momSub =
    mom == null ? "this month so far" : `${mom >= 0 ? "+" : ""}${mom}% vs last month`;

  const stats: StatItem[] = [
    {
      label: "Allocated this month",
      value: fmtMoney(alloc.thisMonthValue),
      icon: mom != null && mom < 0 ? TrendingDown : TrendingUp,
      color: "blue",
      tone: mom == null ? "default" : mom >= 0 ? "positive" : "warning",
      sub: momSub,
    },
    {
      label: "Open requests",
      value: req.open,
      icon: ClipboardList,
      color: "amber",
      sub: `${req.total} dealer / distributor requests`,
    },
    {
      label: "Request fulfilment",
      value: req.fulfilmentRate == null ? "—" : `${req.fulfilmentRate}%`,
      icon: CheckCircle2,
      color: "green",
      sub: `${req.done} fulfilled`,
    },
    {
      label: "Returns to review",
      value: ret.pending,
      icon: ret.pending > 0 ? Clock : CheckCircle2,
      color: ret.pending > 0 ? "orange" : "teal",
      tone: ret.pending > 0 ? "warning" : "default",
      sub: `${ret.total} returns total`,
    },
  ];

  const hasAny = alloc.count + req.total + ret.total > 0;

  return (
    <div className="space-y-5">
      <StatCards items={stats} className="lg:grid-cols-4" />

      {/* What dealers hold in the field right now. */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <FieldStat label="Stock in the field" value={fmtMoney(onHand.value)} sub={`${fmtQty(onHand.units)} units`} />
        <FieldStat label="Dealers holding stock" value={String(onHand.dealers)} sub={`${onHand.items} distinct items`} />
        <FieldStat label="Allocations (all time)" value={String(alloc.count)} sub={`${fmtQty(alloc.units)} units out`} />
        <FieldStat label="Returned value" value={fmtMoney(ret.value)} sub={`${fmtQty(ret.units)} units back`} />
      </div>

      {!hasAny ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-12 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <Share2 className="size-6 text-muted-foreground" />
            </span>
            <p className="font-medium">Nothing has moved yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Allocate stock to dealers and distributors, field their requests,
              and handle returns — the trends and insights build up here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-1">
              <TrendChart
                title="Allocated value / month"
                data={data.allocSeries}
                valueFormatter={(v) => fmtMoneyShort(v)}
              />
            </div>
            <div className="lg:col-span-1">
              <CategoryBarChart
                title="Top dealers (by allocated value)"
                data={data.topDealers}
                valueFormatter={(v) => fmtMoney(v)}
                emptyMessage="No allocations yet."
              />
            </div>
            <ReturnsDisposition ret={ret} />
          </div>

          <RecentActivity rows={data.recent} />
        </>
      )}
    </div>
  );
}

function FieldStat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <Card className="gap-0">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Boxes className="size-3.5" /> {label}
        </div>
        <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
        <p className="text-[11px] text-muted-foreground">{sub}</p>
      </CardContent>
    </Card>
  );
}

function ReturnsDisposition({
  ret,
}: {
  ret: { accepted: number; pending: number; rejected: number };
}) {
  const rows = [
    { label: "Accepted", value: ret.accepted, tone: "text-emerald-600 dark:text-emerald-400" },
    { label: "Pending review", value: ret.pending, tone: "text-amber-600 dark:text-amber-400" },
    { label: "Rejected", value: ret.rejected, tone: "text-rose-600 dark:text-rose-400" },
  ];
  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-bold">Returns disposition</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          {rows.map((r) => (
            <div key={r.label} className="rounded-lg border bg-muted/30 p-2.5">
              <p className={`text-xl font-bold tabular-nums ${r.tone}`}>{r.value}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{r.label}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          A return is reviewed by Stock / Admin, then either scrapped (gone) or
          replaced (scrap + a fresh unit allocated back to the dealer).
        </p>
      </CardContent>
    </Card>
  );
}

function RecentActivity({ rows }: { rows: DealerOverviewRecent[] }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-bold">Recent activity</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {rows.length === 0 ? (
          <p className="px-6 pb-6 text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          <ul className="divide-y">
            {rows.map((r) => {
              const Icon = KIND_ICON[r.kind];
              return (
                <li key={`${r.kind}-${r.id}`}>
                  <Link
                    href={r.href}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40"
                  >
                    <span className={`size-2 shrink-0 rounded-full ${DOT[r.tone]}`} />
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {r.label}
                      {r.dealer ? (
                        <span className="text-muted-foreground"> · {r.dealer}</span>
                      ) : null}
                    </span>
                    <span className="hidden shrink-0 font-mono text-xs text-muted-foreground sm:inline">
                      {r.name}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {timeAgo(r.when)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
