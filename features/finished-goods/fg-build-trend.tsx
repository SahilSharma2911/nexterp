"use client";

import { useState } from "react";
import { TrendChart } from "@/components/analytics/trend-chart";
import { cn } from "@/lib/utils";
import { fmtQty } from "@/lib/format";
import type { OverTime, Granularity } from "@/lib/services/production-stores";

const GRAINS: { key: Granularity; label: string }[] = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
];

// Build rate over time for one finished good, with a Daily/Weekly/Monthly toggle.
export function FinishedGoodBuildTrend({ series }: { series: OverTime }) {
  const [grain, setGrain] = useState<Granularity>("weekly");
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-muted-foreground">
          Units built over time
        </span>
        <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs">
          {GRAINS.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setGrain(g.key)}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium transition-colors",
                grain === g.key
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>
      <TrendChart
        title={`Built · ${grain}`}
        data={series[grain]}
        height={190}
        valueFormatter={(v) => fmtQty(v)}
      />
    </div>
  );
}
