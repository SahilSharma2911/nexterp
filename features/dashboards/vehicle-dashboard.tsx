"use client";

import Link from "next/link";
import { BatteryCharging, Car, CheckCircle2, Hourglass, MapPin, Truck, Wallet } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IndiaChoropleth } from "@/components/analytics/india-choropleth";
import { TrendChart } from "@/components/analytics/trend-chart";
import { RadialGauge } from "@/components/analytics/radial-gauge";
import { DonutChart } from "@/components/analytics/donut-chart";
import { fmtMoney, fmtQty } from "@/lib/format";

export type VehicleDashboardData = {
  total: number;
  inStock: number;
  inPipeline: number;
  delivered: number;
  deliveredValue: number;
  inventoryValue: number;
  avgSoH: number | null;
  aging: {
    oldestDays: number;
    avgAgeDays: number;
    agingThreshold: number;
    agingCount: number;
    queue: { id: string; vin: string; model: string; daysInStock: number }[];
  };
  byStage: { name: string; value: number }[];
  distribution: { name: string; value: number; color: string }[];
  deliveries: { name: string; value: number }[];
  vehiclesByState: { name: string; value: number }[];
  recent: { id: string; vin: string; model: string; stage: string; at: string }[];
};

export function VehicleDashboard({ d }: { d: VehicleDashboardData }) {
  const kpis: StatItem[] = [
    {
      label: "Vehicles",
      value: fmtQty(d.total),
      icon: Car,
      color: "blue",
      href: "/dms/vehicles",
      sub: `${d.inStock} in stock`,
    },
    {
      label: "In pipeline",
      value: fmtQty(d.inPipeline),
      icon: Truck,
      tone: d.inPipeline > 0 ? "warning" : "default",
      href: "/dms/vehicles",
      sub: "allocated · in transit · at dealer",
    },
    {
      label: "Delivered",
      value: fmtQty(d.delivered),
      icon: CheckCircle2,
      tone: "positive",
      sub: `${fmtMoney(d.deliveredValue)} sold`,
    },
    {
      label: "Inventory value",
      value: fmtMoney(d.inventoryValue),
      icon: Wallet,
      sub: "cost of unsold stock",
    },
  ];

  const stageMax = Math.max(1, ...d.byStage.map((s) => s.value));

  return (
    <div className="space-y-4">
      <StatCards items={kpis} count={4} />

      <div className="grid gap-4 lg:grid-cols-2">
      {/* Lifecycle funnel */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Car className="size-4" /> Vehicle lifecycle
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-stretch gap-2">
            {d.byStage.map((s) => (
              <div key={s.name} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-xl font-bold tabular-nums">{fmtQty(s.value)}</span>
                <div className="flex h-20 w-full items-end">
                  <div
                    className="w-full rounded-t bg-primary/80"
                    style={{ height: `${Math.max(4, (s.value / stageMax) * 100)}%` }}
                  />
                </div>
                <span className="text-center text-[10px] leading-tight text-muted-foreground">
                  {s.name}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

        {/* Distribution by status (bucketed) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Car className="size-4" /> Distribution by status
            </CardTitle>
          </CardHeader>
          <CardContent className="flex min-h-[200px] items-center">
            {d.distribution.length ? (
              <DonutChart data={d.distribution} centerLabel="Vehicles" />
            ) : (
              <p className="text-sm text-muted-foreground">No vehicles yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4">
        <TrendChart title="Deliveries · last 6 months" data={d.deliveries} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Fleet battery health */}
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <BatteryCharging className="size-4 text-emerald-500" /> Fleet battery health
            </CardTitle>
          </CardHeader>
          <CardContent className="flex min-h-[200px] items-center justify-center">
            <RadialGauge value={d.avgSoH} caption="average battery State of Health" />
          </CardContent>
        </Card>

        {/* Stock aging (FIFO) */}
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Hourglass className="size-4" /> Stock aging (FIFO)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border p-2">
                <p className="text-lg font-bold tabular-nums">{d.aging.oldestDays}d</p>
                <p className="text-[11px] text-muted-foreground">Oldest in stock</p>
              </div>
              <div className="rounded-lg border p-2">
                <p className="text-lg font-bold tabular-nums">{d.aging.avgAgeDays}d</p>
                <p className="text-[11px] text-muted-foreground">Avg age</p>
              </div>
              <div className="rounded-lg border p-2">
                <p
                  className={
                    "text-lg font-bold tabular-nums" +
                    (d.aging.agingCount > 0 ? " text-amber-600" : "")
                  }
                >
                  {d.aging.agingCount}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  &gt; {d.aging.agingThreshold}d
                </p>
              </div>
            </div>
            {d.aging.queue.length === 0 ? (
              <p className="text-sm text-muted-foreground">No vehicles in stock.</p>
            ) : (
              <ul className="divide-y text-sm">
                {d.aging.queue.slice(0, 5).map((v) => (
                  <li key={v.id} className="flex items-center justify-between py-1.5">
                    <Link
                      href={`/dms/vehicles/${v.id}`}
                      className="min-w-0 flex-1 truncate hover:underline"
                    >
                      <span className="font-mono text-xs text-primary">{v.vin}</span>
                      <span className="ml-2 text-muted-foreground">{v.model}</span>
                    </Link>
                    <span
                      className={
                        "ml-3 shrink-0 tabular-nums" +
                        (v.daysInStock > d.aging.agingThreshold ? " text-amber-600" : " text-muted-foreground")
                      }
                    >
                      {v.daysInStock}d
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        {/* India map — vehicles in the field by state */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <MapPin className="size-4" /> Vehicles in the field by state
            </CardTitle>
          </CardHeader>
          <CardContent>
            {d.vehiclesByState.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No vehicles placed with dealers yet.
              </p>
            ) : (
              <IndiaChoropleth
                items={d.vehiclesByState.map((r) => ({ state: r.name, value: r.value }))}
                valueLabel="vehicles"
              />
            )}
          </CardContent>
        </Card>

        {/* Recent lifecycle activity */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Recent movements</CardTitle>
          </CardHeader>
          <CardContent>
            {d.recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity yet.</p>
            ) : (
              <ul className="divide-y text-sm">
                {d.recent.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0 truncate">
                      <span className="font-mono text-xs text-primary">{e.vin}</span>
                      <span className="ml-2 text-muted-foreground">{e.model}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">
                      {e.stage}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
