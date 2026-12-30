"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/axios";
import { InitialsAvatar, ListSkeleton, openRow, timeAgo } from "@/modules/crm/ui";
import { ProgressBar, StatusBadge, fmtMetric } from "./manager-target-panel";
import type { ManagerMetric, ManagerProgress } from "./manager-target-schema";

type Row = {
  id: string; name: string; email: string; active: boolean; dealers: number;
  leads: number; testDrives: number; bookings: number; deliveries: number;
  bookingTarget: number; bookingsOnTarget: number; achievement: number | null; noTarget: number; behind: number; openTasks: number;
  overdueFollowUps?: number; lastActivityAt?: string | null; managerTarget?: ManagerProgress;
};

const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** "actual / target" for one metric of the manager's own target. */
function VsTarget({ p, k }: { p?: ManagerProgress; k: ManagerMetric }) {
  if (!p) return null;
  const t = p.target?.[k];
  return (
    <>
      <b className="font-semibold">{fmtMetric(k, p.actual[k])}</b>
      {t ? <span className="text-muted-foreground"> / {fmtMetric(k, t)}</span> : null}
    </>
  );
}

/** Seeka's sales managers — each with central's target for them, their dealers' month and open work. */
export function ManagersView() {
  const router = useRouter();
  const [period, setPeriod] = useState(thisMonth());
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let alive = true;
    api.get<{ rows: Row[] }>(`/crm/sales-managers?period=${period}`).then(({ data }) => alive && setRows(data.rows)).catch(() => alive && setRows([]));
    return () => { alive = false; };
  }, [period]);

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-center gap-3 border-b p-3">
        <Label htmlFor="sm-month" className="text-sm">Month</Label>
        <Input id="sm-month" type="month" className="w-44" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} />
        <span className="text-xs text-muted-foreground">Achieved = what each manager&apos;s dealers did this month. Put a manager on dealers in Dealer Performance → Seeka sales manager.</span>
      </div>
      <CardContent className="list-scroll p-0">
        {!rows ? <ListSkeleton /> : rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">No Seeka sales managers yet — add one in CRM Settings → Team &amp; logins (role “Seeka Sales Manager”).</p>
        ) : (
          <table className="w-full min-w-[1080px] text-sm">
            <thead>
              <tr className="border-b bg-muted/60 text-left text-[12.5px] text-foreground/75">
                <th className="p-3 font-semibold">Sales manager</th>
                <th className="p-3 text-right font-semibold">Dealers</th>
                <th className="p-3 font-semibold">Target progress</th>
                <th className="p-3 text-right font-semibold">Leads</th>
                <th className="p-3 text-right font-semibold">Bookings</th>
                <th className="p-3 text-right font-semibold">Deliveries</th>
                <th className="p-3 text-right font-semibold">Booking value</th>
                <th className="p-3 text-right font-semibold">Overdue follow-ups</th>
                <th className="p-3 font-semibold">Last active</th>
                <th className="p-3 text-right font-semibold">Open tasks</th>
                <th className="p-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const p = r.managerTarget;
                const href = `/crm/salespeople/manager/${r.id}?period=${period}`;
                return (
                  <tr key={r.id} onClick={openRow(router.push, href)} className="cursor-pointer border-b transition-colors last:border-0 hover:bg-accent">
                    <td className="p-3">
                      <span className="flex items-center gap-2.5">
                        <InitialsAvatar name={r.name} className="size-8" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-2 font-semibold">{r.name}{!r.active && <Badge variant="outline" className="text-[10.5px]">Disabled</Badge>}</span>
                          <span className="block truncate text-xs text-muted-foreground">{r.email}</span>
                        </span>
                      </span>
                    </td>
                    <td className="p-3 text-right tabular-nums">{r.dealers}</td>
                    <td className="p-3">
                      {!p || p.status === "NO_TARGET" ? (
                        <span className="text-muted-foreground">Target not set</span>
                      ) : (
                        <span className="grid gap-1">
                          <span className="flex items-center gap-2">
                            <ProgressBar pct={p.pct} status={p.status} className="w-24" />
                            <span className="font-semibold tabular-nums">{p.pct}%</span>
                          </span>
                          <StatusBadge status={p.status} />
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right tabular-nums">{p ? <VsTarget p={p} k="leads" /> : r.leads}</td>
                    <td className="p-3 text-right tabular-nums">{p ? <VsTarget p={p} k="bookings" /> : r.bookings}</td>
                    <td className="p-3 text-right tabular-nums">{p ? <VsTarget p={p} k="deliveries" /> : r.deliveries}</td>
                    <td className="p-3 text-right tabular-nums">{p ? <VsTarget p={p} k="bookingValue" /> : "—"}</td>
                    <td className={`p-3 text-right tabular-nums ${r.overdueFollowUps ? "font-semibold text-rose-600 dark:text-rose-400" : ""}`}>{r.overdueFollowUps ?? 0}</td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{r.lastActivityAt ? timeAgo(r.lastActivityAt) : "Never"}</td>
                    <td className="p-3 text-right">
                      {r.openTasks ? <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">{r.openTasks}</Badge> : <span className="text-muted-foreground">0</span>}
                    </td>
                    <td className="p-3 text-right">
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/crm/salespeople/manager/${r.id}/target?period=${period}`}>{p && p.status !== "NO_TARGET" ? "Edit target" : "Set target"}</Link>
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
