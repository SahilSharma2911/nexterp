"use client";

import Link from "next/link";
import { Cell, Pie, PieChart } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { cn } from "@/lib/utils";
import { ChartEmpty } from "./chart-card";

export type DonutSlice = { name: string; value: number; color?: string; /** Extra line in the legend, e.g. "32% sold". */ note?: string };

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-4)", "var(--chart-3)", "var(--chart-5)", "var(--muted-foreground)"];

// A compact donut for a breakdown (lead sources, target status…) — total in
// the middle, legend with value and share beside it (below it on a phone).
// Anything past `maxSlices` is folded into "Other" so it stays readable.
export function DonutChart({
  data,
  centerLabel = "Total",
  maxSlices = 6,
  valueFormatter,
  hrefFor,
  emptyMessage = "No data in this period.",
  emptyIcon,
}: {
  data: DonutSlice[];
  centerLabel?: string;
  maxSlices?: number;
  valueFormatter?: (v: number) => string;
  hrefFor?: (name: string) => string | null;
  emptyMessage?: string;
  emptyIcon?: React.ElementType;
}) {
  const fmt = (v: number) => (valueFormatter ? valueFormatter(v) : v.toLocaleString("en-IN"));
  const sorted = [...data].filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
  const head = sorted.length > maxSlices ? sorted.slice(0, maxSlices - 1) : sorted;
  const rest = sorted.length > maxSlices ? sorted.slice(maxSlices - 1) : [];
  const rows = [
    ...head,
    ...(rest.length ? [{ name: `Other (${rest.length})`, value: rest.reduce((a, d) => a + d.value, 0), color: "var(--muted-foreground)" } as DonutSlice] : []),
  ].map((d, i) => ({ ...d, fill: d.color ?? COLORS[i % (COLORS.length - 1)] }));
  const total = rows.reduce((a, d) => a + d.value, 0);
  if (total === 0) return <ChartEmpty icon={emptyIcon}>{emptyMessage}</ChartEmpty>;
  const config = Object.fromEntries(rows.map((d) => [d.name, { label: d.name, color: d.fill }]));

  return (
    <div className="@container flex flex-1 flex-col justify-center">
      <div className="flex flex-col items-center gap-5 @sm:flex-row @sm:items-center">
        <div className="relative size-40 shrink-0">
          <ChartContainer config={config} className="aspect-square size-40">
            <PieChart>
              <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="name" />} />
              <Pie
                data={rows}
                dataKey="value"
                nameKey="name"
                innerRadius={52}
                outerRadius={76}
                paddingAngle={rows.length > 1 ? 1.5 : 0}
                startAngle={90}
                endAngle={-270}
                stroke="var(--card)"
                strokeWidth={2}
                isAnimationActive={false}
              >
                {rows.map((d) => <Cell key={d.name} fill={d.fill} />)}
              </Pie>
            </PieChart>
          </ChartContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[11px] text-muted-foreground">{centerLabel}</span>
            <span className="text-xl leading-tight font-bold tabular-nums">{fmt(total)}</span>
          </div>
        </div>
        <ul className="w-full min-w-0 flex-1 space-y-0.5 text-[13px]">
          {rows.map((d) => {
            const href = hrefFor?.(d.name) ?? null;
            const body = (
              <>
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: d.fill }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-foreground/85" title={d.name}>{d.name}</span>
                  {d.note && <span className="block truncate text-[11px] text-muted-foreground">{d.note}</span>}
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="font-semibold">{fmt(d.value)}</span>
                  <span className="ml-1.5 text-xs text-muted-foreground">{Math.round((d.value / total) * 1000) / 10}%</span>
                </span>
              </>
            );
            const cls = cn("flex items-center gap-2 rounded-md px-1.5 py-1.5", href && "transition-colors hover:bg-muted/60");
            return <li key={d.name}>{href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
          })}
        </ul>
      </div>
    </div>
  );
}
