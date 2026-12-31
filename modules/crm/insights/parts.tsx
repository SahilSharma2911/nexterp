"use client";

import { RotateCcw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartCard, ChartEmpty } from "@/components/analytics/chart-card";
import { FunnelChart } from "@/components/analytics/funnel-chart";
import { PeriodTabs, daysAgoIso } from "@/components/analytics/period-tabs";
import { cn } from "@/lib/utils";
import type { FunnelStep } from "./schema";

// Building blocks shared by Network Analytics and Dealer Analytics.

/** Compact filter select — the "All …" placeholder names it, so no visible label is needed. */
export function Pick({ value, onChange, placeholder, options, label }: {
  value: string; onChange: (v: string) => void; placeholder: string; label: string; options: { value: string; label: string }[];
}) {
  return (
    <Select value={value || "all"} onValueChange={(v) => onChange(v === "all" ? "" : v)}>
      <SelectTrigger size="sm" className="w-full min-w-0 data-[size=sm]:h-8 sm:w-44" aria-label={label}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{placeholder}</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function DateRange({ from, to, onFrom, onTo, id }: { from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void; id: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Label htmlFor={`${id}-from`} className="text-xs text-muted-foreground">From</Label>
      <Input id={`${id}-from`} type="date" className="h-8 w-38" value={from} onChange={(e) => onFrom(e.target.value)} />
      <Label htmlFor={`${id}-to`} className="text-xs text-muted-foreground">To</Label>
      <Input id={`${id}-to`} type="date" className="h-8 w-38" value={to} onChange={(e) => onTo(e.target.value)} />
    </div>
  );
}

// ── period ────────────────────────────────────────────────────────────────

export type Period = "7" | "30" | "90" | "365" | "all" | "custom";
export const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "12 months" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Custom" },
];
/** The from / to dates a period stands for (custom keeps what was typed). */
export function periodDates(p: Period, custom: { from: string; to: string }) {
  if (p === "custom") return custom;
  if (p === "all") return { from: "", to: "" };
  return { from: daysAgoIso(Number(p)), to: "" };
}
/** "vs prev. 30 days" — the wording under a KPI's change pill. */
export function deltaLabel(p: Period) {
  if (p === "custom") return "vs previous period";
  if (p === "365") return "vs previous 12 months";
  return `vs previous ${p} days`;
}

/**
 * The filter bar on top of an analytics screen: period switch on the left,
 * the dropdowns on the right, custom dates on their own row when picked.
 */
export function FilterBar({
  period, onPeriod, custom, onCustom, children, onClear, id,
}: {
  period: Period;
  onPeriod: (p: Period) => void;
  custom: { from: string; to: string };
  onCustom: (v: { from: string; to: string }) => void;
  children?: React.ReactNode;
  onClear?: () => void;
  id: string;
}) {
  return (
    <Card className="gap-3 px-3 py-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <PeriodTabs value={period} onChange={(v) => onPeriod(v as Period)} options={PERIOD_OPTIONS} className="self-start lg:self-auto" />
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center lg:justify-end">
          {children}
          {onClear && (
            <Button variant="ghost" size="sm" className="h-8 text-muted-foreground" onClick={onClear}>
              <RotateCcw className="size-3.5" /> Reset
            </Button>
          )}
        </div>
      </div>
      {period === "custom" && (
        <div className="border-t pt-3">
          <DateRange id={id} from={custom.from} to={custom.to} onFrom={(v) => onCustom({ ...custom, from: v })} onTo={(v) => onCustom({ ...custom, to: v })} />
        </div>
      )}
    </Card>
  );
}

// ── cards ─────────────────────────────────────────────────────────────────

/** Analytics card: title, short subtitle, optional action. */
export function Panel({ title, sub, action, children, className, flush }: {
  title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean;
}) {
  return <ChartCard title={title} sub={sub} action={action} flush={flush} className={className}>{children}</ChartCard>;
}

export const Empty = ({ children, icon }: { children: React.ReactNode; icon?: React.ElementType }) => (
  <ChartEmpty icon={icon}>{children}</ChartEmpty>
);

/** Lead → delivery funnel. */
export function Funnel({ steps }: { steps: FunnelStep[] }) {
  return <FunnelChart steps={steps} emptyMessage="No leads in this selection." />;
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

/** Horizontal bars for counts by stage (open bookings, tickets…), largest share shown in full width. */
export function StageBars({ rows, empty }: { rows: { key: string; label: string; count: number }[]; empty: string }) {
  const total = rows.reduce((a, r) => a + r.count, 0);
  if (!total) return <ChartEmpty>{empty}</ChartEmpty>;
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className={cn(r.count === 0 && "opacity-55")}>
          <div className="flex items-baseline justify-between gap-2 text-[13px]">
            <span className="min-w-0 truncate text-foreground/85">{r.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">{r.count}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Table header cell style shared by the analytics tables. */
export const TH = "px-3 py-2.5 text-xs font-medium text-muted-foreground whitespace-nowrap";

export const TARGET_TONE: Record<string, string> = {
  ACHIEVED: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
  ON_TRACK: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300",
  BEHIND: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
  MISSED: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300",
  NO_TARGET: "border-transparent text-muted-foreground",
};
