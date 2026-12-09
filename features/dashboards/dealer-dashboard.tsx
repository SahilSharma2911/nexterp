"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Trophy,
  Truck,
  Wallet,
  Wrench,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IndiaChoropleth } from "@/components/analytics/india-choropleth";
import { TrendChart } from "@/components/analytics/trend-chart";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtMoney, fmtQty } from "@/lib/format";

const MEDAL = [
  "bg-gradient-to-br from-amber-300 to-amber-500 text-amber-950",
  "bg-gradient-to-br from-slate-200 to-slate-400 text-slate-800",
  "bg-gradient-to-br from-orange-300 to-orange-600 text-orange-950",
];

export type DealerDashboardData = {
  total: number;
  active: number;
  vehiclesAssigned: number;
  delivered: number;
  deliveredValue: number;
  pipeline: number;
  openDemand: number;
  byRegion: { name: string; value: number }[];
  leaderboard: { id: string; name: string; city: string | null; delivered: number; deliveredValue: number }[];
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

  return (
    <div className="space-y-4">
      <StatCards items={kpis} count={4} />

      <div className="space-y-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Aftersales
        </p>
        <StatCards items={aftersales} count={4} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <TrendChart title="Deliveries through dealers · last 6 months" data={d.deliveries} />
        <CategoryBarChart
          title="Network fleet status"
          data={[
            { name: "In pipeline", value: d.pipeline },
            { name: "Delivered", value: d.delivered },
            { name: "Open demand", value: d.openDemand },
          ]}
          colors={["#f59e0b", "#10b981", "#94a3b8"]}
          emptyMessage="No vehicles in the network yet."
          hrefFor={(n) =>
            n === "In pipeline"
              ? "/dms/dealer-stock"
              : n === "Delivered"
                ? "/dms/dealers"
                : "/dms/allocation"
          }
        />
      </div>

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

        {/* Dealer leaderboard — ranked by ₹ delivered */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Trophy className="size-4 text-amber-500" /> Dealer leaderboard
            </CardTitle>
            <Link href="/dms/dealers" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {d.leaderboard.length === 0 ? (
              <p className="text-sm text-muted-foreground">No sales through dealers yet.</p>
            ) : (
              d.leaderboard.slice(0, 6).map((r, i) => (
                <Link
                  key={r.id}
                  href={`/dms/dealers/${r.id}`}
                  className="flex items-center gap-3 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-muted/60"
                >
                  <span
                    className={
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold " +
                      (MEDAL[i] ?? "bg-muted text-muted-foreground")
                    }
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{r.name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {r.city ?? "—"} · {fmtQty(r.delivered)} delivered
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-bold tabular-nums">
                    {fmtMoney(r.deliveredValue)}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
