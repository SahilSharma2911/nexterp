"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { CHART_PALETTE } from "@/components/analytics/category-bar-chart";
import { cn } from "@/lib/utils";
import type { FunnelStep } from "./schema";

// Building blocks shared by Network Analytics and Dealer Analytics.

export function Pick({ value, onChange, placeholder, options, label }: {
  value: string; onChange: (v: string) => void; placeholder: string; label: string; options: { value: string; label: string }[];
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select value={value || "all"} onValueChange={(v) => onChange(v === "all" ? "" : v)}>
        <SelectTrigger className="w-44" aria-label={label}><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{placeholder}</SelectItem>
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

export function DateRange({ from, to, onFrom, onTo, id }: { from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void; id: string }) {
  return (
    <>
      <div className="space-y-2"><Label htmlFor={`${id}-from`}>From</Label><Input id={`${id}-from`} type="date" className="w-40" value={from} onChange={(e) => onFrom(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor={`${id}-to`}>To</Label><Input id={`${id}-to`} type="date" className="w-40" value={to} onChange={(e) => onTo(e.target.value)} /></div>
    </>
  );
}

export function Panel({ title, sub, action, children, className, flush }: {
  title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean;
}) {
  return (
    <Card className={cn("gap-0 py-0", className)}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 border-b px-4 py-3">
        <div>
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
        </div>
        {action}
      </CardHeader>
      <CardContent className={cn(flush ? "p-0" : "p-4")}>{children}</CardContent>
    </Card>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>
);

/** Lead → delivery funnel: one bar per step, width = share of all leads. */
export function Funnel({ steps }: { steps: FunnelStep[] }) {
  if (!steps.length || steps[0].count === 0) return <Empty>No leads in this selection.</Empty>;
  return (
    <ol className="space-y-2.5">
      {steps.map((s, i) => {
        const prev = i > 0 ? steps[i - 1].count : null;
        const drop = prev && prev > 0 ? Math.round(((prev - s.count) / prev) * 100) : 0;
        return (
          <li key={s.key} className="grid grid-cols-[9.5rem_1fr_6.5rem] items-center gap-3 text-sm">
            <span className="truncate font-medium text-foreground/85">{s.label}</span>
            <span className="h-6 overflow-hidden rounded-md bg-muted">
              <span className="block h-full rounded-md bg-primary/80" style={{ width: `${Math.max(s.pct, s.count ? 2 : 0)}%` }} />
            </span>
            <span className="text-right tabular-nums">
              <span className="font-semibold">{s.count}</span>
              <span className="ml-1.5 text-xs text-muted-foreground">{s.pct}%</span>
              {i > 0 && drop > 0 && <span className="block text-[11px] text-rose-600">−{drop}% from last step</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Thin share bar for a percentage inside a table cell. */
export function PctBar({ pct, tone = "primary" }: { pct: number; tone?: "primary" | "good" | "warn" }) {
  const color = tone === "good" ? "bg-emerald-500" : tone === "warn" ? "bg-amber-500" : "bg-primary";
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="h-1.5 w-14 overflow-hidden rounded-full bg-muted"><span className={cn("block h-full rounded-full", color)} style={{ width: `${Math.min(100, pct)}%` }} /></span>
      <span className="w-12 text-right tabular-nums">{pct}%</span>
    </span>
  );
}

/** Several counts per month as grouped bars, with the numbers in a table below (colour is never the only cue). */
export function MonthlyBars({ data, series }: {
  data: Record<string, number | string>[];
  series: { key: string; label: string }[];
}) {
  const config = Object.fromEntries(series.map((s, i) => [s.key, { label: s.label, color: CHART_PALETTE[i] }])) satisfies ChartConfig;
  const any = data.some((d) => series.some((s) => Number(d[s.key]) > 0));
  return (
    <div className="space-y-3">
      {any ? (
        <ChartContainer config={config} className="aspect-auto h-56 w-full">
          <BarChart data={data} barGap={2} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="month" tickLine={false} axisLine={false} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
            <ChartTooltip cursor={{ fill: "var(--muted)", opacity: 0.5 }} content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            {series.map((s) => <Bar key={s.key} dataKey={s.key} fill={`var(--color-${s.key})`} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />)}
          </BarChart>
        </ChartContainer>
      ) : (
        <Empty>Nothing in the last six months yet.</Empty>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-muted-foreground">
              <th className="py-1 pr-2 text-left font-medium" />
              {data.map((d) => <th key={String(d.month)} className="px-2 py-1 text-right font-medium">{d.month}</th>)}
            </tr>
          </thead>
          <tbody>
            {series.map((s) => (
              <tr key={s.key} className="border-t">
                <td className="py-1 pr-2 font-medium">{s.label}</td>
                {data.map((d) => <td key={String(d.month)} className="px-2 py-1 text-right tabular-nums">{d[s.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Source (or city / region) → leads, converted, conversion. Compact: sits three to a row. */
export function ConvTable({ rows, label }: { rows: { name: string; leads: number; converted: number; conversionPct: number }[]; label: string }) {
  if (!rows.length) return <Empty>No leads in this selection.</Empty>;
  return (
    <div className="max-h-80 overflow-auto scroll-thin">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-card">
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="px-4 py-2 font-medium">{label}</th>
            <th className="px-2 py-2 text-right font-medium">Leads</th>
            <th className="px-2 py-2 text-right font-medium">Sold</th>
            <th className="py-2 pr-4 pl-2 text-right font-medium">Conv.</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-b last:border-0">
              <td className="max-w-40 truncate px-4 py-2 font-medium" title={r.name}>{r.name}</td>
              <td className="px-2 py-2 text-right tabular-nums">{r.leads}</td>
              <td className="px-2 py-2 text-right tabular-nums">{r.converted}</td>
              <td className="py-2 pr-4 pl-2">
                <span className="flex items-center justify-end gap-2">
                  <span className="hidden h-1.5 w-10 overflow-hidden rounded-full bg-muted 2xl:block"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, r.conversionPct)}%` }} /></span>
                  <span className="tabular-nums">{r.conversionPct}%</span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const TARGET_TONE: Record<string, string> = {
  ACHIEVED: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
  ON_TRACK: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300",
  BEHIND: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
  MISSED: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300",
  NO_TARGET: "border-transparent text-muted-foreground",
};
