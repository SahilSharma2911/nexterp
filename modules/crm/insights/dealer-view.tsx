"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlarmClock, Car, CheckCircle2, ClipboardList, LifeBuoy, Megaphone, Star, Truck, Users, CalendarClock, UserRound } from "lucide-react";
import { api } from "@/lib/axios";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, pctChange, type StatItem } from "@/components/analytics/stat-cards";
import { ChartCard } from "@/components/analytics/chart-card";
import { TrendAreaChart } from "@/components/analytics/trend-area-chart";
import { DonutChart } from "@/components/analytics/donut-chart";
import { RankBadge } from "@/components/analytics/leaderboard";
import { TARGET_STATUS_LABELS, type TargetStatus } from "@/lib/crm-targets";
import { errMsg } from "@/modules/crm/use-crm-me";
import { Empty, FilterBar, Funnel, PctBar, Pick, StageBars, TARGET_TONE, TH, deltaLabel, periodDates, type Period } from "./parts";
import type { DealerAnalytics, TargetMonth } from "./schema";

type Filters = { dealer: string; salesperson: string; source: string; model: string };
const UNIT = { day: "day by day", week: "week by week", month: "month by month" } as const;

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
          <tr className="border-b text-left">
            <th className={cn(TH, "pl-4")}>Month</th>
            <th className={cn(TH, "text-right")}>Leads</th>
            <th className={cn(TH, "text-right")}>Test drives</th>
            <th className={cn(TH, "text-right")}>Bookings</th>
            <th className={cn(TH, "text-right")}>Deliveries</th>
            <th className={cn(TH, "pr-4")}>Against target</th>
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((m) => (
            <tr key={m.period} className="border-b transition-colors last:border-0 hover:bg-muted/40">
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
  const [f, setF] = useState<Filters>({ dealer: initialDealer, salesperson: "", source: "", model: "" });
  const [period, setPeriod] = useState<Period>("30");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const dates = periodDates(period, custom);

  useEffect(() => {
    const p = new URLSearchParams();
    Object.entries({ ...f, ...dates }).forEach(([k, v]) => v && p.set(k, v));
    let alive = true;
    api.get<DealerAnalytics>(`/crm/insights/dealer?${p}`)
      .then(({ data }) => { if (alive) { setD(data); setErr(null); } })
      .catch((e) => alive && setErr(errMsg(e)));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, dates.from, dates.to]);

  if (err && !d) return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">{err}</CardContent></Card>;
  if (!d)
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full rounded-xl" />
        <StatCards loading count={8} />
        <div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-80 rounded-xl lg:col-span-2" /><Skeleton className="h-80 rounded-xl" /></div>
      </div>
    );
  if (!d.dealer) return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">No dealership linked to this login.</CardContent></Card>;

  const set = (k: keyof Filters) => (v: string) => setF((cur) => ({ ...cur, [k]: v, ...(k === "dealer" ? { salesperson: "" } : {}) }));
  const t = d.totals;
  const prev = d.previous;
  const dl = deltaLabel(period);
  const kpis: StatItem[] = [
    { label: "Leads", value: t.leads, icon: Users, color: "blue", href: "/crm/leads", delta: pctChange(t.leads, prev?.leads), deltaLabel: dl },
    { label: "Sold", value: t.converted, icon: CheckCircle2, tone: "positive", sub: `${t.conversionPct}% of leads`, delta: pctChange(t.converted, prev?.converted), deltaLabel: dl },
    { label: "Test drives done", value: t.testDrivesDone, icon: Car, color: "violet", sub: `${t.tdToBookingPct}% went on to book`, href: "/crm/test-drives", delta: pctChange(t.testDrivesDone, prev?.testDrivesDone), deltaLabel: dl },
    { label: "Bookings", value: t.bookings, icon: ClipboardList, color: "teal", sub: `${t.deliveries} delivered`, href: "/crm/bookings", delta: pctChange(t.bookings, prev?.bookings), deltaLabel: dl },
    { label: "Overdue follow-ups", value: t.overdueFollowUps, icon: CalendarClock, tone: t.overdueFollowUps ? "warning" : "default", href: "/crm/follow-ups", sub: "right now" },
    { label: "Open tickets", value: t.openTickets, icon: Truck, color: "orange", sub: `${d.tickets.waiting} waiting on customer`, href: "/crm/complaints" },
    { label: "Tickets past SLA", value: t.ticketsPastSla, icon: AlarmClock, tone: t.ticketsPastSla ? "negative" : "default", href: "/crm/complaints", sub: "right now" },
    { label: "Customer rating", value: t.avgRating != null ? `${t.avgRating} / 5` : "—", icon: Star, color: "amber", sub: `${d.tickets.resolved} ticket${d.tickets.resolved === 1 ? "" : "s"} resolved` },
  ];
  const openBookings = d.bookingsByStage.reduce((a, s) => a + s.count, 0);

  return (
    <div className="space-y-4">
      <FilterBar id="da" period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom}
        onClear={() => { setF((cur) => ({ dealer: cur.dealer, salesperson: "", source: "", model: "" })); setPeriod("30"); setCustom({ from: "", to: "" }); }}>
        {d.options.dealers.length > 0 && (
          <Pick label="Dealer" value={f.dealer || d.dealer.id} onChange={set("dealer")} placeholder="First dealer" options={d.options.dealers.map((x) => ({ value: x.id, label: x.name }))} />
        )}
        {d.options.salespeople.length > 0 && (
          <Pick label="Salesperson" value={f.salesperson} onChange={set("salesperson")} placeholder="Everyone" options={[...d.options.salespeople.map((x) => ({ value: x.id, label: x.name })), { value: "none", label: "Not assigned yet" }]} />
        )}
        <Pick label="Model" value={f.model} onChange={set("model")} placeholder="All models" options={d.options.models.map((x) => ({ value: x, label: x }))} />
        <Pick label="Source" value={f.source} onChange={set("source")} placeholder="All sources" options={d.options.sources.map((x) => ({ value: x, label: x }))} />
      </FilterBar>

      <StatCards items={kpis} count={8} />

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2" title="Leads to deliveries over time" sub={period === "all" ? "Last six months, week by week" : `Across the period, ${UNIT[d.seriesUnit]}`}>
          <TrendAreaChart data={d.series} series={[{ key: "leads", label: "Leads" }, { key: "testDrives", label: "Test drives" }, { key: "bookings", label: "Bookings" }, { key: "deliveries", label: "Deliveries" }]} />
        </ChartCard>
        <ChartCard title="Your funnel" sub="How far this period's leads got">
          <Funnel steps={d.funnel} />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="Open bookings by stage" sub={`${openBookings} booking${openBookings === 1 ? "" : "s"} waiting on the next step`}
          action={<Button asChild variant="outline" size="sm"><Link href="/crm/bookings">Open</Link></Button>}>
          <StageBars rows={d.bookingsByStage} empty="No open bookings." />
        </ChartCard>
        <ChartCard title="Lead sources" sub="Where leads came from, and how many were sold">
          <DonutChart
            centerLabel="Leads"
            emptyIcon={Megaphone}
            emptyMessage="No leads in this selection."
            data={d.bySource.map((x) => ({ name: x.source, value: x.leads, note: `${x.converted} sold · ${x.conversionPct}%` }))}
          />
        </ChartCard>
        <ChartCard title="Support tickets" sub={`${d.tickets.open} open · ${d.tickets.pastSla} past SLA · ${d.tickets.waiting} waiting on customer`}
          action={<Button asChild variant="outline" size="sm"><Link href="/crm/complaints">Open</Link></Button>}>
          {d.tickets.open === 0
            ? <Empty icon={LifeBuoy}>No open tickets.</Empty>
            : <StageBars rows={d.tickets.byStage.map((s) => ({ key: s.stage, label: s.label, count: s.count }))} empty="No open tickets." />}
        </ChartCard>
      </div>

      <ChartCard title="Salesperson leaderboard" sub="Most bookings first" flush>
        {d.salespeople.length === 0 ? <Empty icon={UserRound}>No salespeople yet — add them from Settings.</Empty> : (
          <div className="max-h-[28rem] overflow-auto scroll-thin">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="sticky top-0 z-[1] bg-card">
                <tr className="border-b text-left">
                  <th className={cn(TH, "w-12 pl-4")}>#</th>
                  <th className={TH}>Salesperson</th>
                  <th className={cn(TH, "text-right")}>Leads</th>
                  <th className={cn(TH, "text-right")}>Contacted</th>
                  <th className={cn(TH, "text-right")}>Follow-ups done</th>
                  <th className={cn(TH, "text-right")}>Overdue</th>
                  <th className={cn(TH, "text-right")}>Test drives</th>
                  <th className={cn(TH, "text-right")}>Bookings</th>
                  <th className={cn(TH, "pr-4 text-right")}>Conversion</th>
                </tr>
              </thead>
              <tbody>
                {d.salespeople.map((r, i) => (
                  <tr key={r.id ?? "none"} className="border-b transition-colors last:border-0 hover:bg-muted/40">
                    <td className="py-2.5 pr-3 pl-4">{r.id ? <RankBadge rank={i + 1} /> : null}</td>
                    <td className={cn("px-3 py-2.5 font-medium", !r.id && "text-muted-foreground")}>{r.name}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.leads}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.contacted}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.followUpsDone}</td>
                    <td className={cn("px-3 py-2.5 text-right tabular-nums", r.overdueFollowUps > 0 && "font-semibold text-amber-700 dark:text-amber-300")}>{r.overdueFollowUps}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.testDrives}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{r.bookings}</td>
                    <td className="py-2.5 pr-4 pl-3"><PctBar pct={r.conversionPct} tone={r.conversionPct >= 20 ? "good" : "primary"} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      <ChartCard title="Targets, month by month" sub="Actual / target set by Seeka for each month" flush>
        <TargetTable rows={d.targets} />
      </ChartCard>
    </div>
  );
}
