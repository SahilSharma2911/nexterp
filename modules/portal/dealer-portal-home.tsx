"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Boxes,
  Building2,
  Car,
  ClipboardList,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  Receipt,
  Truck,
  User,
  Wrench,
} from "lucide-react";
import { api } from "@/lib/axios";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { TrendChart } from "@/components/analytics/trend-chart";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { StatusBadge } from "@/modules/dms/vehicles/columns";
import { ALLOCATION_STATUS_LABELS } from "@/modules/dms/allocation/schema";
import type { DealerDetail } from "@/modules/dms/dealers/schema";

function compactMoney(v: number) {
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  return fmtMoney(v);
}

const dash = <span className="text-muted-foreground">—</span>;

// The dealer's own self-service home. Same analytics as the internal dealer
// detail page, but read-only and with no links out to admin modules — a dealer
// can only see their own dealership (scoped server-side by session.dealerId).
export function DealerPortalHome({ firstName }: { firstName: string }) {
  const [d, setD] = useState<DealerDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<DealerDetail>("/portal/summary")
      .then(({ data }) => setD(data))
      .catch((e) => setError(e?.response?.data?.message ?? "Could not load your dealership."));
  }, []);

  // Welcome header shows immediately (like every other role's dashboard); the
  // dealership subtitle fills in once the data arrives.
  const header = (
    <div>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
        Welcome back, {firstName}.{" "}
        <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent dark:from-blue-400 dark:to-indigo-300">
          Your dealership, live.
        </span>
      </h1>
      {d && (
        <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
          {d.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={d.logoUrl} alt="" className="size-6 rounded object-cover" />
          ) : (
            <Building2 className="size-4" />
          )}
          {d.name} · <span className="font-mono text-xs">{d.code}</span>
          {d.disabled && (
            <Badge variant="secondary" className="ml-1">
              Inactive
            </Badge>
          )}
        </p>
      )}
    </div>
  );

  if (error) {
    return (
      <div className="space-y-4">
        {header}
        <div className="rounded-xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          {error}
        </div>
      </div>
    );
  }

  if (!d) {
    return (
      <div className="space-y-4">
        {header}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const address = [
    d.addressLine1,
    d.addressLine2,
    [d.city, d.state].filter(Boolean).join(", "),
    [d.postalCode, d.country].filter(Boolean).join(" "),
  ].filter(Boolean);

  const stats: StatItem[] = [
    { label: "Vehicles assigned", value: d.assigned, icon: Car, color: "blue" },
    {
      label: "Delivered",
      value: d.delivered,
      icon: PackageCheck,
      tone: "positive",
      sub: `${compactMoney(d.deliveredValue)} sold`,
    },
    { label: "In pipeline", value: d.pipeline, icon: Truck, sub: "allocated · in transit · at dealer" },
    {
      label: "Open demand",
      value: d.openDemand,
      icon: ClipboardList,
      tone: d.openDemand > 0 ? "warning" : undefined,
      sub: "units requested",
    },
  ];

  return (
    <div className="space-y-4">
      {header}

      <StatCards items={stats} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { href: "/portal/stock", label: "My Stock", desc: "What you hold now", icon: Boxes },
          { href: "/portal/products", label: "Vehicles", desc: "Ready-to-sell EVs", icon: Car },
          { href: "/portal/parts", label: "Spare Parts & Accessories", desc: "Catalogue & availability", icon: Wrench },
          { href: "/portal/requests", label: "My Requests", desc: "Ask for stock", icon: ClipboardList },
        ].map((l) => {
          const Icon = l.icon;
          return (
            <Link
              key={l.href}
              href={l.href}
              className="group flex items-center gap-3 rounded-xl border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Icon className="size-5" />
              </span>
              <span>
                <span className="block text-sm font-semibold">{l.label}</span>
                <span className="block text-xs text-muted-foreground">{l.desc}</span>
              </span>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <User className="size-4 text-muted-foreground" />
              Your details
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
            <Field icon={User} label="Contact person" value={d.contactPerson ?? dash} />
            <Field icon={Phone} label="Phone" value={d.phone ?? dash} />
            <Field icon={Mail} label="Email" value={d.email ?? dash} />
            <Field icon={Receipt} label="GSTIN / Tax ID" value={d.gstin ?? dash} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <MapPin className="size-4 text-muted-foreground" />
              Address
            </CardTitle>
          </CardHeader>
          <CardContent>
            {address.length ? (
              <address className="text-sm leading-relaxed not-italic">
                {address.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </address>
            ) : (
              dash
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CategoryBarChart
          title="My vehicles by stage"
          data={d.byStatus}
          emptyMessage="No vehicles assigned yet."
        />
        <TrendChart title="My deliveries · last 6 months" data={d.deliveriesByMonth} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <ClipboardList className="size-4 text-muted-foreground" />
            My open requests
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {d.demand.length === 0 ? (
            <p className="px-6 pb-5 text-sm text-muted-foreground">
              No pending allocation requests.
            </p>
          ) : (
            <ul className="divide-y">
              {d.demand.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                  <span className="font-mono text-xs text-muted-foreground">{a.name}</span>
                  <span className="font-medium">
                    {[a.model, a.variant].filter(Boolean).join(" ")}
                  </span>
                  <Badge variant="outline" className="text-muted-foreground">
                    {ALLOCATION_STATUS_LABELS[a.status]}
                  </Badge>
                  <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                    {a.qtyAllocated}/{a.qty} allocated ·{" "}
                    <span className="font-medium text-amber-600 dark:text-amber-400">
                      {Math.max(0, a.qty - a.qtyAllocated)} pending
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Car className="size-4 text-muted-foreground" />
            My vehicles
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {d.recentVehicles.length === 0 ? (
            <p className="px-6 pb-5 text-sm text-muted-foreground">
              No vehicles assigned to you yet.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">VIN</th>
                  <th className="p-3 font-medium">Model</th>
                  <th className="p-3 font-medium">Stage</th>
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 text-right font-medium">Selling price</th>
                  <th className="p-3 text-right font-medium">Delivered</th>
                </tr>
              </thead>
              <tbody>
                {d.recentVehicles.map((v) => (
                  <tr key={v.id} className="border-b last:border-0">
                    <td className="p-3 font-mono text-xs">{v.vin}</td>
                    <td className="p-3">{[v.model, v.variant].filter(Boolean).join(" ")}</td>
                    <td className="p-3">
                      <StatusBadge status={v.status} />
                    </td>
                    <td className="p-3">
                      {v.customer ? (
                        <Link href={`/crm/customers/${v.customer.id}`} className="font-medium text-primary hover:underline">
                          {v.customer.name}
                          <span className="block text-xs font-normal text-muted-foreground">{v.customer.mobile}</span>
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">Not sold yet</span>
                      )}
                    </td>
                    <td className="p-3 text-right tabular-nums">{fmtMoney(v.sellingRate)}</td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">
                      {v.deliveredAt ? fmtDateTime(v.deliveredAt) : dash}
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

function Field({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="font-medium">{value}</div>
      </div>
    </div>
  );
}
