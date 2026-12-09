"use client";

import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Truck,
  Wallet,
  Wrench,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IndiaChoropleth } from "@/components/analytics/india-choropleth";
import { TrendChart } from "@/components/analytics/trend-chart";
import { fmtMoney, fmtQty } from "@/lib/format";

export type DealerDashboardData = {
  total: number;
  active: number;
  vehiclesAssigned: number;
  delivered: number;
  deliveredValue: number;
  openDemand: number;
  byRegion: { name: string; value: number }[];
  topByValue: { name: string; value: number }[];
  deliveries: { name: string; value: number }[];
  aftersales: {
    openJobs: number;
    qcPending: number;
    activeWarranties: number;
    expiringWarranties: number;
    openRecalls: number;
    affectedVehicles: number;
  };
};

export function DealerDashboard({ d }: { d: DealerDashboardData }) {
  const aftersales: StatItem[] = [
    {
      label: "Open job cards",
      value: d.aftersales.openJobs,
      icon: Wrench,
      tone: d.aftersales.openJobs > 0 ? "warning" : "default",
      href: "/dms/job-cards",
      sub: `${d.aftersales.qcPending} awaiting QC`,
    },
    {
      label: "Active warranties",
      value: d.aftersales.activeWarranties,
      icon: ShieldCheck,
      tone: "positive",
      href: "/dms/warranties",
      sub: `${d.aftersales.expiringWarranties} expiring ≤ 90 days`,
    },
    {
      label: "Open recalls",
      value: d.aftersales.openRecalls,
      icon: AlertTriangle,
      tone: d.aftersales.openRecalls > 0 ? "negative" : "default",
      href: "/dms/recalls",
      sub: `${d.aftersales.affectedVehicles} vehicles affected`,
    },
    {
      label: "Delivered value",
      value: fmtMoney(d.deliveredValue),
      icon: Wallet,
      sub: "sold through the network",
    },
  ];
  const kpis: StatItem[] = [
    {
      label: "Dealers & distributors",
      value: d.active,
      icon: Building2,
      color: "blue",
      href: "/dms/dealers",
      sub: `${d.total} on record`,
    },
    {
      label: "Vehicles assigned",
      value: fmtQty(d.vehiclesAssigned),
      icon: Truck,
      href: "/dms/dealer-stock",
      sub: "allocated across the network",
    },
    {
      label: "Delivered",
      value: fmtQty(d.delivered),
      icon: CheckCircle2,
      tone: "positive",
      sub: `${fmtMoney(d.deliveredValue)} sold through dealers`,
    },
    {
      label: "Open demand",
      value: fmtQty(d.openDemand),
      icon: Wallet,
      tone: d.openDemand > 0 ? "warning" : "default",
      href: "/dms/allocation",
      sub: "requested, not yet fulfilled",
    },
  ];

  const topMax = Math.max(1, ...d.topByValue.map((t) => t.value));

  return (
    <div className="space-y-4">
      <StatCards items={kpis} count={4} />

      <div className="space-y-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Aftersales
        </p>
        <StatCards items={aftersales} count={4} />
      </div>

      <TrendChart title="Deliveries through dealers · last 6 months" data={d.deliveries} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        {/* India map — dealers by state */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <MapPin className="size-4" /> Dealer network by state
            </CardTitle>
          </CardHeader>
          <CardContent>
            {d.byRegion.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No dealer locations with a state set yet.
              </p>
            ) : (
              <IndiaChoropleth
                items={d.byRegion.map((r) => ({ state: r.name, value: r.value }))}
                valueLabel="dealers"
              />
            )}
          </CardContent>
        </Card>

        {/* Top dealers by ₹ delivered */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Top dealers by sales</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {d.topByValue.length === 0 && (
              <p className="text-sm text-muted-foreground">No sales through dealers yet.</p>
            )}
            {d.topByValue.map((t) => (
              <div key={t.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate pr-2 font-medium">{t.name}</span>
                  <span className="tabular-nums text-muted-foreground">{fmtMoney(t.value)}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${(t.value / topMax) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
