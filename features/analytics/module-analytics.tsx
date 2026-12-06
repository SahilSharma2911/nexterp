"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

export type Kpi = { label: string; value: string; sub?: string; tone?: string };

// Compact analytics strip shown at the top of a module's list page: a KPI grid
// plus a "top N" horizontal bar list. Kept generic so Buying (suppliers) and
// Selling (customers) share it.
export function ModuleAnalytics({
  kpis,
  barTitle,
  bars,
}: {
  kpis: Kpi[];
  barTitle: string;
  bars: { name: string; value: number }[];
}) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <div className="mb-6 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-lg border bg-card p-4">
            <p className="text-xs text-muted-foreground">{k.label}</p>
            <p className={cn("mt-1 text-2xl font-semibold tabular-nums", k.tone)}>
              {k.value}
            </p>
            {k.sub && <p className="mt-0.5 text-xs text-muted-foreground">{k.sub}</p>}
          </div>
        ))}
      </div>

      {bars.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{barTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {bars.map((b) => (
              <div key={b.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate pr-2 font-medium">{b.name}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {fmtMoney(b.value)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${(b.value / max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
