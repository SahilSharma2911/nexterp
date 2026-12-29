"use client";

import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";

export type DonutSlice = { name: string; value: number; color: string };

// A donut with a centred total and a legend — used for status distribution.
export function DonutChart({
  data,
  total,
  centerLabel = "Total",
}: {
  data: DonutSlice[];
  total?: number;
  centerLabel?: string;
}) {
  const sum = total ?? data.reduce((s, d) => s + d.value, 0);
  const pct = (v: number) => (sum ? Math.round((v / sum) * 1000) / 10 : 0);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-6">
      <div className="relative h-44 w-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={58}
              outerRadius={82}
              paddingAngle={2}
              strokeWidth={0}
            >
              {data.map((d) => (
                <Cell key={d.name} fill={d.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] font-medium text-muted-foreground">
            {centerLabel}
          </span>
          <span className="text-2xl font-bold tabular-nums">
            {sum.toLocaleString("en-IN")}
          </span>
        </div>
      </div>
      <ul className="flex-1 space-y-2">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2 text-sm">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: d.color }}
            />
            <span className="flex-1 text-muted-foreground">{d.name}</span>
            <span className="font-medium tabular-nums">
              {d.value.toLocaleString("en-IN")}
            </span>
            <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">
              {pct(d.value)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
