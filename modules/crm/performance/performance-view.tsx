"use client";

import { useEffect, useState } from "react";
import { Users, CheckCircle2, Car, Target, Truck } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox } from "@/components/ui/combobox";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { errMsg } from "@/modules/crm/use-crm-me";
import type { CrmPerformance } from "./schema";

function pctTone(n: number) {
  return n >= 20 ? "text-emerald-600" : n > 0 ? "text-amber-600" : "text-muted-foreground";
}
const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export function PerformanceView() {
  const { data: dealers = [] } = useDealerOptions();
  const [data, setData] = useState<CrmPerformance | null>(null);
  const [period, setPeriod] = useState(thisMonth());
  const [tDealer, setTDealer] = useState("");
  const [tLeads, setTLeads] = useState("0");
  const [tTd, setTTd] = useState("0");
  const [tBk, setTBk] = useState("0");
  const [tDel, setTDel] = useState("0");

  useEffect(() => {
    api.get<CrmPerformance>(`/crm/performance?period=${period}`).then(({ data }) => setData(data)).catch((e) => toast.error(errMsg(e)));
  }, [period]);

  async function saveTarget() {
    if (!tDealer) { toast.error("Pick a dealer"); return; }
    try {
      const { data } = await api.put<CrmPerformance>("/crm/targets", {
        dealerId: tDealer, period, leads: Number(tLeads) || 0, testDrives: Number(tTd) || 0,
        bookings: Number(tBk) || 0, deliveries: Number(tDel) || 0,
      });
      setData(data); toast.success("Target set");
    } catch (e) { toast.error(errMsg(e)); }
  }

  if (!data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-full max-w-md" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  const t = data.totals;
  const kpis: StatItem[] = [
    { label: "Leads", value: t.leads, icon: Users, color: "blue", sub: `received in ${period}` },
    { label: "Converted", value: t.converted, icon: CheckCircle2, tone: "positive", sub: `${t.conversionPct}% conversion` },
    { label: "Test drives", value: t.testDrives, icon: Car, color: "violet" },
    { label: "Bookings", value: t.bookings, icon: Target, color: "teal", sub: `${t.activeDealers} active dealers` },
    { label: "Deliveries", value: t.deliveries, icon: Truck, color: "orange" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Period</span>
        <Input type="month" className="w-44" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} />
      </div>
      <StatCards items={kpis} count={5} className="lg:grid-cols-5" />

      {data.canSetTargets && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Set a monthly target ({period})</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap items-end gap-2">
            <Combobox options={dealers.map((d) => ({ value: d.id, label: d.name }))} value={tDealer} onChange={setTDealer} placeholder="Dealer…" searchPlaceholder="Search dealers…" />
            <label className="text-xs text-muted-foreground">Leads<Input className="mt-1 w-24" type="number" value={tLeads} onChange={(e) => setTLeads(e.target.value)} /></label>
            <label className="text-xs text-muted-foreground">Test drives<Input className="mt-1 w-24" type="number" value={tTd} onChange={(e) => setTTd(e.target.value)} /></label>
            <label className="text-xs text-muted-foreground">Bookings<Input className="mt-1 w-24" type="number" value={tBk} onChange={(e) => setTBk(e.target.value)} /></label>
            <label className="text-xs text-muted-foreground">Deliveries<Input className="mt-1 w-24" type="number" value={tDel} onChange={(e) => setTDel(e.target.value)} /></label>
            <Button onClick={saveTarget}>Save target</Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-sm">Dealer comparison · {period}</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {data.dealers.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No dealer activity in this period.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Dealer</th>
                  <th className="p-3 text-right font-medium">Leads</th>
                  <th className="p-3 text-right font-medium">Accepted / rejected</th>
                  <th className="p-3 text-right font-medium">Avg response</th>
                  <th className="p-3 text-right font-medium">Contacted</th>
                  <th className="p-3 text-right font-medium">Conv %</th>
                  <th className="p-3 text-right font-medium">Test drives</th>
                  <th className="p-3 text-right font-medium">Quotes</th>
                  <th className="p-3 text-right font-medium">Bookings</th>
                  <th className="p-3 text-right font-medium">Follow-ups done / overdue</th>
                  <th className="p-3 text-right font-medium">vs target (bk)</th>
                </tr>
              </thead>
              <tbody>
                {data.dealers.map((r) => (
                  <tr key={r.dealerId} className="border-b last:border-0">
                    <td className="p-3 font-medium">{r.dealer}</td>
                    <td className="p-3 text-right tabular-nums">{r.leads}{r.target ? <span className="text-muted-foreground">/{r.target.leads}</span> : null}</td>
                    <td className="p-3 text-right tabular-nums">{r.accepted} / <span className={r.rejected ? "text-rose-600" : ""}>{r.rejected}</span></td>
                    <td className="p-3 text-right tabular-nums">{r.avgResponseHours == null ? "—" : `${r.avgResponseHours}h`}</td>
                    <td className="p-3 text-right tabular-nums">{r.contacted}</td>
                    <td className={`p-3 text-right font-medium tabular-nums ${pctTone(r.conversionPct)}`}>{r.conversionPct}%</td>
                    <td className="p-3 text-right tabular-nums">{r.testDrivesCompleted}/{r.testDrives}</td>
                    <td className="p-3 text-right tabular-nums">{r.quotationsShared}</td>
                    <td className="p-3 text-right tabular-nums">{r.bookings}</td>
                    <td className="p-3 text-right tabular-nums">{r.followUpsCompleted} / {r.overdueFollowUps > 0 ? <span className="text-amber-600">{r.overdueFollowUps}</span> : 0}</td>
                    <td className="p-3 text-right tabular-nums">
                      {r.target ? <span>{r.bookings}/{r.target.bookings}</span> : <span className="text-muted-foreground">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">All figures are for the selected month only, so they compare like-for-like with that month&apos;s targets. Test drives show completed / scheduled.</p>
    </div>
  );
}
