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
  Flame,
  Building2,
  ArrowRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { TrendChart } from "@/components/analytics/trend-chart";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtMoney, fmtMoneyShort, fmtQty } from "@/lib/format";
import { useDistributionOverview } from "./queries";
import type { OverviewRecent } from "./schema";

const DOT: Record<OverviewRecent["tone"], string> = {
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

export function DistributionOverview() {
  const { data, isLoading } = useDistributionOverview();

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

  const { alloc, req, ret } = data;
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
      sub: `${req.procurement} procurement · ${req.internal} internal`,
    },
    {
      label: "Request fulfilment",
      value: req.fulfilmentRate == null ? "—" : `${req.fulfilmentRate}%`,
      icon: CheckCircle2,
      color: "green",
      sub: `${req.done} of ${req.total} fulfilled`,
    },
    {
      label: "Returns to review",
      value: ret.pending,
      icon: ret.pending > 0 ? Clock : CheckCircle2,
      color: ret.pending > 0 ? "orange" : "teal",
      tone: ret.pending > 0 ? "warning" : "default",
      sub:
        ret.writeOffValue > 0
          ? `${fmtMoney(ret.writeOffValue)} written off`
          : `${ret.total} returns total`,
    },
  ];

  const hasAny = alloc.count + req.total + ret.total > 0;

  return (
    <div className="space-y-5">
      <StatCards items={stats} className="lg:grid-cols-4" />

      {!hasAny ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-12 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <Share2 className="size-6 text-muted-foreground" />
            </span>
            <p className="font-medium">Nothing has moved yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Once you allocate materials, teams request them, or stock comes
              back as returns, the trends and insights will build up here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Over-time — the three flows, month by month. */}
          <div className="grid gap-4 lg:grid-cols-3">
            <TrendChart
              title="Allocated value / month"
              data={data.allocSeries}
              valueFormatter={(v) => fmtMoneyShort(v)}
            />
            <TrendChart
              title="Requests raised / month"
              data={data.reqSeries}
              valueFormatter={(v) => fmtQty(v)}
            />
            <TrendChart
              title="Returned value / month"
              data={data.retSeries}
              valueFormatter={(v) => fmtMoneyShort(v)}
            />
          </div>

          {/* Insights — where materials go, why they come back, how returns land. */}
          <div className="grid gap-4 lg:grid-cols-3">
            <CategoryBarChart
              title="Top teams (by allocated value)"
              data={data.topTeams}
              valueFormatter={(v) => fmtMoney(v)}
              emptyMessage="No allocations yet."
            />
            <CategoryBarChart
              title="Returns by reason (value)"
              data={data.returnReasons}
              valueFormatter={(v) => fmtMoney(v)}
              emptyMessage="No returns yet."
            />
            <ReturnsDisposition ret={ret} />
          </div>

          {/* Recent activity across all three flows. */}
          <RecentActivity rows={data.recent} />

          {/* Admin-only: a department-by-department rollup. */}
          {data.isAdmin && data.byDepartment.length > 0 && (
            <DepartmentTable rows={data.byDepartment} />
          )}
        </>
      )}
    </div>
  );
}

function ReturnsDisposition({
  ret,
}: {
  ret: {
    accepted: number;
    pending: number;
    rejected: number;
    writeOffValue: number;
    restockValue: number;
    acceptanceRate: number | null;
  };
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
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <CheckCircle2 className="size-3.5" /> Acceptance rate
            </span>
            <span className="font-semibold tabular-nums">
              {ret.acceptanceRate == null ? "—" : `${ret.acceptanceRate}%`}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <ArrowRight className="size-3.5" /> Restocked value
            </span>
            <span className="font-semibold tabular-nums">{fmtMoney(ret.restockValue)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Flame className="size-3.5" /> Written off
            </span>
            <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              {fmtMoney(ret.writeOffValue)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function RecentActivity({ rows }: { rows: OverviewRecent[] }) {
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
                    <span className="min-w-0 flex-1 truncate text-sm">{r.label}</span>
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

function DepartmentTable({
  rows,
}: {
  rows: {
    name: string;
    allocValue: number;
    reqOpen: number;
    reqTotal: number;
    retValue: number;
    writeOffValue: number;
  }[];
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-bold">
          <Building2 className="size-4 text-muted-foreground" /> By department
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y bg-muted/40 text-xs text-muted-foreground">
                <th className="px-6 py-2.5 text-left font-medium">Department</th>
                <th className="px-4 py-2.5 text-right font-medium">Allocated</th>
                <th className="px-4 py-2.5 text-right font-medium">Requests (open / total)</th>
                <th className="px-4 py-2.5 text-right font-medium">Returned</th>
                <th className="px-6 py-2.5 text-right font-medium">Written off</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.name} className="border-b last:border-0 hover:bg-muted/30">
                  <td className="px-6 py-2.5 font-medium">{d.name}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtMoney(d.allocValue)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {d.reqOpen > 0 ? (
                      <Badge
                        variant="secondary"
                        className="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                      >
                        {d.reqOpen} open
                      </Badge>
                    ) : null}{" "}
                    <span className="text-muted-foreground">/ {d.reqTotal}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtMoney(d.retValue)}</td>
                  <td className="px-6 py-2.5 text-right tabular-nums">
                    {d.writeOffValue > 0 ? (
                      <span className="font-medium text-rose-600 dark:text-rose-400">
                        {fmtMoney(d.writeOffValue)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
