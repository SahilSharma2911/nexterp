"use client";

import { useEffect, useState } from "react";
import { Users, CheckCircle2, Car, Target } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Combobox } from "@/components/ui/combobox";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import type { CrmPerformance } from "./schema";

function pctTone(n: number) {
  return n >= 20 ? "text-emerald-600" : n > 0 ? "text-amber-600" : "text-muted-foreground";
}

export function PerformanceView() {
  const { data: dealers = [] } = useDealerOptions();
  const [data, setData] = useState<CrmPerformance | null>(null);
  const period = new Date().toISOString().slice(0, 7);
  const [tDealer, setTDealer] = useState("");
  const [tLeads, setTLeads] = useState("0");
  const [tTd, setTTd] = useState("0");
  const [tBk, setTBk] = useState("0");

  const load = () => api.get<CrmPerformance>("/crm/performance").then(({ data }) => setData(data));
  useEffect(() => { load(); }, []);

  async function saveTarget() {
    if (!tDealer) { toast.error("Pick a dealer"); return; }
    try {
      const { data } = await api.put<CrmPerformance>("/crm/targets", {
        dealerId: tDealer, period, leads: Number(tLeads) || 0, testDrives: Number(tTd) || 0,
        bookings: Number(tBk) || 0, deliveries: 0,
      });
      setData(data); toast.success("Target set");
    } catch { toast.error("Failed"); }
  }

  if (!data) return null;
  const t = data.totals;
  const kpis: StatItem[] = [
    { label: "Leads", value: t.leads, icon: Users, color: "blue" },
    { label: "Converted", value: t.converted, icon: CheckCircle2, tone: "positive", sub: `${t.conversionPct}% conversion` },
    { label: "Test drives", value: t.testDrives, icon: Car, color: "violet" },
    { label: "Bookings", value: t.bookings, icon: Target, color: "teal", sub: `${t.activeDealers} active dealers` },
  ];

  return (
    <div className="space-y-4">
      <StatCards items={kpis} count={4} />

      <Card>
        <CardHeader><CardTitle className="text-sm">Set a monthly target ({period})</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap items-end gap-2">
          <Combobox options={dealers.map((d) => ({ value: d.id, label: d.name }))} value={tDealer} onChange={setTDealer} placeholder="Dealer…" searchPlaceholder="Search dealers…" />
          <label className="text-xs text-muted-foreground">Leads<Input className="mt-1 w-24" type="number" value={tLeads} onChange={(e) => setTLeads(e.target.value)} /></label>
          <label className="text-xs text-muted-foreground">Test drives<Input className="mt-1 w-24" type="number" value={tTd} onChange={(e) => setTTd(e.target.value)} /></label>
          <label className="text-xs text-muted-foreground">Bookings<Input className="mt-1 w-24" type="number" value={tBk} onChange={(e) => setTBk(e.target.value)} /></label>
          <Button onClick={saveTarget}>Save target</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Dealer comparison · {period}</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {data.dealers.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No dealer activity yet this period.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Dealer</th>
                  <th className="p-3 text-right font-medium">Leads</th>
                  <th className="p-3 text-right font-medium">Open</th>
                  <th className="p-3 text-right font-medium">Converted</th>
                  <th className="p-3 text-right font-medium">Conv %</th>
                  <th className="p-3 text-right font-medium">Test drives</th>
                  <th className="p-3 text-right font-medium">Bookings</th>
                  <th className="p-3 text-right font-medium">Overdue FU</th>
                  <th className="p-3 text-right font-medium">Target (bk)</th>
                </tr>
              </thead>
              <tbody>
                {data.dealers.map((r) => (
                  <tr key={r.dealerId} className="border-b last:border-0">
                    <td className="p-3 font-medium">{r.dealer}</td>
                    <td className="p-3 text-right tabular-nums">{r.leads}</td>
                    <td className="p-3 text-right tabular-nums">{r.open}</td>
                    <td className="p-3 text-right tabular-nums">{r.converted}</td>
                    <td className={`p-3 text-right font-medium tabular-nums ${pctTone(r.conversionPct)}`}>{r.conversionPct}%</td>
                    <td className="p-3 text-right tabular-nums">{r.testDrives}</td>
                    <td className="p-3 text-right tabular-nums">{r.bookings}</td>
                    <td className="p-3 text-right tabular-nums">{r.overdueFollowUps > 0 ? <span className="text-amber-600">{r.overdueFollowUps}</span> : "—"}</td>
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
    </div>
  );
}
