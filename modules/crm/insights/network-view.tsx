"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlarmClock, CheckCircle2, Clock, Landmark, Target, Truck, Users, CalendarX2 } from "lucide-react";
import { api } from "@/lib/axios";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { TARGET_STATUS_LABELS, type TargetStatus } from "@/lib/crm-targets";
import { errMsg } from "@/modules/crm/use-crm-me";
import { ConvTable, DateRange, Empty, Funnel, MonthlyBars, Panel, PctBar, Pick, TARGET_TONE } from "./parts";
import type { NetworkAnalytics } from "./schema";

type Filters = { from: string; to: string; region: string; dealer: string; source: string; model: string };
const EMPTY: Filters = { from: "", to: "", region: "", dealer: "", source: "", model: "" };
const hours = (h: number | null) => (h == null ? "—" : h < 1 ? `${Math.round(h * 60)} min` : `${h} h`);

export function NetworkAnalyticsView() {
  const [d, setD] = useState<NetworkAnalytics | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState<Filters>(EMPTY);

  useEffect(() => {
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));
    api.get<NetworkAnalytics>(`/crm/insights/network?${p}`).then(({ data }) => { setD(data); setErr(null); }).catch((e) => setErr(errMsg(e)));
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

  const set = (k: keyof Filters) => (v: string) => setF((cur) => ({ ...cur, [k]: v }));
  const t = d.totals;
  const kpis: StatItem[] = [
    { label: "Leads", value: t.leads, icon: Users, color: "blue", sub: `${t.seeka.leads} from Seeka · ${t.own.leads} dealer's own` },
    { label: "Sold", value: t.converted, icon: CheckCircle2, tone: "positive", sub: `${t.conversionPct}% of leads` },
    { label: "Bookings", value: t.bookings, icon: Target, color: "violet", sub: `${t.deliveries} delivered` },
    { label: "Dealer reply time", value: hours(t.avgResponseHours), icon: Clock, color: "teal", sub: "avg time to accept / reject" },
    { label: "Dealers on target", value: t.dealersWithTarget ? `${t.dealersOnTarget} / ${t.dealersWithTarget}` : "—", icon: Truck, color: "green", sub: "this month", href: "/crm/performance" },
    { label: "Tickets past SLA", value: t.ticketsPastSla, icon: AlarmClock, tone: t.ticketsPastSla ? "negative" : "default", sub: `${t.openTickets} open`, href: "/crm/complaints" },
    { label: "Loans rejected", value: t.loansRejected, icon: Landmark, tone: t.loansRejected ? "warning" : "default", sub: "open bookings", href: "/crm/bookings" },
    { label: "Delivery delays", value: t.deliveryDelays, icon: CalendarX2, tone: t.deliveryDelays ? "warning" : "default", sub: "past promised date", href: "/crm/bookings" },
  ];

  return (
    <div className="space-y-4">
      <Card className="py-4">
        <CardContent className="flex flex-wrap items-end gap-3 px-4">
          <DateRange id="na" from={f.from} to={f.to} onFrom={set("from")} onTo={set("to")} />
          {d.options.regions.length > 0 && <Pick label="Region" value={f.region} onChange={set("region")} placeholder="All regions" options={d.options.regions.map((r) => ({ value: r.id, label: r.name }))} />}
          <Pick label="Dealer" value={f.dealer} onChange={set("dealer")} placeholder="All dealers" options={d.options.dealers.map((x) => ({ value: x.id, label: x.name }))} />
          <Pick label="Model" value={f.model} onChange={set("model")} placeholder="All models" options={d.options.models.map((x) => ({ value: x, label: x }))} />
          <Pick label="Source" value={f.source} onChange={set("source")} placeholder="All sources" options={d.options.sources.map((x) => ({ value: x, label: x }))} />
          <Button variant="ghost" size="sm" onClick={() => setF(EMPTY)}>Clear</Button>
        </CardContent>
      </Card>

      <StatCards items={kpis} count={8} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Network funnel" sub="Leads in this selection and how far each one got">
          <Funnel steps={d.funnel} />
        </Panel>
        <Panel title="Last six months" sub="Leads, bookings and deliveries across the network">
          <MonthlyBars data={d.trend} series={[{ key: "leads", label: "Leads" }, { key: "bookings", label: "Bookings" }, { key: "deliveries", label: "Deliveries" }]} />
        </Panel>
      </div>

      <Panel title="Dealer ranking" sub="Best conversion first · targets are for this month" flush
        action={<Button asChild variant="outline" size="sm"><Link href="/crm/performance">Set targets</Link></Button>}>
        {d.dealers.length === 0 ? <Empty>No dealers in this selection.</Empty> : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[1180px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">#</th>
                  <th className="px-4 py-2 font-medium">Dealer</th>
                  <th className="px-3 py-2 text-right font-medium">Leads</th>
                  <th className="px-3 py-2 text-right font-medium">Conversion</th>
                  <th className="px-3 py-2 text-right font-medium">Seeka leads → sold</th>
                  <th className="px-3 py-2 text-right font-medium">Own leads → sold</th>
                  <th className="px-3 py-2 text-right font-medium">Reply time</th>
                  <th className="px-3 py-2 text-right font-medium">Rejected</th>
                  <th className="px-3 py-2 text-right font-medium">Bookings</th>
                  <th className="px-3 py-2 text-right font-medium">Tickets past SLA</th>
                  <th className="px-3 py-2 text-right font-medium">Rating</th>
                  <th className="px-4 py-2 font-medium">Target</th>
                </tr>
              </thead>
              <tbody>
                {d.dealers.map((r, i) => (
                  <tr key={r.dealerId} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{i + 1}</td>
                    <td className="px-4 py-2.5">
                      <Link href={`/crm/dealer-analytics?dealer=${r.dealerId}`} className="whitespace-nowrap font-medium hover:text-primary hover:underline">{r.dealer}</Link>
                      {r.region && <span className="block text-xs text-muted-foreground">{r.region}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.leads}</td>
                    <td className="px-3 py-2.5"><PctBar pct={r.conversionPct} tone={r.conversionPct >= 20 ? "good" : "primary"} /></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.seeka.leads} → {r.seeka.converted} <span className="text-xs text-muted-foreground">({r.seeka.conversionPct}%)</span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.own.leads} → {r.own.converted} <span className="text-xs text-muted-foreground">({r.own.conversionPct}%)</span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{hours(r.avgResponseHours)}</td>
                    <td className={cn("px-3 py-2.5 text-right tabular-nums", r.rejected > 0 && "font-semibold text-amber-700")}>{r.rejected}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.bookings}<span className="text-xs text-muted-foreground"> · {r.deliveries} del.</span></td>
                    <td className={cn("px-3 py-2.5 text-right tabular-nums", r.ticketsPastSla > 0 && "font-semibold text-rose-600")}>{r.ticketsPastSla}<span className="text-xs font-normal text-muted-foreground"> / {r.openTickets}</span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.avgRating != null ? `${r.avgRating} ★` : "—"}</td>
                    <td className="px-4 py-2.5">
                      {r.target ? (
                        <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold", TARGET_TONE[r.target.status])}>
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
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="By region" flush><ConvTable label="Region" rows={d.byRegion} /></Panel>
        <Panel title="By city" sub="Top cities by leads" flush><ConvTable label="City" rows={d.byCity} /></Panel>
        <Panel title="Lead sources" sub="Which channels turn into sales" flush><ConvTable label="Source" rows={d.bySource.map((x) => ({ ...x, name: x.source }))} /></Panel>
      </div>
    </div>
  );
}
