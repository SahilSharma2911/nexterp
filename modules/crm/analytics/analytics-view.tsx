"use client";

import { useEffect, useState } from "react";
import { Users, CheckCircle2, Flame, Inbox, Hourglass, CalendarClock, Car, ClipboardList } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import type { CrmAnalytics } from "@/lib/services/crm-analytics";

type Filters = { from: string; to: string; region: string; dealer: string; source: string; model: string };
const EMPTY: Filters = { from: "", to: "", region: "", dealer: "", source: "", model: "" };

function Pick({ value, onChange, placeholder, options }: { value: string; onChange: (v: string) => void; placeholder: string; options: { value: string; label: string }[] }) {
  return (
    <Select value={value || "all"} onValueChange={(v) => onChange(v === "all" ? "" : v)}>
      <SelectTrigger className="w-40"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{placeholder}</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function CrmAnalyticsView() {
  const [d, setD] = useState<CrmAnalytics | null>(null);
  const [f, setF] = useState<Filters>(EMPTY);

  useEffect(() => {
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));
    api.get<CrmAnalytics>(`/crm/analytics?${p}`).then(({ data }) => setD(data)).catch(() => setD(null));
  }, [f]);
  if (!d)
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-full max-w-lg" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );

  const set = (k: keyof Filters) => (v: string) => setF((cur) => ({ ...cur, [k]: v }));
  const kpis: StatItem[] = [
    { label: "Leads", value: d.totals.leads, icon: Users, color: "blue" },
    { label: "Converted", value: d.totals.converted, icon: CheckCircle2, tone: "positive", sub: `${d.totals.conversionPct}% · ${d.totals.lost} lost` },
    { label: "Hot", value: d.totals.hot, icon: Flame, tone: "negative" },
    d.options.regions.length
      ? { label: "Unassigned", value: d.totals.unassigned, icon: Inbox, tone: d.totals.unassigned > 0 ? "warning" : "default", href: "/crm/leads?unassigned=1" }
      : { label: "Lost", value: d.totals.lost, icon: Inbox, color: "orange" },
    { label: "Overdue follow-ups", value: d.totals.overdueFollowUps, icon: CalendarClock, tone: d.totals.overdueFollowUps > 0 ? "warning" : "default", href: "/crm/follow-ups" },
    { label: "Test drives", value: d.totals.testDrives, icon: Car, color: "violet" },
    { label: "Bookings", value: d.totals.bookings, icon: ClipboardList, color: "teal" },
    { label: "Awaiting acceptance", value: d.totals.pendingAcceptance, icon: Hourglass, tone: d.totals.pendingAcceptance > 0 ? "warning" : "default", href: "/crm/leads?pending=1" },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-2"><Label htmlFor="an-from">From</Label><Input id="an-from" type="date" className="w-40" value={f.from} onChange={(e) => set("from")(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="an-to">To</Label><Input id="an-to" type="date" className="w-40" value={f.to} onChange={(e) => set("to")(e.target.value)} /></div>
          {d.options.regions.length > 0 && (
            <Pick value={f.region} onChange={set("region")} placeholder="All regions" options={d.options.regions.map((r) => ({ value: r.id, label: r.name }))} />
          )}
          {d.options.dealers.length > 1 && (
            <Pick value={f.dealer} onChange={set("dealer")} placeholder="All dealers" options={d.options.dealers.map((x) => ({ value: x.id, label: x.name }))} />
          )}
          <Pick value={f.source} onChange={set("source")} placeholder="All sources" options={d.options.sources.map((x) => ({ value: x, label: x }))} />
          <Pick value={f.model} onChange={set("model")} placeholder="All models" options={d.options.models.map((x) => ({ value: x, label: x }))} />
          <Button variant="ghost" size="sm" onClick={() => setF(EMPTY)}>Clear</Button>
        </CardContent>
      </Card>

      <StatCards items={kpis} count={8} />

      <div className="grid gap-4 lg:grid-cols-2">
        <CategoryBarChart title="Lead funnel by status" data={d.funnel} emptyMessage="No leads in this selection." />
        <CategoryBarChart title="Lead temperature" data={d.byTemperature} emptyMessage="No leads in this selection." />
      </div>

      {d.byDealer.length > 0 && (
        <CategoryBarChart title="Dealer-wise lead distribution" data={d.byDealer} emptyMessage="No dealer leads." />
      )}

      <Card>
        <CardHeader><CardTitle className="text-sm">Source attribution — conversion by lead source</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {d.bySource.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No leads in this selection.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Source</th>
                  <th className="p-3 text-right font-medium">Leads</th>
                  <th className="p-3 text-right font-medium">Converted</th>
                  <th className="p-3 text-right font-medium">Conversion</th>
                </tr>
              </thead>
              <tbody>
                {d.bySource.map((r) => (
                  <tr key={r.source} className="border-b last:border-0">
                    <td className="p-3 font-medium">{r.source}</td>
                    <td className="p-3 text-right tabular-nums">{r.leads}</td>
                    <td className="p-3 text-right tabular-nums">{r.converted}</td>
                    <td className="p-3 text-right tabular-nums">{r.conversionPct}%</td>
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
