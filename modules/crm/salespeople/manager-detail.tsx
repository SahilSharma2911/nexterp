"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlarmClock, Building2, CalendarCheck, Car, ClipboardList, Flag, Inbox, PackageCheck, Target, Users } from "lucide-react";
import { api } from "@/lib/axios";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { BackLink } from "@/components/back-link";
import { PeriodPicker, periodLabel } from "@/components/period-picker";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { errMsg } from "@/modules/crm/use-crm-me";
import { InitialsAvatar, openRow, timeAgo } from "@/modules/crm/ui";
import { ManagerTargetPanel } from "./manager-target-panel";
import { ManagerActivityFeed, ManagerTrend, type TrendRow } from "./manager-activity";
import type { ManagerProgress } from "./manager-target-schema";

type Status = "ACHIEVED" | "ON_TRACK" | "BEHIND" | "MISSED" | "NO_TARGET";
type Totals = { leads: number; testDrives: number; bookings: number; deliveries: number };
type Detail = {
  period: string;
  person: { id: string; name: string; email: string; active: boolean; since: string; lastActivityAt?: string | null };
  managerTarget?: ManagerProgress;
  trend?: TrendRow[];
  canSetManagerTarget?: boolean;
  totals: Totals & { dealers: number; target: Totals; onTarget?: Totals; achievement: number | null; behind: number; noTarget: number };
  dealers: {
    id: string; name: string; code: string; city: string | null; state: string | null;
    leads: number; testDrives: number; bookings: number; deliveries: number; open: number; overdueFollowUps: number; waiting: number;
    target: Totals | null; progress: { status: Status; pct: number | null };
  }[];
  tasks: { kind: "REQUEST" | "SET_TARGET" | "BEHIND" | "WAITING" | "UNASSIGNED"; id: string; title: string; detail: string; href: string; at: string | null }[];
};

const STATUS: Record<Status, { label: string; tone: string; bar: string }> = {
  ACHIEVED: { label: "Achieved", tone: "border-emerald-200 bg-emerald-50 text-emerald-700", bar: "bg-emerald-500" },
  ON_TRACK: { label: "On track", tone: "border-blue-200 bg-blue-50 text-blue-700", bar: "bg-primary" },
  BEHIND: { label: "Behind", tone: "border-amber-200 bg-amber-50 text-amber-700", bar: "bg-amber-500" },
  MISSED: { label: "Missed", tone: "border-rose-200 bg-rose-50 text-rose-700", bar: "bg-rose-500" },
  NO_TARGET: { label: "No target", tone: "", bar: "bg-muted" },
};
const TASK: Record<Detail["tasks"][number]["kind"], { label: string; icon: React.ElementType; tint: string }> = {
  REQUEST: { label: "Request", icon: Inbox, tint: "bg-blue-50 text-blue-600" },
  SET_TARGET: { label: "Target", icon: Flag, tint: "bg-violet-50 text-violet-600" },
  BEHIND: { label: "Behind", icon: AlarmClock, tint: "bg-amber-50 text-amber-600" },
  WAITING: { label: "Lead", icon: ClipboardList, tint: "bg-rose-50 text-rose-600" },
  UNASSIGNED: { label: "Leads", icon: Users, tint: "bg-cyan-50 text-cyan-600" },
};
const vs = (a: number, t?: number | null) => (t ? <><b>{a}</b><span className="text-muted-foreground"> / {t}</span></> : <b>{a}</b>);

