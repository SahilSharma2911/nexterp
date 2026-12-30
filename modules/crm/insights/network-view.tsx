"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlarmClock, BarChart3, CalendarX2, CheckCircle2, Clock, Landmark, MapPin, Megaphone, Target, Truck, Users } from "lucide-react";
import { api } from "@/lib/axios";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, pctChange, type StatItem } from "@/components/analytics/stat-cards";
import { ChartCard } from "@/components/analytics/chart-card";
import { TrendAreaChart } from "@/components/analytics/trend-area-chart";
import { DonutChart } from "@/components/analytics/donut-chart";
import { Leaderboard, RankBadge } from "@/components/analytics/leaderboard";
import { TARGET_STATUS_LABELS, type TargetStatus } from "@/lib/crm-targets";
import { errMsg } from "@/modules/crm/use-crm-me";
import { Empty, FilterBar, Funnel, PctBar, Pick, TARGET_TONE, TH, deltaLabel, periodDates, type Period } from "./parts";
import type { NetworkAnalytics } from "./schema";

type Filters = { region: string; dealer: string; source: string; model: string };
const EMPTY: Filters = { region: "", dealer: "", source: "", model: "" };
const hours = (h: number | null) => (h == null ? "—" : h < 1 ? `${Math.round(h * 60)} min` : `${h} h`);
const UNIT = { day: "day by day", week: "week by week", month: "month by month" } as const;

