import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Store } from "lucide-react";
import { getSession } from "@/lib/auth";
import {
  getDistributorInfo,
  getChildDealerDetail,
} from "@/lib/services/distributor-allocation";
import { getChildDealerVehicles } from "@/lib/services/dealer-stock";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { PartyProfileCard } from "@/modules/portal/party-profile-card";
import { VehicleThumb } from "@/components/vehicle-art";
import {
  VEHICLE_STATUS_LABELS,
  VEHICLE_STATUS_COLORS,
  type VehicleStatus,
} from "@/modules/dms/vehicles/schema";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Dealer · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function ChildDealerDetailPage({
  params,
}: {
  params: Promise<{ dealerId: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const info = await getDistributorInfo(session.dealerId);
  if (!info?.isDistributor) redirect("/portal/network");

  const { dealerId } = await params;
  const d = await getChildDealerDetail(info.id, dealerId);
  if (!d) notFound();

  // Finished goods (vehicles) this dealer currently holds / has incoming.
  const vehicles = await getChildDealerVehicles(info.id, dealerId);

  const stats: StatItem[] = [
    { label: "Vehicles", value: vehicles.length, color: "blue" },
    { label: "Part lines", value: d.stock.length },
    { label: "Open requests", value: d.requests.length, color: "amber" },
  ];

  return (
    <>
      <div className="mb-1">
        <Link
          href="/portal/network"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> My Dealers
        </Link>
      </div>
      <PageHeader
        title={d.name}
        subtitle={`${d.code}${d.city ? ` · ${d.city}${d.state ? `, ${d.state}` : ""}` : ""}`}
        actions={
          <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Store className="size-5" />
          </span>
        }
      />

      <div className="space-y-5">
        <StatCards items={stats} count={3} />

        <PartyProfileCard
          title="Dealer profile"
          profile={{
            code: d.code,
            legalName: d.legalName,
            gstin: d.gstin,
            contactPerson: d.contactPerson,
            phone: d.phone,
            email: d.email,
            addressLine1: d.addressLine1,
            addressLine2: d.addressLine2,
            city: d.city,
            state: d.state,
            postalCode: d.postalCode,
            country: d.country,
          }}
        />

        {/* Open requests from this dealer */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Open requests</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            {d.requests.length === 0 ? (
              <p className="px-6 py-6 text-center text-sm text-muted-foreground">
                No open requests from this dealer.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Request</th>
                    <th className="p-3 font-medium">Items</th>
                    <th className="p-3 font-medium">Status</th>
                    <th className="p-3 font-medium">Raised</th>
                  </tr>
                </thead>
                <tbody>
                  {d.requests.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="p-3 font-mono text-xs">{r.name}</td>
                      <td className="p-3 text-muted-foreground">
                        {r.lines
                          .filter((l) => l.outstanding > 0)
                          .map((l) => `${l.itemName} ×${l.outstanding}`)
                          .join(", ") || "—"}
                      </td>
                      <td className="p-3">
                        <Badge variant="outline">{r.status}</Badge>
                      </td>
                      <td className="p-3 whitespace-nowrap text-muted-foreground">
                        {fmtDateTime(r.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* Vehicles this dealer holds / has incoming (finished goods). */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Vehicles</CardTitle>
          </CardHeader>
          <CardContent>
            {vehicles.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                No vehicles with this dealer yet.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {vehicles.map((v) => {
                  const color = VEHICLE_STATUS_COLORS[v.status as VehicleStatus] ?? "#64748b";
                  const label = VEHICLE_STATUS_LABELS[v.status as VehicleStatus] ?? v.status;
                  return (
                    <Link
                      key={v.id}
                      href={`/portal/stock/vehicle/${v.id}`}
                      className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-sm transition-shadow hover:shadow-md"
                    >
                      <VehicleThumb imageUrl={v.imageUrl} model={v.model} color={v.color} className="size-12" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{v.model}</p>
                        {v.variant && (
                          <p className="truncate text-xs text-muted-foreground">{v.variant}</p>
                        )}
                        <p className="font-mono text-[11px] text-muted-foreground">{v.vin}</p>
                      </div>
                      <Badge
                        variant="secondary"
                        style={{ backgroundColor: `${color}22`, color }}
                        className="shrink-0 text-[10px] font-medium"
                      >
                        {v.held ? label : `Incoming`}
                      </Badge>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Parts & accessories this dealer holds */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Parts &amp; accessories</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            {d.stock.length === 0 ? (
              <p className="px-6 py-6 text-center text-sm text-muted-foreground">
                This dealer holds no stock yet.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Item</th>
                    <th className="p-3 text-right font-medium">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {d.stock.map((l) => (
                    <tr key={l.itemId} className="border-b last:border-0">
                      <td className="p-3">
                        <div className="font-medium">{l.itemName}</div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {l.itemCode}
                        </div>
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {l.qty} <span className="text-xs text-muted-foreground">{l.uom}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
