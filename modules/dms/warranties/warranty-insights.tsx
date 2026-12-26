"use client";

import {
  FileText,
  IndianRupee,
  CircleCheck,
  CircleX,
  Calculator,
  FolderOpen,
  BatteryCharging,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  type LucideIcon,
} from "lucide-react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { TrendChart } from "@/components/analytics/trend-chart";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { HBarChart } from "@/components/analytics/h-bar-chart";
import { fmtMoney, fmtMoneyShort } from "@/lib/format";
import type { WarrantyInsights as Insights } from "./schema";
import { useWarrantyInsights } from "./queries";

const STATUS_COLORS = ["#10b981", "#ef4444", "#f59e0b", "#94a3b8"]; // approved/rejected/pending/review
const SOH_COLORS = ["#10b981", "#84cc16", "#f59e0b", "#ef4444"]; // ≥90 / 80-89 / 70-79 / <70

function pctDelta(series: { value: number }[]): number | null {
  const last = series.at(-1)?.value ?? 0;
  const prev = series.at(-2)?.value ?? 0;
  if (!prev) return null;
  return Math.round(((last - prev) / prev) * 1000) / 10;
}

export function WarrantyInsights() {
  const { data, isLoading } = useWarrantyInsights();

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-[92px] w-full" />
          ))}
        </div>
        <Skeleton className="h-9 w-full max-w-2xl" />
        <div className="grid gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[280px] w-full" />
          ))}
        </div>
      </div>
    );
  }

  const claimsDelta = pctDelta(data.claimCountMonthly);
  const costDelta = pctDelta(data.costMonthly);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={FileText} tone="text-blue-600 bg-blue-50 dark:bg-blue-500/10" label="Total Claims" value={data.totalClaims.toLocaleString("en-IN")} delta={claimsDelta} />
        <Kpi icon={IndianRupee} tone="text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10" label="Total Warranty Cost" value={fmtMoney(data.totalCost)} delta={costDelta} />
        <Kpi icon={CircleCheck} tone="text-violet-600 bg-violet-50 dark:bg-violet-500/10" label="Claim Approval Rate" value={`${data.approvalRate}%`} sub="of decided claims" />
        <Kpi icon={CircleX} tone="text-rose-600 bg-rose-50 dark:bg-rose-500/10" label="Rejection Rate" value={`${data.rejectionRate}%`} sub="of decided claims" />
        <Kpi icon={Calculator} tone="text-amber-600 bg-amber-50 dark:bg-amber-500/10" label="Avg. Claim Amount" value={fmtMoney(data.avgClaimValue)} sub="per claim" />
        <Kpi icon={FolderOpen} tone="text-blue-600 bg-blue-50 dark:bg-blue-500/10" label="Open Claims" value={data.openClaims.toLocaleString("en-IN")} sub="awaiting decision" />
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="claims">Claims Analysis</TabsTrigger>
          <TabsTrigger value="faults">Fault Code Analysis</TabsTrigger>
          <TabsTrigger value="dealer">Dealer &amp; Model Performance</TabsTrigger>
          <TabsTrigger value="battery">Battery Health &amp; Fleet</TabsTrigger>
          <TabsTrigger value="forecast">Cost Forecasting</TabsTrigger>
        </TabsList>

        {/* ---- Overview ---- */}
        <TabsContent value="overview" className="mt-4 space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <TrendChart title="Claim Frequency Over Time" data={data.claimCountMonthly} />
            <CategoryBarChart title="Claims by Status" data={data.claimStatus} colors={STATUS_COLORS} valueFormatter={(v) => v.toLocaleString("en-IN")} />
            <HBarChart title="Claim Frequency by Model" data={data.claimsByModel} />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <FaultTable rows={data.topFaultCodes} />
            <CategoryBarChart title="Rejection Rate by Reason" data={data.rejectionReasons} emptyMessage="No rejections recorded." />
            <HBarChart title="Claim Frequency by Dealer" data={data.claimsByDealer} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <BatteryReport b={data.battery} />
            <CostForecast f={data.forecast} />
          </div>
        </TabsContent>

        {/* ---- Claims Analysis ---- */}
        <TabsContent value="claims" className="mt-4 space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <CategoryBarChart title="Claims by Status" data={data.claimStatus} colors={STATUS_COLORS} valueFormatter={(v) => v.toLocaleString("en-IN")} />
            <CategoryBarChart title="Rejection Rate by Reason" data={data.rejectionReasons} emptyMessage="No rejections recorded." />
            <CategoryBarChart title="Claims by Component" data={data.claimsByComponent} />
          </div>
          <TrendChart title="Claim Frequency Over Time" data={data.claimCountMonthly} height={240} />
        </TabsContent>

        {/* ---- Fault Code Analysis ---- */}
        <TabsContent value="faults" className="mt-4 space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <FaultTable rows={data.topFaultCodes} full />
            </div>
            <CategoryBarChart title="Claims by Component" data={data.claimsByComponent} />
          </div>
        </TabsContent>

        {/* ---- Dealer & Model Performance ---- */}
        <TabsContent value="dealer" className="mt-4 space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <HBarChart title="Claim Frequency by Model" data={data.claimsByModel} height={300} />
            <HBarChart title="Claim Frequency by Dealer" data={data.claimsByDealer} height={300} />
          </div>
          <CategoryBarChart title="Claims by Component" data={data.claimsByComponent} />
        </TabsContent>

        {/* ---- Battery Health & Fleet ---- */}
        <TabsContent value="battery" className="mt-4 space-y-4">
          <BatteryReport b={data.battery} full />
        </TabsContent>

        {/* ---- Cost Forecasting ---- */}
        <TabsContent value="forecast" className="mt-4 space-y-4">
          <CostForecast f={data.forecast} full />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Kpi({
  icon: Icon,
  tone,
  label,
  value,
  sub,
  delta,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  value: string;
  sub?: string;
  delta?: number | null;
}) {
  const D = delta == null ? Minus : delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">{label}</p>
          <p className="truncate text-xl font-bold tabular-nums">{value}</p>
          {delta != null ? (
            <p
              className={
                "flex items-center gap-0.5 text-[11px] font-medium tabular-nums " +
                (delta > 0 ? "text-emerald-600" : delta < 0 ? "text-rose-600" : "text-muted-foreground")
              }
            >
              <D className="size-3" />
              {delta > 0 ? "+" : ""}
              {delta}% vs prev. period
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">{sub}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function FaultTable({ rows, full }: { rows: Insights["topFaultCodes"]; full?: boolean }) {
  return (
    <Card className="h-full gap-3">
      <CardHeader>
        <CardTitle className="text-sm font-bold">Top Fault Codes by Claim Count</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {rows.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted-foreground">No fault-coded claims yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y bg-muted/30 text-left text-xs text-muted-foreground">
                <th className="px-4 py-2 font-medium">Fault Code</th>
                <th className="px-3 py-2 font-medium">Description</th>
                <th className="px-3 py-2 text-right font-medium">Claims</th>
                <th className="px-4 py-2 text-right font-medium">% of Claims</th>
              </tr>
            </thead>
            <tbody>
              {(full ? rows : rows.slice(0, 5)).map((f) => (
                <tr key={f.code} className="border-b last:border-0">
                  <td className="px-4 py-2 font-mono text-xs font-medium text-primary">{f.code}</td>
                  <td className="px-3 py-2">{f.description}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{f.value}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">{f.pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}

function BatteryReport({ b, full }: { b: Insights["battery"]; full?: boolean }) {
  const pct = (n: number) => (b.totalVehicles ? `${Math.round((n / b.totalVehicles) * 1000) / 10}%` : "—");
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-bold">
          <BatteryCharging className="size-4 text-emerald-600" />
          Battery Health &amp; Fleet Report (SoH)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile label="Total Vehicles" value={b.totalVehicles.toLocaleString("en-IN")} />
          <Tile label="Avg. SoH" value={`${b.avgSoH}%`} tone="text-emerald-600" />
          <Tile label="Below 80% SoH" value={`${b.below80} (${pct(b.below80)})`} tone="text-amber-600" />
          <Tile label="At Risk (<70%)" value={`${b.atRisk} (${pct(b.atRisk)})`} tone="text-rose-600" />
        </div>
        <CategoryBarChart
          title="SoH Distribution"
          data={b.buckets}
          colors={SOH_COLORS}
          valueFormatter={(v) => v.toLocaleString("en-IN")}
        />
        {full && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-500/30 dark:bg-amber-500/10">
            <p className="font-medium text-amber-800 dark:text-amber-300">
              Estimated warranty liability (at-risk batteries)
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-900 dark:text-amber-200">
              {fmtMoney(b.estimatedLiability)}
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-300/80">
              {b.atRisk} batteries under their SoH threshold × avg. battery claim.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const FORECAST_CONFIG = {
  actual: { label: "Actual Cost", color: "#2563eb" },
  forecast: { label: "Forecasted Cost", color: "#10b981" },
} satisfies ChartConfig;

function CostForecast({ f, full }: { f: Insights["forecast"]; full?: boolean }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-bold">
          <TrendingUp className="size-4 text-primary" />
          Warranty Cost Forecasting
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Projected cost (next 12 months)</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums">{fmtMoney(f.projected12m)}</p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Confidence level</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-600">{f.confidence}%</p>
          </div>
        </div>
        <ChartContainer config={FORECAST_CONFIG} style={{ minHeight: 220 }} className="aspect-auto w-full">
          <LineChart data={f.series} margin={{ left: -4, right: 8, top: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="4 4" strokeOpacity={0.6} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} tickMargin={8} />
            <YAxis tickLine={false} axisLine={false} width={44} fontSize={11} tickFormatter={(v) => fmtMoneyShort(v)} />
            <ChartTooltip content={<ChartTooltipContent formatter={(v) => <span className="font-bold tabular-nums">{fmtMoney(Number(v))}</span>} />} />
            <Line dataKey="actual" type="monotone" stroke="var(--color-actual)" strokeWidth={2.5} dot={{ r: 2.5 }} connectNulls />
            <Line dataKey="forecast" type="monotone" stroke="var(--color-forecast)" strokeWidth={2.5} strokeDasharray="5 5" dot={{ r: 2.5 }} connectNulls />
          </LineChart>
        </ChartContainer>
        <div className="flex gap-4 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-[#2563eb]" /> Actual</span>
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 border-b-2 border-dashed border-[#10b981]" /> Forecast</span>
        </div>
        {full && (
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Key drivers</p>
            <ul className="list-inside list-disc text-sm text-muted-foreground">
              <li>Growing EV fleet population under warranty</li>
              <li>Battery degradation approaching SoH thresholds</li>
              <li>High-voltage component failure trend</li>
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg border bg-muted/30 p-2.5 text-center">
      <p className={`text-lg font-bold tabular-nums ${tone ?? ""}`}>{value}</p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}