export function NetworkAnalyticsView() {
  const router = useRouter();
  const [d, setD] = useState<NetworkAnalytics | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState<Filters>(EMPTY);
  const [period, setPeriod] = useState<Period>("30");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const dates = periodDates(period, custom);

  useEffect(() => {
    const p = new URLSearchParams();
    Object.entries({ ...f, ...dates }).forEach(([k, v]) => v && p.set(k, v));
    let alive = true;
    api.get<NetworkAnalytics>(`/crm/insights/network?${p}`)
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

  const set = (k: keyof Filters) => (v: string) => setF((cur) => ({ ...cur, [k]: v }));
  const t = d.totals;
  const prev = d.previous;
  const dl = deltaLabel(period);
  const kpis: StatItem[] = [
    { label: "Leads", value: t.leads, icon: Users, color: "blue", delta: pctChange(t.leads, prev?.leads), deltaLabel: dl, sub: `${t.seeka.leads} from Seeka · ${t.own.leads} own` },
    { label: "Sold", value: t.converted, icon: CheckCircle2, tone: "positive", delta: pctChange(t.converted, prev?.converted), deltaLabel: dl, sub: `${t.conversionPct}% of leads` },
    { label: "Bookings", value: t.bookings, icon: Target, color: "violet", delta: pctChange(t.bookings, prev?.bookings), deltaLabel: dl },
    { label: "Deliveries", value: t.deliveries, icon: Truck, color: "green", delta: pctChange(t.deliveries, prev?.deliveries), deltaLabel: dl },
    { label: "Dealer reply time", value: hours(t.avgResponseHours), icon: Clock, color: "teal", sub: "avg time to accept / reject" },
    { label: "Dealers on target", value: t.dealersWithTarget ? `${t.dealersOnTarget} / ${t.dealersWithTarget}` : "—", icon: BarChart3, color: "blue", sub: "this month", href: "/crm/performance" },
    { label: "Tickets past SLA", value: t.ticketsPastSla, icon: AlarmClock, tone: t.ticketsPastSla ? "negative" : "default", sub: `${t.openTickets} open`, href: "/crm/complaints" },
    { label: "Loans rejected · delays", value: `${t.loansRejected} · ${t.deliveryDelays}`, icon: t.deliveryDelays ? CalendarX2 : Landmark, tone: t.loansRejected || t.deliveryDelays ? "warning" : "default", sub: "open bookings", href: "/crm/bookings" },
  ];
  const maxRegion = Math.max(1, ...d.byRegion.map((r) => r.leads));
  const maxCity = Math.max(1, ...d.byCity.map((r) => r.leads));

  return (
    <div className="space-y-4">
      <FilterBar id="na" period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom}
        onClear={() => { setF(EMPTY); setPeriod("30"); setCustom({ from: "", to: "" }); }}>
        {d.options.regions.length > 0 && <Pick label="Region" value={f.region} onChange={set("region")} placeholder="All regions" options={d.options.regions.map((r) => ({ value: r.id, label: r.name }))} />}
        <Pick label="Dealer" value={f.dealer} onChange={set("dealer")} placeholder="All dealers" options={d.options.dealers.map((x) => ({ value: x.id, label: x.name }))} />
        <Pick label="Model" value={f.model} onChange={set("model")} placeholder="All models" options={d.options.models.map((x) => ({ value: x, label: x }))} />
        <Pick label="Source" value={f.source} onChange={set("source")} placeholder="All sources" options={d.options.sources.map((x) => ({ value: x, label: x }))} />
      </FilterBar>

      <StatCards items={kpis} count={8} />

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2" title="Leads, bookings and deliveries" sub={period === "all" ? "Last six months, month by month" : `Across the period, ${UNIT[d.seriesUnit]}`}>
          <TrendAreaChart data={d.series} series={[{ key: "leads", label: "Leads" }, { key: "bookings", label: "Bookings" }, { key: "deliveries", label: "Deliveries" }]} />
        </ChartCard>
        <ChartCard title="Network funnel" sub="How far this period's leads got">
          <Funnel steps={d.funnel} />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="Lead sources" sub="Where leads came from, and how many were sold">
          <DonutChart
            centerLabel="Leads"
            emptyIcon={Megaphone}
            emptyMessage="No leads in this selection."
            data={d.bySource.map((x) => ({ name: x.source, value: x.leads, note: `${x.converted} sold · ${x.conversionPct}%` }))}
          />
        </ChartCard>
        <ChartCard title="By region" sub="Leads, and the share sold" flush>
          <Leaderboard
            emptyIcon={MapPin}
            emptyMessage="No leads in this selection."
            rows={d.byRegion.map((r) => ({ id: r.name, name: r.name, value: r.leads, valueSub: `${r.conversionPct}% sold`, pct: (r.leads / maxRegion) * 100 }))}
          />
        </ChartCard>
        <ChartCard title="Top cities" sub="Customer city, most leads first" flush>
          <div className="max-h-96 overflow-y-auto scroll-thin">
            <Leaderboard
              emptyIcon={MapPin}
              emptyMessage="No customer cities in this selection."
              rows={d.byCity.map((r) => ({ id: r.name, name: r.name, value: r.leads, valueSub: `${r.conversionPct}% sold`, pct: (r.leads / maxCity) * 100 }))}
            />
          </div>
        </ChartCard>
      </div>

      <ChartCard title="Dealer ranking" sub="Best conversion first · targets are for this month · open a dealer for its full analytics" flush
        action={<Button asChild variant="outline" size="sm"><Link href="/crm/performance">Set targets</Link></Button>}>
        {d.dealers.length === 0 ? <Empty icon={BarChart3}>No dealers in this selection.</Empty> : (
          <div className="max-h-[32rem] overflow-auto scroll-thin">
            <table className="w-full min-w-[1080px] text-sm">
              <thead className="sticky top-0 z-[1] bg-card">
                <tr className="border-b text-left">
                  <th className={cn(TH, "w-12 pl-4")}>#</th>
                  <th className={TH}>Dealer</th>
                  <th className={cn(TH, "text-right")}>Leads</th>
                  <th className={cn(TH, "text-right")}>Conversion</th>
                  <th className={cn(TH, "text-right")}>Seeka leads → sold</th>
                  <th className={cn(TH, "text-right")}>Own leads → sold</th>
                  <th className={cn(TH, "text-right")}>Reply time</th>
                  <th className={cn(TH, "text-right")}>Rejected</th>
                  <th className={cn(TH, "text-right")}>Bookings</th>
                  <th className={cn(TH, "text-right")}>Past SLA</th>
                  <th className={cn(TH, "text-right")}>Rating</th>
                  <th className={cn(TH, "pr-4")}>Target</th>
                </tr>
              </thead>
              <tbody>
                {d.dealers.map((r, i) => (
                  <tr key={r.dealerId} onClick={() => router.push(`/crm/dealer-analytics?dealer=${r.dealerId}`)}
                    className="cursor-pointer border-b transition-colors last:border-0 hover:bg-muted/50">
                    <td className="py-2.5 pr-3 pl-4"><RankBadge rank={i + 1} /></td>
                    <td className="px-3 py-2.5">
                      <Link href={`/crm/dealer-analytics?dealer=${r.dealerId}`} onClick={(e) => e.stopPropagation()} className="font-medium whitespace-nowrap hover:text-primary">{r.dealer}</Link>
                      {r.region && <span className="block text-xs text-muted-foreground">{r.region}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{r.leads}</td>
                    <td className="px-3 py-2.5"><PctBar pct={r.conversionPct} tone={r.conversionPct >= 20 ? "good" : "primary"} /></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.seeka.leads} → {r.seeka.converted} <span className="text-xs text-muted-foreground">({r.seeka.conversionPct}%)</span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.own.leads} → {r.own.converted} <span className="text-xs text-muted-foreground">({r.own.conversionPct}%)</span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{hours(r.avgResponseHours)}</td>
                    <td className={cn("px-3 py-2.5 text-right tabular-nums", r.rejected > 0 && "font-semibold text-amber-700 dark:text-amber-300")}>{r.rejected}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.bookings}<span className="text-xs text-muted-foreground"> · {r.deliveries} del.</span></td>
                    <td className={cn("px-3 py-2.5 text-right tabular-nums", r.ticketsPastSla > 0 && "font-semibold text-rose-600 dark:text-rose-400")}>{r.ticketsPastSla}<span className="text-xs font-normal text-muted-foreground"> / {r.openTickets}</span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.avgRating != null ? `${r.avgRating} / 5` : "—"}</td>
                    <td className="py-2.5 pr-4 pl-3">
                      {r.target ? (
                        <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap", TARGET_TONE[r.target.status])}>
                          {TARGET_STATUS_LABELS[r.target.status as TargetStatus]}{r.target.pct != null && <span className="tabular-nums">· {r.target.pct}%</span>}
                        </span>
                      ) : <span className="text-xs text-muted-foreground">No target</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>
    </div>
  );
}
