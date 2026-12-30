"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRightLeft, CalendarClock, Flag, ListChecks, MessageSquare, Shuffle } from "lucide-react";
import { api } from "@/lib/axios";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg } from "@/modules/crm/use-crm-me";
import { ListSkeleton } from "@/modules/crm/ui";
import { MANAGER_STATUS, METRIC_ORDER, ProgressBar, fmtMetric } from "./manager-target-panel";
import type { ManagerActivityItem, ManagerActivityType, ManagerNumbers, ManagerTargetNumbers, ManagerTargetStatus } from "./manager-target-schema";

// ── Month-by-month: manager target vs achieved ──────────────────────────────
export type TrendRow = { period: string; target: ManagerTargetNumbers | null; actual: ManagerNumbers; pct: number | null; status: ManagerTargetStatus };

const monthName = (p: string) => {
  const [y, m] = p.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
};

export function ManagerTrend({ rows }: { rows: TrendRow[] }) {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-3"><CardTitle className="text-sm">Last 6 months · target vs achieved</CardTitle></CardHeader>
      <CardContent className="overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b bg-muted/60 text-left text-[12.5px] text-foreground/75">
              <th className="p-3 font-semibold">Month</th>
              <th className="p-3 text-right font-semibold">Leads</th>
              <th className="p-3 text-right font-semibold">Bookings</th>
              <th className="p-3 text-right font-semibold">Deliveries</th>
              <th className="p-3 text-right font-semibold">Booking value</th>
              <th className="p-3 font-semibold">Achievement</th>
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().map((r) => (
              <tr key={r.period} className="border-b last:border-0">
                <td className="p-3 font-medium">{monthName(r.period)}</td>
                {METRIC_ORDER.map((k) => (
                  <td key={k} className="p-3 text-right tabular-nums">
                    <b>{fmtMetric(k, r.actual[k])}</b>
                    {r.target?.[k] ? <span className="text-muted-foreground"> / {fmtMetric(k, r.target[k])}</span> : null}
                  </td>
                ))}
                <td className="p-3">
                  {r.status === "NO_TARGET" ? (
                    <span className="text-muted-foreground">Target not set</span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <ProgressBar pct={r.pct} status={r.status} className="w-24" />
                      <span className="tabular-nums">{r.pct}%</span>
                      <span className="text-xs text-muted-foreground">{MANAGER_STATUS[r.status].label}</span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

// ── Activity feed ───────────────────────────────────────────────────────────
const KIND: Record<ManagerActivityType, { label: string; icon: React.ElementType; tint: string }> = {
  ASSIGNMENT: { label: "Lead routing", icon: ArrowRightLeft, tint: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300" },
  TARGET: { label: "Dealer target", icon: Flag, tint: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300" },
  ACTIVITY: { label: "Customer contact", icon: MessageSquare, tint: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300" },
  FOLLOW_UP: { label: "Follow-up", icon: CalendarClock, tint: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" },
  STATUS: { label: "Status change", icon: Shuffle, tint: "bg-cyan-50 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-300" },
  OTHER: { label: "Other", icon: ListChecks, tint: "bg-muted text-muted-foreground" },
};

export function ManagerActivityFeed({ id }: { id: string }) {
  const [type, setType] = useState<"ALL" | ManagerActivityType>("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [items, setItems] = useState<ManagerActivityItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const q = new URLSearchParams();
    if (type !== "ALL") q.set("type", type);
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    setItems(null);
    setError(null);
    api.get<{ items: ManagerActivityItem[] }>(`/crm/sales-managers/${id}/activity?${q}`)
      .then(({ data }) => alive && setItems(data.items))
      .catch((e) => alive && (setError(errMsg(e, "Couldn't load activity")), setItems([])));
    return () => { alive = false; };
  }, [id, type, from, to]);

  const filtered = type !== "ALL" || from || to;
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-3"><CardTitle className="text-sm">Activity</CardTitle></CardHeader>
      <div className="flex flex-wrap items-end gap-3 border-b p-3">
        <div className="grid gap-1">
          <Label htmlFor="act-type" className="text-xs">Type</Label>
          <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
            <SelectTrigger id="act-type" className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All activity</SelectItem>
              {(Object.keys(KIND) as ManagerActivityType[]).map((k) => <SelectItem key={k} value={k}>{KIND[k].label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="act-from" className="text-xs">From</Label>
          <Input id="act-from" type="date" className="w-40" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="act-to" className="text-xs">To</Label>
          <Input id="act-to" type="date" className="w-40" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </div>
        {filtered && <Button variant="ghost" size="sm" onClick={() => { setType("ALL"); setFrom(""); setTo(""); }}>Clear</Button>}
      </div>
      <CardContent className="p-0">
        {!items ? <ListSkeleton rows={4} /> : error ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{error}</p>
        ) : items.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{filtered ? "Nothing matches these filters." : "No activity recorded yet."}</p>
        ) : (
          <ul className="max-h-[560px] divide-y overflow-y-auto">
            {items.map((x) => {
              const k = KIND[x.type];
              const Icon = k.icon;
              const body = (
                <>
                  <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", k.tint)}><Icon className="size-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{x.title}</span>
                    <span className="block text-xs text-muted-foreground">{x.detail ? `${x.detail} · ` : ""}{fmtDateTime(x.at)}</span>
                  </span>
                  <Badge variant="outline" className="hidden shrink-0 text-[10.5px] sm:inline-flex">{k.label}</Badge>
                </>
              );
              return (
                <li key={x.id}>
                  {x.href ? (
                    <Link href={x.href} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-accent">{body}</Link>
                  ) : (
                    <div className="flex items-start gap-3 px-4 py-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
