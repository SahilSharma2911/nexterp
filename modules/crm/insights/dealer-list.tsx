"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlarmClock, Building2, CalendarCheck, LifeBuoy, Percent, Search, Trophy, Users } from "lucide-react";
import { api } from "@/lib/axios";
import { fmtDateTime } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatCards, pctChange, type StatItem } from "@/components/analytics/stat-cards";
import { ChartCard, ChartEmpty } from "@/components/analytics/chart-card";
import { TrendAreaChart } from "@/components/analytics/trend-area-chart";
import { Leaderboard } from "@/components/analytics/leaderboard";
import { PeriodTabs } from "@/components/analytics/period-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { ListSkeleton, timeAgo } from "@/modules/crm/ui";
import type { DealerListRow } from "@/lib/services/crm-dealer-list";

type Data = {
  days: number;
  summary: { dealers: number; active: number; leads: number; bookings: number; delivered: number; conversion: number; overdueFollowUps: number; openTickets: number };
  previous: { leads: number; bookings: number; delivered: number; conversion: number };
  series: { key: string; label: string; leads: number; bookings: number }[];
  seriesUnit: "day" | "week" | "month";
  rows: DealerListRow[];
  regions: { id: string; name: string }[];
};

const SORTS: [string, string][] = [
  ["bookings", "Most bookings"], ["leads", "Most leads"], ["conversion", "Best conversion"],
  ["overdue", "Most overdue follow-ups"], ["tickets", "Most open tickets"], ["name", "Name A–Z"],
];
const PERIODS = [{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }, { value: "365", label: "12 months" }];
const UNIT = { day: "day by day", week: "week by week", month: "month by month" } as const;

