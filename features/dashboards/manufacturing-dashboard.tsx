"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Factory,
  PackageCheck,
  PlayCircle,
  Wallet,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { RadialGauge, type GaugeBand } from "@/components/analytics/radial-gauge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty } from "@/lib/format";

// Yield is a "higher is better" quality score — reuse the health palette feel
// but with manufacturing-sensible cut-offs (95%+ excellent, <85% is a problem).
const YIELD_BANDS: GaugeBand[] = [
  { min: 95, label: "Excellent", color: "#10b981" },
  { min: 90, label: "Good", color: "#2563eb" },
  { min: 85, label: "Watch", color: "#f59e0b" },
  { min: 0, label: "Investigate", color: "#ef4444" },
];

export type ManufacturingDashboardData = {
  wo: { total: number; notStarted: number; inProcess: number; completed: number; producedQty: number; rejectedQty: number };
  plans: { total: number; draft: number; released: number; convertedToWo: number };
  planRuns: { mustProcure: number; valueToProcure: number };
  shortages: { id: string; label: string; code: string; value: number }[];
  buildRequests: { total: number; unitsToBuild: number; awaiting: number };
  finishedGoods: { total: number; inStock: number; top: { itemId: string; name: string; available: number }[] };
};

function Stage({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link
      href={href}
      className="group flex flex-1 flex-col items-center gap-1 rounded-lg border bg-card px-2 py-3 text-center transition-colors hover:border-primary/40 hover:bg-muted/40"
    >
      <span className="text-2xl font-bold tabular-nums">{fmtQty(value)}</span>
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
    </Link>
  );
}

export function ManufacturingDashboard({ d }: { d: ManufacturingDashboardData }) {
  const inspected = d.wo.producedQty + d.wo.rejectedQty;
  const firstPassYield =
    inspected > 0 ? Math.round((d.wo.producedQty / inspected) * 1000) / 10 : null;
  const outOfStock = Math.max(0, d.finishedGoods.total - d.finishedGoods.inStock);

  const kpis: StatItem[] = [
    {
      label: "In process",
      value: d.wo.inProcess,
      icon: PlayCircle,
      tone: d.wo.inProcess > 0 ? "warning" : "default",
      href: "/manufacturing/work-order",
      sub: "work orders on the floor",
    },
    {
      label: "Units produced",
      value: fmtQty(d.wo.producedQty),
      icon: PackageCheck,
      href: "/manufacturing/work-order",
      sub: d.wo.rejectedQty > 0 ? `${fmtQty(d.wo.rejectedQty)} rejected in QC` : "no QC rejects",
    },
    {
      label: "Material to procure",
      value: fmtMoney(d.planRuns.valueToProcure),
      icon: Wallet,
      tone: d.planRuns.valueToProcure > 0 ? "warning" : "default",
      href: "/buying/purchase-requisition",
      sub: `${d.planRuns.mustProcure} plan${d.planRuns.mustProcure === 1 ? "" : "s"} short`,
    },
    {
      label: "Finished goods",
      value: d.finishedGoods.inStock,
      icon: Boxes,
      tone: "positive",
      href: "/manufacturing/finished-goods",
      sub: `of ${d.finishedGoods.total} products in stock`,
    },
  ];

  return (
    <div className="space-y-4">
      <StatCards items={kpis} count={4} />

      {/* Production pipeline funnel */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Factory className="size-4" /> Production pipeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-stretch gap-2">
            <Stage label="Plans" value={d.plans.total} href="/manufacturing/production-plans" />
            <Stage label="Released" value={d.plans.released} href="/manufacturing/production-plans" />
            <Stage label="WO not started" value={d.wo.notStarted} href="/manufacturing/work-order" />
            <Stage label="WO in process" value={d.wo.inProcess} href="/manufacturing/work-order" />
            <Stage label="Completed" value={d.wo.completed} href="/manufacturing/work-order" />
          </div>
        </CardContent>
      </Card>

      {/* Production health — quality, floor status & finished-goods coverage */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <CheckCircle2 className="size-4 text-emerald-500" /> First-pass yield
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 items-center justify-center">
            {firstPassYield == null ? (
              <p className="py-8 text-sm text-muted-foreground">
                No units inspected yet.
              </p>
            ) : (
              <RadialGauge
                value={firstPassYield}
                bands={YIELD_BANDS}
                caption={`${fmtQty(d.wo.producedQty)} good · ${fmtQty(d.wo.rejectedQty)} rejected`}
              />
            )}
          </CardContent>
        </Card>

        <CategoryBarChart
          title="Work orders by status"
          data={[
            { name: "Completed", value: d.wo.completed },
            { name: "In process", value: d.wo.inProcess },
            { name: "Not started", value: d.wo.notStarted },
          ]}
          colors={["#10b981", "#f59e0b", "#94a3b8"]}
          emptyMessage="No work orders yet."
          hrefFor={() => "/manufacturing/work-order"}
        />

        <CategoryBarChart
          title="Finished-goods coverage"
          data={[
            { name: "In stock", value: d.finishedGoods.inStock },
            { name: "Out of stock", value: outOfStock },
          ]}
          colors={["#10b981", "#e2e8f0"]}
          emptyMessage="No finished products yet."
          hrefFor={() => "/manufacturing/finished-goods"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Material shortages */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <AlertTriangle className="size-4 text-amber-500" /> Plans needing procurement
            </CardTitle>
            <Link href="/manufacturing/material-planning/runs" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {d.shortages.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                No material shortages — everything is buildable.
              </p>
            ) : (
              <ul className="divide-y text-sm">
                {d.shortages.map((s) => (
                  <li key={s.id} className="flex items-center justify-between py-2">
                    <Link href={`/manufacturing/material-planning/runs/${s.id}`} className="min-w-0 flex-1 truncate hover:underline">
                      <span className="font-medium">{s.label}</span>
                      <span className="ml-2 font-mono text-xs text-muted-foreground">{s.code}</span>
                    </Link>
                    <span className="ml-3 shrink-0 tabular-nums text-amber-700 dark:text-amber-400">
                      {fmtMoney(s.value)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Build requests + finished goods */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <ClipboardList className="size-4" /> Build requests &amp; finished goods
            </CardTitle>
            <Link href="/manufacturing/build-requests" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border p-2">
                <p className="text-lg font-bold tabular-nums">{d.buildRequests.total}</p>
                <p className="text-[11px] text-muted-foreground">Build requests</p>
              </div>
              <div className="rounded-lg border p-2">
                <p className="text-lg font-bold tabular-nums">{fmtQty(d.buildRequests.unitsToBuild)}</p>
                <p className="text-[11px] text-muted-foreground">Units to build</p>
              </div>
              <div className="rounded-lg border p-2">
                <p className="text-lg font-bold tabular-nums text-amber-600">{d.buildRequests.awaiting}</p>
                <p className="text-[11px] text-muted-foreground">Awaiting</p>
              </div>
            </div>
            {d.finishedGoods.top.length > 0 && (
              <ul className="divide-y text-sm">
                {d.finishedGoods.top.map((p) => (
                  <li key={p.itemId} className="flex items-center justify-between py-2">
                    <Link href={`/stock/items/${p.itemId}`} className="min-w-0 flex-1 truncate hover:underline">
                      {p.name}
                    </Link>
                    <span className="ml-3 shrink-0 tabular-nums text-emerald-600">{fmtQty(p.available)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
