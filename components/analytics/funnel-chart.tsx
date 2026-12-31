"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { ChartEmpty } from "./chart-card";

export type FunnelChartStep = { key: string; label: string; count: number };

// Lead → test drive → booking → delivery as a centred funnel: each bar's width
// is its share of the first step, and the gap between two steps says how many
// moved on. One hue, stepping lighter, so it reads in light and dark themes.
export function FunnelChart({
  steps,
  hrefFor,
  emptyMessage = "No leads in this period.",
  emptyIcon,
  compact,
}: {
  steps: FunnelChartStep[];
  hrefFor?: (key: string) => string | null;
  emptyMessage?: string;
  emptyIcon?: React.ElementType;
  /** Tighter rows for a narrow card. */
  compact?: boolean;
}) {
  const top = steps[0]?.count ?? 0;
  if (!steps.length || top === 0) return <ChartEmpty icon={emptyIcon}>{emptyMessage}</ChartEmpty>;
  const last = steps.at(-1)!;
  const share = (n: number) => (top ? (n / top) * 100 : 0);
  const fmtPct = (n: number) => `${Math.round(n * 10) / 10}%`;

  return (
    <div className="flex flex-1 flex-col">
      <ol className="flex-1">
        {steps.map((s, i) => {
          const prev = i > 0 ? steps[i - 1] : null;
          const moved = prev && prev.count > 0 ? (s.count / prev.count) * 100 : null;
          const width = Math.max(share(s.count), s.count ? 4 : 0);
          const href = hrefFor?.(s.key) ?? null;
          const body = (
            <>
              <div className="flex items-baseline justify-between gap-2 text-[13px]">
                <span className="min-w-0 truncate font-medium text-foreground/85">{s.label}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-semibold">{s.count.toLocaleString("en-IN")}</span>
                  <span className="ml-1.5 text-xs text-muted-foreground">{i === 0 ? "100%" : fmtPct(share(s.count))}</span>
                </span>
              </div>
              <div className={cn("mt-1.5 flex justify-center rounded-md bg-muted/60", compact ? "h-5" : "h-7")}>
                <div
                  className="h-full rounded-md bg-primary transition-[width] duration-500"
                  style={{ width: `${width}%`, opacity: 1 - (i / Math.max(steps.length - 1, 1)) * 0.5 }}
                />
              </div>
            </>
          );
          return (
            <li key={s.key}>
              {prev && (
                <p className={cn("flex items-center justify-center gap-1 text-[11px] text-muted-foreground", compact ? "py-0.5" : "py-1")}>
                  <ChevronDown className="size-3" />
                  {moved == null ? "—" : `${fmtPct(moved)} moved on`}
                </p>
              )}
              {href ? (
                <Link href={href} className="-mx-1.5 block rounded-lg px-1.5 py-1 transition-colors hover:bg-muted/50">{body}</Link>
              ) : (
                <div className="py-1">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 flex items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
        <span>{steps[0].label} → {last.label}</span>
        <span className="font-semibold text-foreground tabular-nums">{fmtPct(share(last.count))}</span>
      </p>
    </div>
  );
}
