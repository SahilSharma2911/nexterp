"use client";

import Link from "next/link";
import { Pencil, Target } from "lucide-react";
import { fmtMoneyShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  METRIC_LABELS,
  type ManagerMetric,
  type ManagerProgress,
  type ManagerTargetStatus,
} from "./manager-target-schema";

// The month's target central set for a Seeka sales manager, and how far along
// their dealers are. Read-only for the manager; central gets an edit link.

export const MANAGER_STATUS: Record<ManagerTargetStatus, { label: string; tone: string; bar: string }> = {
  ACHIEVED: { label: "Achieved", tone: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300", bar: "bg-emerald-500" },
  ON_TRACK: { label: "On track", tone: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300", bar: "bg-primary" },
  BEHIND: { label: "Behind", tone: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300", bar: "bg-amber-500" },
  MISSED: { label: "Missed", tone: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300", bar: "bg-rose-500" },
  NO_TARGET: { label: "Target not set", tone: "text-muted-foreground", bar: "bg-muted" },
};

export const METRIC_ORDER: ManagerMetric[] = ["leads", "bookings", "deliveries", "bookingValue"];
export const fmtMetric = (k: ManagerMetric, v: number | null | undefined) =>
  v == null ? "—" : k === "bookingValue" ? fmtMoneyShort(v) : v.toLocaleString("en-IN");

export function ProgressBar({ pct, status, className }: { pct: number | null; status: ManagerTargetStatus; className?: string }) {
  return (
    <span className={cn("block h-1.5 overflow-hidden rounded-full bg-muted", className)}>
      <span className={cn("block h-full rounded-full", MANAGER_STATUS[status].bar)} style={{ width: `${Math.min(pct ?? 0, 100)}%` }} />
    </span>
  );
}

export function StatusBadge({ status }: { status: ManagerTargetStatus }) {
  return <Badge variant="outline" className={MANAGER_STATUS[status].tone}>{MANAGER_STATUS[status].label}</Badge>;
}

export function ManagerTargetPanel({
  progress, editHref, title = "Manager target", note,
}: { progress: ManagerProgress; editHref?: string | null; title?: string; note?: string }) {
  const p = progress;
  const set = p.status !== "NO_TARGET";
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b py-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Target className="size-4 text-muted-foreground" /> {title} · {p.period}
        </CardTitle>
        <span className="flex items-center gap-2">
          <StatusBadge status={p.status} />
          {editHref && (
            <Button asChild size="sm" variant="outline" className="h-7">
              <Link href={editHref}><Pencil className="size-3.5" /> {set ? "Edit target" : "Set target"}</Link>
            </Button>
          )}
        </span>
      </CardHeader>
      <CardContent className="p-4">
        {set && (
          <div className="mb-4 flex items-center gap-3">
            <ProgressBar pct={p.pct} status={p.status} className="h-2 flex-1" />
            <span className="text-sm font-semibold tabular-nums">{p.pct}%</span>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {METRIC_ORDER.map((k) => {
            const m = p.metrics.find((x) => x.key === k);
            return (
              <div key={k} className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">{METRIC_LABELS[k]}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {fmtMetric(k, p.actual[k])}
                  {m && <span className="text-sm font-normal text-muted-foreground"> / {fmtMetric(k, m.target)}</span>}
                </p>
                {m ? (
                  <span className="mt-1.5 flex items-center gap-2">
                    <ProgressBar pct={m.pct} status={m.actual >= m.target ? "ACHIEVED" : p.status === "NO_TARGET" ? "ON_TRACK" : p.status} className="flex-1" />
                    <span className="text-xs tabular-nums text-muted-foreground">{m.pct}%</span>
                  </span>
                ) : (
                  <p className="mt-1.5 text-xs text-muted-foreground">No goal</p>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {set
            ? `Achieved across all their dealers this month${p.setBy ? ` · set by ${p.setBy}` : ""}.`
            : note ?? "No target set for this month yet — numbers show what their dealers did."}
        </p>
      </CardContent>
    </Card>
  );
}
