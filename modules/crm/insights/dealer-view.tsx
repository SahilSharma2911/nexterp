"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlarmClock, Car, CheckCircle2, ClipboardList, Star, Truck, Users, CalendarClock } from "lucide-react";
import { api } from "@/lib/axios";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { TARGET_STATUS_LABELS, type TargetStatus } from "@/lib/crm-targets";
import { errMsg } from "@/modules/crm/use-crm-me";
import { ConvTable, DateRange, Empty, Funnel, Panel, PctBar, Pick, TARGET_TONE } from "./parts";
import type { DealerAnalytics, TargetMonth } from "./schema";

type Filters = { from: string; to: string; dealer: string; salesperson: string; source: string; model: string };

/** "actual / target" — target dimmed, green once reached. */
function VsTarget({ actual, target }: { actual: number; target?: number }) {
  return (
    <span className="tabular-nums">
      <span className={cn("font-semibold", target && actual >= target ? "text-emerald-700 dark:text-emerald-300" : "")}>{actual}</span>
      {target ? <span className="text-muted-foreground"> / {target}</span> : null}
    </span>
  );
}

function TargetTable({ rows }: { rows: TargetMonth[] }) {
  return (
    <div className="overflow-x-auto scroll-thin">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="px-4 py-2 font-medium">Month</th>
            <th className="px-3 py-2 text-right font-medium">Leads</th>
            <th className="px-3 py-2 text-right font-medium">Test drives</th>
            <th className="px-3 py-2 text-right font-medium">Bookings</th>
            <th className="px-3 py-2 text-right font-medium">Deliveries</th>
            <th className="px-4 py-2 font-medium">Against target</th>
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((m) => (
            <tr key={m.period} className="border-b last:border-0">
              <td className="px-4 py-2.5 font-medium">{m.label}</td>
              <td className="px-3 py-2.5 text-right"><VsTarget actual={m.actual.leads} target={m.target?.leads} /></td>
              <td className="px-3 py-2.5 text-right"><VsTarget actual={m.actual.testDrives} target={m.target?.testDrives} /></td>
              <td className="px-3 py-2.5 text-right"><VsTarget actual={m.actual.bookings} target={m.target?.bookings} /></td>
              <td className="px-3 py-2.5 text-right"><VsTarget actual={m.actual.deliveries} target={m.target?.deliveries} /></td>
              <td className="px-4 py-2.5">
                {m.status === "NO_TARGET" ? <span className="text-xs text-muted-foreground">No target set</span> : (
                  <span className="flex items-center gap-2">
                    <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold", TARGET_TONE[m.status])}>{TARGET_STATUS_LABELS[m.status as TargetStatus]}</span>
                    {m.pct != null && <span className="w-24"><PctBar pct={m.pct} tone={m.status === "ACHIEVED" ? "good" : m.status === "BEHIND" || m.status === "MISSED" ? "warn" : "primary"} /></span>}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DealerAnalyticsView({ initialDealer = "" }: { initialDealer?: string }) {
  const [d, setD] = useState<DealerAnalytics | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState<Filters>({ from: "", to: "", dealer: initialDealer, salesperson: "", source: "", model: "" });

  useEffect(() => {
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));
    api.get<DealerAnalytics>(`/crm/insights/dealer?${p}`).then(({ data }) => { setD(data); setErr(null); }).catch((e) => setErr(errMsg(e)));
  }, [f]);

  if (err && !d) return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">{err}</CardContent></Card>;
  if (!d)
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  if (!d.dealer) return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">No dealership linked to this login.</CardContent></Card>;

  const set = (k: keyof Filters) => (v: string) => setF((cur) => ({ ...cur, [k]: v, ...(k === "dealer" ? { salesperson: "" } : {}) }));
  const t = d.totals;
  const kpis: StatItem[] = [
    { label: "Leads", value: t.leads, icon: Users, color: "blue", href: "/crm/leads" },
    { label: "Sold", value: t.converted, icon: CheckCircle2, tone: "positive", sub: `${t.conversionPct}% of leads` },
    { label: "Test drives done", value: t.testDrivesDone, icon: Car, color: "violet", sub: `${t.tdToBookingPct}% went on to book`, href: "/crm/test-drives" },
    { label: "Bookings", value: t.bookings, icon: ClipboardList, color: "teal", sub: `${t.deliveries} delivered`, href: "/crm/bookings" },
    { label: "Overdue follow-ups", value: t.overdueFollowUps, icon: CalendarClock, tone: t.overdueFollowUps ? "warning" : "default", href: "/crm/follow-ups" },
    { label: "Open tickets", value: t.openTickets, icon: Truck, color: "orange", sub: `${d.tickets.waiting} waiting on customer`, href: "/crm/complaints" },
    { label: "Tickets past SLA", value: t.ticketsPastSla, icon: AlarmClock, tone: t.ticketsPastSla ? "negative" : "default", href: "/crm/complaints" },
    { label: "Customer rating", value: t.avgRating != null ? `${t.avgRating} / 5` : "—", icon: Star, color: "amber", sub: `${d.tickets.resolved} ticket${d.tickets.resolved === 1 ? "" : "s"} resolved` },
  ];
  const openBookings = d.bookingsByStage.reduce((a, s) => a + s.count, 0);
  const maxStage = Math.max(1, ...d.bookingsByStage.map((s) => s.count));

  return (
    <div className="space-y-4">
      <Card className="py-4">
        <CardContent className="flex flex-wrap items-end gap-3 px-4">
          {d.options.dealers.length > 0 && (
            <Pick label="Dealer" value={f.dealer || d.dealer.id} onChange={set("dealer")} placeholder="First dealer" options={d.options.dealers.map((x) => ({ value: x.id, label: x.name }))} />
          )}
          <DateRange id="da" from={f.from} to={f.to} onFrom={set("from")} onTo={set("to")} />
          {d.options.salespeople.length > 0 && (
            <Pick label="Salesperson" value={f.salesperson} onChange={set("salesperson")} placeholder="Everyone" options={[...d.options.salespeople.map((x) => ({ value: x.id, label: x.name })), { value: "none", label: "Not assigned yet" }]} />
          )}
          <Pick label="Model" value={f.model} onChange={set("model")} placeholder="All models" options={d.options.models.map((x) => ({ value: x, label: x }))} />
          <Pick label="Source" value={f.source} onChange={set("source")} placeholder="All sources" options={d.options.sources.map((x) => ({ value: x, label: x }))} />
          <Button variant="ghost" size="sm" onClick={() => setF((cur) => ({ from: "", to: "", dealer: cur.dealer, salesperson: "", source: "", model: "" }))}>Clear</Button>
        </CardContent>
      </Card>

      <StatCards items={kpis} count={8} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Your funnel" sub="Leads in this selection and how far each one got">
          <Funnel steps={d.funnel} />
        </Panel>
        <Panel title="Open bookings by stage" sub={`${openBookings} booking${openBookings === 1 ? "" : "s"} waiting on the next step`}
          action={<Button asChild variant="outline" size="sm"><Link href="/crm/bookings">Open bookings</Link></Button>}>
          {openBookings === 0 ? <Empty>No open bookings.</Empty> : (
            <ul className="space-y-2.5">
              {d.bookingsByStage.map((s) => (
                <li key={s.key} className="grid grid-cols-[9.5rem_1fr_2.5rem] items-center gap-3 text-sm">
                  <span className="truncate font-medium text-foreground/85">{s.label}</span>
                  <span className="h-5 overflow-hidden rounded-md bg-muted"><span className="block h-full rounded-md bg-primary/80" style={{ width: `${(s.count / maxStage) * 100}%` }} /></span>
                  <span className="text-right font-semibold tabular-nums">{s.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Targets, month by month" sub="Actual / target set by Seeka for each month" flush>
        <TargetTable rows={d.targets} />
      </Panel>

      <Panel title="Salesperson leaderboard" sub="Most bookings first" flush>
        {d.salespeople.length === 0 ? <Empty>No salespeople yet — add them from Settings.</Empty> : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">#</th>
                  <th className="px-4 py-2 font-medium">Salesperson</th>
                  <th className="px-3 py-2 text-right font-medium">Leads</th>
                  <th className="px-3 py-2 text-right font-medium">Contacted</th>
                  <th className="px-3 py-2 text-right font-medium">Follow-ups done</th>
                  <th className="px-3 py-2 text-right font-medium">Overdue</th>
                  <th className="px-3 py-2 text-right font-medium">Test drives</th>
                  <th className="px-3 py-2 text-right font-medium">Bookings</th>
                  <th className="px-4 py-2 text-right font-medium">Conversion</th>
                </tr>
              </thead>
              <tbody>
                {d.salespeople.map((r, i) => (
                  <tr key={r.id ?? "none"} className="border-b last:border-0">
                    <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{r.id ? i + 1 : ""}</td>
                    <td className={cn("px-4 py-2.5 font-medium", !r.id && "text-muted-foreground")}>{r.name}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.leads}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.contacted}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.followUpsDone}</td>
                    <td className={cn("px-3 py-2.5 text-right tabular-nums", r.overdueFollowUps > 0 && "font-semibold text-amber-700")}>{r.overdueFollowUps}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.testDrives}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{r.bookings}</td>
                    <td className="px-4 py-2.5"><PctBar pct={r.conversionPct} tone={r.conversionPct >= 20 ? "good" : "primary"} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Lead sources" sub="Which channels turn into sales" flush>
          <ConvTable label="Source" rows={d.bySource.map((x) => ({ ...x, name: x.source }))} />
        </Panel>
        <Panel title="Support tickets" sub={`${d.tickets.open} open · ${d.tickets.pastSla} past SLA · ${d.tickets.waiting} waiting on customer`}
          action={<Button asChild variant="outline" size="sm"><Link href="/crm/complaints">Open tickets</Link></Button>}>
          {d.tickets.open === 0 ? <Empty>No open tickets.</Empty> : (
            <ul className="divide-y text-sm">
              {d.tickets.byStage.map((s) => (
                <li key={s.stage} className="flex items-center justify-between py-2">
                  <span className="text-foreground/85">{s.label}</span>
                  <span className="font-semibold tabular-nums">{s.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
