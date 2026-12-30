"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { cn } from "@/lib/utils";
import { ChartEmpty } from "./chart-card";

export type TrendSeries = { key: string; label: string; color?: string };

// Theme chart tokens: defined for light and dark, so lines read on both.
const DEFAULT_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-4)", "var(--chart-3)", "var(--chart-5)"];

// Several counts over time (leads, bookings, deliveries…) as soft areas, with
// a legend that doubles as the period totals. Flat fills — no gradients.
export function TrendAreaChart({
  data,
  series,
  xKey = "label",
  height = 240,
  emptyMessage = "Nothing in this period yet.",
  emptyIcon,
}: {
  data: Record<string, string | number | undefined>[];
  series: TrendSeries[];
  xKey?: string;
  height?: number;
  emptyMessage?: string;
  emptyIcon?: React.ElementType;
}) {
  const colored = series.map((s, i) => ({ ...s, color: s.color ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length] }));
  const config = Object.fromEntries(colored.map((s) => [s.key, { label: s.label, color: s.color }])) satisfies ChartConfig;
  const totals = colored.map((s) => ({ ...s, total: data.reduce((a, d) => a + (Number(d[s.key]) || 0), 0) }));
  const any = totals.some((t) => t.total > 0);
  // Keep x labels readable: show about six of them however many points there are.
  const every = Math.max(0, Math.ceil(data.length / 6) - 1);

  return (
    <div className="flex flex-1 flex-col gap-3">
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        {totals.map((t) => (
          <li key={t.key} className="min-w-0">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="size-2 shrink-0 rounded-full" style={{ background: t.color }} />
              {t.label}
            </span>
            <span className="block pl-3.5 text-lg leading-tight font-bold tabular-nums">{t.total.toLocaleString("en-IN")}</span>
          </li>
        ))}
      </ul>
      {any ? (
        <ChartContainer config={config} className={cn("aspect-auto w-full flex-1")} style={{ minHeight: height }}>
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="4 4" strokeOpacity={0.6} />
            <XAxis dataKey={xKey} tickLine={false} axisLine={false} tickMargin={8} fontSize={11} interval={every} minTickGap={8} />
            <YAxis tickLine={false} axisLine={false} width={36} fontSize={11} allowDecimals={false} />
            <ChartTooltip cursor={{ stroke: "var(--border)", strokeWidth: 1 }} content={<ChartTooltipContent indicator="dot" />} />
            {colored.map((s) => (
              <Area
                key={s.key}
                dataKey={s.key}
                type="monotone"
                stroke={`var(--color-${s.key})`}
                strokeWidth={2}
                fill={`var(--color-${s.key})`}
                fillOpacity={0.08}
                dot={false}
                activeDot={{ r: 4, fill: `var(--color-${s.key})`, stroke: "var(--card)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ChartContainer>
      ) : (
        <ChartEmpty icon={emptyIcon} className="min-h-48">{emptyMessage}</ChartEmpty>
      )}
    </div>
  );
}
