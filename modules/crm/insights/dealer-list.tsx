"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlarmClock, Building2, CalendarCheck, LifeBuoy, Percent, Search, Users } from "lucide-react";
import { api } from "@/lib/axios";
import { fmtDateTime } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { ListSkeleton, timeAgo } from "@/modules/crm/ui";
import type { DealerListRow } from "@/lib/services/crm-dealer-list";

type Data = {
  days: number;
  summary: { dealers: number; active: number; leads: number; bookings: number; delivered: number; conversion: number; overdueFollowUps: number; openTickets: number };
  rows: DealerListRow[];
  regions: { id: string; name: string }[];
};

const SORTS: [string, string][] = [
  ["bookings", "Most bookings"], ["leads", "Most leads"], ["conversion", "Best conversion"],
  ["overdue", "Most overdue follow-ups"], ["tickets", "Most open tickets"], ["name", "Name A–Z"],
];
const PERIODS: [string, string][] = [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["365", "Last 12 months"]];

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

  const kpis: StatItem[] = d
    ? [
        { label: "Dealerships", value: d.summary.dealers, icon: Building2, color: "blue", sub: `${d.summary.active} active` },
        { label: "Leads", value: d.summary.leads, icon: Users, color: "violet", sub: `last ${d.days} days` },
        { label: "Bookings", value: d.summary.bookings, icon: CalendarCheck, color: "green", sub: `${d.summary.delivered} delivered` },
        { label: "Lead → booking", value: `${d.summary.conversion}%`, icon: Percent, color: "teal" },
        { label: "Overdue follow-ups", value: d.summary.overdueFollowUps, icon: AlarmClock, tone: d.summary.overdueFollowUps ? "warning" : "default" },
        { label: "Open tickets", value: d.summary.openTickets, icon: LifeBuoy, color: "orange" },
      ]
    : [];
  // Opening a dealer keeps the period, so its analytics match the row clicked.
  const open = (id: string) => router.push(`${pathname}?dealer=${id}`);

  return (
    <div className="space-y-4">
      <StatCards items={d ? kpis : undefined} loading={!d} count={6} className="lg:grid-cols-6" />
      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1 sm:max-w-xs">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search dealer / code / city…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search dealerships" />
          </div>
          <Select value={days} onValueChange={(v) => set("days", v, "30")}>
            <SelectTrigger className="w-36" aria-label="Period"><SelectValue /></SelectTrigger>
            <SelectContent>{PERIODS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
          {d && d.regions.length > 0 && (
            <Select value={region} onValueChange={(v) => set("region", v, "all")}>
              <SelectTrigger className="w-40" aria-label="Region"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All regions</SelectItem>
                {d.regions.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Select value={status} onValueChange={(v) => set("status", v, "active")}>
            <SelectTrigger className="w-32" aria-label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => set("sort", v, "bookings")}>
            <SelectTrigger className="w-52" aria-label="Sort"><SelectValue /></SelectTrigger>
            <SelectContent>{SORTS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <CardContent className="overflow-x-auto p-0">
          {!d ? <ListSkeleton /> : d.rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No dealerships match.</p>
          ) : (
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b bg-muted/60 text-left text-[12.5px] text-foreground/75">
                  <th className="p-3 font-semibold">Dealership</th>
                  <th className="p-3 font-semibold">Region</th>
                  <th className="p-3 text-right font-semibold">Leads</th>
                  <th className="p-3 text-right font-semibold">Open</th>
                  <th className="p-3 text-right font-semibold">Test drives</th>
                  <th className="p-3 text-right font-semibold">Bookings</th>
                  <th className="p-3 text-right font-semibold">Delivered</th>
                  <th className="p-3 text-right font-semibold">Conversion</th>
                  <th className="p-3 text-right font-semibold">Overdue</th>
                  <th className="p-3 text-right font-semibold">Tickets</th>
                  <th className="p-3 text-right font-semibold">Sales team</th>
                  <th className="p-3 font-semibold">Last lead</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.id} onClick={() => open(r.id)} className="cursor-pointer border-b transition-colors last:border-0 hover:bg-accent">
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
                    <td className={`p-3 text-right tabular-nums ${r.overdueFollowUps ? "font-semibold text-rose-600" : ""}`}>{r.overdueFollowUps}</td>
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