/** Every dealership with its headline numbers — click one for its full analytics. */
export function DealerList() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const days = sp.get("days") ?? "30";
  const region = sp.get("region") ?? "all";
  const status = sp.get("status") ?? "active";
  const sort = sp.get("sort") ?? "bookings";
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [d, setD] = useState<Data | null>(null);

  function set(k: string, v: string, def: string) {
    const next = new URLSearchParams(sp.toString());
    if (!v || v === def) next.delete(k); else next.set(k, v);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  }
  useEffect(() => {
    if (q === (sp.get("q") ?? "")) return;
    const t = setTimeout(() => set("q", q, ""), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const query = sp.toString();
  useEffect(() => {
    const p = new URLSearchParams(query);
    if (!p.get("status")) p.set("status", "active");
    let alive = true;
    api.get<Data>(`/crm/insights/dealers?${p}`).then(({ data }) => alive && setD(data)).catch(() => alive && setD(null));
    return () => { alive = false; };
  }, [query]);

  const dl = d ? (d.days === 365 ? "vs previous 12 months" : `vs previous ${d.days} days`) : "";
  const kpis: StatItem[] = d
    ? [
        { label: "Dealerships", value: d.summary.dealers, icon: Building2, color: "blue", sub: `${d.summary.active} active` },
        { label: "Leads", value: d.summary.leads, icon: Users, color: "violet", delta: pctChange(d.summary.leads, d.previous?.leads), deltaLabel: dl },
        { label: "Bookings", value: d.summary.bookings, icon: CalendarCheck, color: "green", sub: `${d.summary.delivered} delivered`, delta: pctChange(d.summary.bookings, d.previous?.bookings), deltaLabel: dl },
        { label: "Lead → booking", value: `${d.summary.conversion}%`, icon: Percent, color: "teal", sub: d.previous ? `${d.previous.conversion}% the period before` : undefined },
        { label: "Overdue follow-ups", value: d.summary.overdueFollowUps, icon: AlarmClock, tone: d.summary.overdueFollowUps ? "warning" : "default" },
        { label: "Open tickets", value: d.summary.openTickets, icon: LifeBuoy, color: "orange" },
      ]
    : [];
  // Opening a dealer keeps the period, so its analytics match the row clicked.
  const open = (id: string) => router.push(`${pathname}?dealer=${id}`);
  const top = d ? [...d.rows].filter((r) => r.bookings > 0 || r.leads > 0).sort((a, b) => b.bookings - a.bookings || b.leads - a.leads).slice(0, 6) : [];
  const maxBookings = Math.max(1, ...top.map((r) => r.bookings));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PeriodTabs value={days} onChange={(v) => set("days", v, "30")} options={PERIODS} />
        <p className="text-xs text-muted-foreground">Leads, bookings and deliveries in the period · follow-ups and tickets as of now</p>
      </div>
      <StatCards items={d ? kpis : undefined} loading={!d} count={6} className="lg:grid-cols-3 xl:grid-cols-6" />
      {!d ? (
        <div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-80 rounded-xl lg:col-span-2" /><Skeleton className="h-80 rounded-xl" /></div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard className="lg:col-span-2" title="Leads and bookings" sub={`All listed dealerships, ${UNIT[d.seriesUnit]}`}>
            <TrendAreaChart data={d.series} series={[{ key: "leads", label: "Leads" }, { key: "bookings", label: "Bookings" }]} height={220} />
          </ChartCard>
          <ChartCard title="Top dealerships" sub="Most bookings in the period" flush>
            {top.length === 0 ? <ChartEmpty icon={Trophy}>No leads or bookings in this period yet.</ChartEmpty> : (
              <Leaderboard
                rows={top.map((r) => ({
                  id: r.id, name: r.name, sub: [r.city, r.region].filter(Boolean).join(" · ") || r.code,
                  value: r.bookings, valueSub: `${r.conversion}% of ${r.leads} leads`, pct: (r.bookings / maxBookings) * 100,
                  href: `${pathname}?dealer=${r.id}`,
                }))}
              />
            )}
          </ChartCard>
        </div>
      )}
      <Card className="gap-0 py-0">
        <div className="grid grid-cols-2 gap-2 border-b p-3 sm:flex sm:flex-wrap sm:items-center">
          <div className="relative col-span-2 w-full sm:max-w-xs sm:flex-1">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search dealer / code / city…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search dealerships" />
          </div>
          {d && d.regions.length > 0 && (
            <Select value={region} onValueChange={(v) => set("region", v, "all")}>
              <SelectTrigger className="w-full sm:w-40" aria-label="Region"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All regions</SelectItem>
                {d.regions.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Select value={status} onValueChange={(v) => set("status", v, "active")}>
            <SelectTrigger className="w-full sm:w-32" aria-label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => set("sort", v, "bookings")}>
            <SelectTrigger className="w-full sm:w-52" aria-label="Sort"><SelectValue /></SelectTrigger>
            <SelectContent>{SORTS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <CardContent className="list-scroll p-0">
          {!d ? <ListSkeleton /> : d.rows.length === 0 ? (
            <ChartEmpty icon={Building2}>No dealerships match these filters.</ChartEmpty>
          ) : (
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium whitespace-nowrap">Dealership</th>
                  <th className="p-3 font-medium whitespace-nowrap">Region</th>
                  <th className="p-3 text-right font-medium whitespace-nowrap">Leads</th>
                  <th className="p-3 text-right font-medium whitespace-nowrap">Open</th>
                  <th className="p-3 text-right font-medium whitespace-nowrap">Test drives</th>
                  <th className="p-3 text-right font-medium whitespace-nowrap">Bookings</th>
                  <th className="p-3 text-right font-medium whitespace-nowrap">Delivered</th>
                  <th className="p-3 text-right font-medium whitespace-nowrap">Conversion</th>
                  <th className="p-3 text-right font-medium whitespace-nowrap">Overdue</th>
                  <th className="p-3 text-right font-medium whitespace-nowrap">Tickets</th>
                  <th className="p-3 text-right font-medium whitespace-nowrap">Sales team</th>
                  <th className="p-3 font-medium whitespace-nowrap">Last lead</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.id} onClick={() => open(r.id)} className="cursor-pointer border-b transition-colors last:border-0 hover:bg-muted/50">
                    <td className="p-3">
                      <span className="flex items-center gap-2 font-semibold">{r.name}{!r.active && <Badge variant="outline" className="text-[10.5px]">Inactive</Badge>}</span>
                      <span className="block text-xs text-muted-foreground">{r.code}{r.city ? ` · ${r.city}` : ""}{r.state ? `, ${r.state}` : ""}</span>
                    </td>
                    <td className="p-3 text-muted-foreground">{r.region ?? "—"}</td>
                    <td className="p-3 text-right tabular-nums">{r.leads}</td>
                    <td className="p-3 text-right tabular-nums">{r.openLeads}</td>
                    <td className="p-3 text-right tabular-nums">{r.testDrives}</td>
                    <td className="p-3 text-right font-semibold tabular-nums">{r.bookings}</td>
                    <td className="p-3 text-right tabular-nums">{r.delivered}</td>
                    <td className="p-3 text-right">
                      <span className="inline-flex items-center gap-2">
                        <span className="h-1.5 w-14 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(r.conversion, 100)}%` }} /></span>
                        <span className="tabular-nums">{r.conversion}%</span>
                      </span>
                    </td>
                    <td className={`p-3 text-right tabular-nums ${r.overdueFollowUps ? "font-semibold text-rose-600 dark:text-rose-400" : ""}`}>{r.overdueFollowUps}</td>
                    <td className="p-3 text-right tabular-nums">{r.openTickets}</td>
                    <td className="p-3 text-right tabular-nums">{r.salespeople}</td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground" title={r.lastLeadAt ? fmtDateTime(r.lastLeadAt) : undefined}>{r.lastLeadAt ? timeAgo(r.lastLeadAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
