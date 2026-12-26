"use client";

import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const config = {
  value: { label: "Count", color: "var(--primary)" },
} satisfies ChartConfig;

// A horizontal ranking bar chart (e.g. claims by model / dealer) — categories
// down the Y axis, value bars across, with the value labelled at the bar end.
export function HBarChart({
  title,
  data,
  height = 260,
  valueFormatter,
  action,
  emptyMessage = "No data yet.",
}: {
  title: string;
  data: { name: string; value: number }[];
  height?: number;
  valueFormatter?: (v: number) => string;
  action?: React.ReactNode;
  emptyMessage?: string;
}) {
  const fmt = (v: number) => (valueFormatter ? valueFormatter(v) : v.toLocaleString("en-IN"));
  return (
    <Card className="h-full gap-3">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-sm font-bold">{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{emptyMessage}</p>
        ) : (
          <ChartContainer
            config={config}
            style={{ minHeight: height }}
            className="aspect-auto w-full"
          >
            <BarChart
              data={data}
              layout="vertical"
              margin={{ left: 8, right: 40, top: 4, bottom: 4 }}
            >
              <CartesianGrid horizontal={false} strokeDasharray="4 4" strokeOpacity={0.5} />
              <XAxis type="number" tickLine={false} axisLine={false} fontSize={11} allowDecimals={false} />
              <YAxis
                type="category"
                dataKey="name"
                tickLine={false}
                axisLine={false}
                width={130}
                fontSize={11}
                interval={0}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value) => (
                      <span className="font-bold tabular-nums">{fmt(Number(value))}</span>
                    )}
                  />
                }
              />
              <Bar dataKey="value" fill="var(--color-value)" radius={[0, 4, 4, 0]} barSize={14}>
                <LabelList
                  dataKey="value"
                  position="right"
                  className="fill-foreground"
                  fontSize={11}
                />
              </Bar>
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
