"use client";

import { useEffect, useState } from "react";
import { Users, CheckCircle2, Flame, Inbox } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import type { CrmAnalytics } from "@/lib/services/crm-analytics";

export function CrmAnalyticsView() {
  const [d, setD] = useState<CrmAnalytics | null>(null);
  useEffect(() => { api.get<CrmAnalytics>("/crm/analytics").then(({ data }) => setD(data)); }, []);
  if (!d) return null;

  const kpis: StatItem[] = [
    { label: "Leads", value: d.totals.leads, icon: Users, color: "blue" },
    { label: "Converted", value: d.totals.converted, icon: CheckCircle2, tone: "positive", sub: `${d.totals.conversionPct}% conversion` },
    { label: "Hot", value: d.totals.hot, icon: Flame, tone: "negative" },
    { label: "Unassigned", value: d.totals.unassigned, icon: Inbox, tone: d.totals.unassigned > 0 ? "warning" : "default" },
  ];

  return (
    <div className="space-y-4">
      <StatCards items={kpis} count={4} />

      <div className="grid gap-4 lg:grid-cols-2">
        <CategoryBarChart title="Lead funnel by status" data={d.funnel} emptyMessage="No leads yet." />
        <CategoryBarChart title="Lead temperature" data={d.byTemperature} emptyMessage="No leads yet." />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Source attribution — conversion by lead source</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {d.bySource.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No leads yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Source</th>
                  <th className="p-3 text-right font-medium">Leads</th>
                  <th className="p-3 text-right font-medium">Converted</th>
                  <th className="p-3 text-right font-medium">Conversion %</th>
                </tr>
              </thead>
              <tbody>
                {d.bySource.map((s) => (
                  <tr key={s.source} className="border-b last:border-0">
                    <td className="p-3 font-medium">{s.source}</td>
                    <td className="p-3 text-right tabular-nums">{s.leads}</td>
                    <td className="p-3 text-right tabular-nums">{s.converted}</td>
                    <td className={`p-3 text-right font-medium tabular-nums ${s.conversionPct >= 20 ? "text-emerald-600" : s.conversionPct > 0 ? "text-amber-600" : "text-muted-foreground"}`}>{s.conversionPct}%</td>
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
