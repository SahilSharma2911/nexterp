"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { ChartEmpty } from "./chart-card";

export type LeaderboardRow = {
  id: string;
  name: string;
  sub?: string;
  /** The headline figure on the right. */
  value: string | number;
  /** Small text under the value, e.g. "of 120 leads". */
  valueSub?: string;
  /** 0–100: fills the progress bar under the name. */
  pct?: number | null;
  href?: string | null;
};

const MEDAL = [
  "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  "bg-slate-200 text-slate-700 dark:bg-slate-500/25 dark:text-slate-200",
  "bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200",
];

/** Ranked list (dealers, salespeople, cities…): rank, name, progress bar, value — rows open their detail. */
export function Leaderboard({
  rows,
  limit,
  barTone = "primary",
  emptyMessage = "Nothing to rank yet.",
  emptyIcon,
}: {
  rows: LeaderboardRow[];
  limit?: number;
  barTone?: "primary" | "good";
  emptyMessage?: string;
  emptyIcon?: React.ElementType;
}) {
  const list = limit ? rows.slice(0, limit) : rows;
  if (!list.length) return <ChartEmpty icon={emptyIcon}>{emptyMessage}</ChartEmpty>;
  return (
    <ol className="divide-y">
      {list.map((r, i) => {
        const body = (
          <>
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                MEDAL[i] ?? "bg-muted text-muted-foreground",
              )}
            >
              {i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[13px] font-medium" title={r.name}>{r.name}</span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{r.value}</span>
              </span>
              {(r.sub || r.valueSub) && (
                <span className="mt-0.5 flex justify-between gap-3 text-[11px] text-muted-foreground">
                  <span className="min-w-0 truncate">{r.sub}</span>
                  <span className="shrink-0 tabular-nums">{r.valueSub}</span>
                </span>
              )}
              {r.pct != null && (
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className={cn("block h-full rounded-full", barTone === "good" ? "bg-emerald-500" : "bg-primary")}
                    style={{ width: `${Math.min(100, Math.max(0, r.pct))}%` }}
                  />
                </span>
              )}
            </span>
            {r.href && <ChevronRight className="size-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-foreground" />}
          </>
        );
        return (
          <li key={r.id}>
            {r.href ? (
              <Link href={r.href} className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/50">{body}</Link>
            ) : (
              <div className="flex items-center gap-3 px-4 py-2.5">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Medal-style rank badge for table rows, matching the leaderboard. */
export function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className={cn(
        "inline-flex size-6 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
        MEDAL[rank - 1] ?? "bg-muted text-muted-foreground",
      )}
    >
      {rank}
    </span>
  );
}