export function ManagerDetailView({ id }: { id: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const period = sp.get("period") ?? "";
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.get<Detail>(`/crm/sales-managers/${id}${period ? `?period=${period}` : ""}`)
      .then(({ data }) => alive && setD(data))
      .catch((e) => alive && setError(errMsg(e, "Sales manager not found")));
    return () => { alive = false; };
  }, [id, period]);

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!d) return <Skeleton className="h-96 w-full" />;
  const t = d.totals;
  // Older responses (e.g. a page left open across an update) may lack onTarget.
  const on = t.onTarget ?? { leads: 0, testDrives: 0, bookings: 0, deliveries: 0 };
  const kpis: StatItem[] = [
    { label: "Dealers", value: t.dealers, icon: Building2, color: "blue", sub: t.noTarget ? `${t.noTarget} without a target` : "all have targets" },
    // Total across all their dealers; vs-target only counts dealers that have one.
    { label: "Leads", value: t.leads, icon: Users, color: "violet", sub: t.target.leads ? `${on.leads} / ${t.target.leads} of target` : "no target" },
    { label: "Test drives", value: t.testDrives, icon: Car, color: "teal", sub: t.target.testDrives ? `${on.testDrives} / ${t.target.testDrives} of target` : "no target" },
    { label: "Bookings", value: t.bookings, icon: CalendarCheck, color: "green", sub: t.achievement != null ? `${on.bookings} / ${t.target.bookings} · ${t.achievement}% of target` : "no target" },
    { label: "Deliveries", value: t.deliveries, icon: PackageCheck, color: "amber", sub: t.target.deliveries ? `${on.deliveries} / ${t.target.deliveries} of target` : "no target" },
    { label: "Dealers behind", value: t.behind, icon: Target, tone: t.behind ? "warning" : "default" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackLink fallbackHref="/crm/salespeople" fallbackLabel="Salespeople" />
        <PeriodPicker value={d.period} onChange={(v) => v && router.replace(`${pathname}?period=${v}`, { scroll: false })} placeholder="Pick a period" />
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 pt-1">
          <InitialsAvatar name={d.person.name} className="size-14 text-base" />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              {d.person.name}
              <Badge variant="outline" className={d.person.active ? "border-emerald-200 bg-emerald-50 text-emerald-700" : ""}>{d.person.active ? "Active" : "Disabled"}</Badge>
            </p>
            <p className="text-sm text-muted-foreground">Seeka Sales Manager · {d.person.email}</p>
          </div>
          <div className="text-sm text-muted-foreground sm:text-right">
            <p>Login since {fmtDateTime(d.person.since).split(",")[0]}</p>
            <p>Last active {d.person.lastActivityAt ? timeAgo(d.person.lastActivityAt) : "— no activity yet"}</p>
          </div>
        </CardContent>
      </Card>

      {d.managerTarget && (
        <ManagerTargetPanel
          progress={d.managerTarget}
          title={d.canSetManagerTarget ? "Target from central" : "My target from central"}
          editHref={d.canSetManagerTarget ? `/crm/salespeople/manager/${d.person.id}/target?period=${d.period.slice(0, 4)}-${d.period.length >= 7 ? d.period.slice(5, 7) : "12"}` : null}
          note={d.canSetManagerTarget ? undefined : "Central hasn't set your target for this month yet."}
        />
      )}

      <StatCards items={kpis} count={6} className="lg:grid-cols-6" />

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_380px]">
        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-3"><CardTitle className="text-sm">Dealer progress · {periodLabel(d.period)}</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto p-0">
            {d.dealers.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">No dealers yet — put them on dealers in Dealer Performance → Seeka sales manager.</p>
            ) : (
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b bg-muted/60 text-left text-[12.5px] text-foreground/75">
                    <th className="p-3 font-semibold">Dealer</th>
                    <th className="p-3 font-semibold">Target</th>
                    <th className="p-3 text-right font-semibold">Leads</th>
                    <th className="p-3 text-right font-semibold">Test drives</th>
                    <th className="p-3 text-right font-semibold">Bookings</th>
                    <th className="p-3 text-right font-semibold">Deliveries</th>
                    <th className="p-3 text-right font-semibold">Overdue</th>
                    <th className="p-3 text-right font-semibold">Waiting</th>
                  </tr>
                </thead>
                <tbody>
                  {d.dealers.map((r) => (
                    <tr key={r.id} onClick={openRow(router.push, `/crm/dealer-analytics?dealer=${r.id}`)} className="cursor-pointer border-b transition-colors last:border-0 hover:bg-accent">
                      <td className="p-3">
                        <span className="block font-semibold">{r.name}</span>
                        <span className="text-xs text-muted-foreground">{r.code}{r.city ? ` · ${r.city}` : ""}</span>
                      </td>
                      <td className="p-3">
                        <span className="flex items-center gap-2">
                          <Badge variant="outline" className={STATUS[r.progress.status].tone}>{STATUS[r.progress.status].label}</Badge>
                          {r.progress.pct != null && <span className="text-xs tabular-nums">{r.progress.pct}%</span>}
                        </span>
                        {r.target && (
                          <span className="mt-1 block h-1.5 w-28 rounded-full bg-muted">
                            <span className={cn("block h-1.5 rounded-full", STATUS[r.progress.status].bar)} style={{ width: `${Math.min(r.progress.pct ?? 0, 100)}%` }} />
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right tabular-nums">{vs(r.leads, r.target?.leads)}</td>
                      <td className="p-3 text-right tabular-nums">{vs(r.testDrives, r.target?.testDrives)}</td>
                      <td className="p-3 text-right tabular-nums">{vs(r.bookings, r.target?.bookings)}</td>
                      <td className="p-3 text-right tabular-nums">{vs(r.deliveries, r.target?.deliveries)}</td>
                      <td className={`p-3 text-right tabular-nums ${r.overdueFollowUps ? "font-semibold text-rose-600" : ""}`}>{r.overdueFollowUps}</td>
                      <td className={`p-3 text-right tabular-nums ${r.waiting ? "font-semibold text-amber-600" : ""}`}>{r.waiting}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card className="gap-0 py-0">
          <CardHeader className="flex flex-row items-center justify-between border-b py-3">
            <CardTitle className="text-sm">Tasks</CardTitle>
            <span className="text-xs text-muted-foreground">{d.tasks.length} open</span>
          </CardHeader>
          <CardContent className="p-0">
            {d.tasks.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">Nothing waiting — all caught up.</p>
            ) : (
              <ul className="divide-y">
                {d.tasks.map((x) => {
                  const k = TASK[x.kind];
                  const Icon = k.icon;
                  return (
                    <li key={x.id}>
                      <Link href={x.href} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-accent">
                        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", k.tint)}><Icon className="size-4" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{x.title}</span>
                          <span className="block text-xs text-muted-foreground">{x.detail}{x.at ? ` · ${fmtDateTime(x.at)}` : ""}</span>
                        </span>
                        <Badge variant="outline" className="shrink-0 text-[10.5px]">{k.label}</Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
              To give them a task, raise a request to them in <Link href="/approvals" className="text-primary hover:underline">Requests</Link> (Other request → pick the person).
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        {d.trend && <ManagerTrend rows={d.trend} />}
        <ManagerActivityFeed id={d.person.id} />
      </div>
    </div>
  );
}
