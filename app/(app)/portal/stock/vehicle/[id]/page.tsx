import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Car,
  Cpu,
  BatteryCharging,
  ShieldCheck,
  FileText,
  Warehouse,
  UserCheck,
  Truck,
  Building2,
  Store,
  ClipboardCheck,
  PackageCheck,
  Check,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerVehicleDetail } from "@/lib/services/dealer-stock";
import { getDistributorInfo, distributorChildDealers } from "@/lib/services/distributor-allocation";
import { PortalVehicleActions } from "@/modules/portal/portal-vehicle-actions";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  VEHICLE_STATUS_LABELS,
  VEHICLE_STATUS_COLORS,
  REGISTRATION_STATUS_LABELS,
  type VehicleStatus,
  type RegistrationStatus,
} from "@/modules/dms/vehicles/schema";
import { ActivityTimeline } from "@/components/activity-timeline";

// Icon per lifecycle stage — used on the activity timeline nodes.
const STAGE_ICON: Record<string, LucideIcon> = {
  IN_STOCK: Warehouse,
  ALLOCATED: UserCheck,
  IN_TRANSIT: Truck,
  AT_DISTRIBUTOR: Building2,
  AT_DEALER: Store,
  PDI_DONE: ClipboardCheck,
  DELIVERED: PackageCheck,
};

// Date-only (no time) for mfg / validity dates.
const fmtDate = (v: string) =>
  new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export const metadata = { title: "Vehicle · Seeka Motor" };
export const dynamic = "force-dynamic";

type Step = { label: string; icon: LucideIcon };
// The full journey, shown whole. A direct unit skips the distributor legs.
const DIRECT_STEPS: Step[] = [
  { label: "Allocated", icon: UserCheck },
  { label: "In transit", icon: Truck },
  { label: "At showroom", icon: Store },
  { label: "PDI passed", icon: ClipboardCheck },
  { label: "Delivered", icon: PackageCheck },
];
// A via-distributor unit shows both legs: to the distributor, then on to the
// dealer, then PDI + delivery.
const VIA_DIST_STEPS: Step[] = [
  { label: "To distributor", icon: UserCheck },
  { label: "In transit", icon: Truck },
  { label: "At distributor", icon: Building2 },
  { label: "To dealer", icon: UserCheck },
  { label: "In transit", icon: Truck },
  { label: "At showroom", icon: Store },
  { label: "PDI passed", icon: ClipboardCheck },
  { label: "Delivered", icon: PackageCheck },
];

function directIndex(status: string): number {
  switch (status) {
    case "ALLOCATED": return 0;
    case "IN_TRANSIT": return 1;
    case "AT_DEALER": return 2;
    case "PDI_DONE": return 3;
    case "DELIVERED":
    case "IN_SERVICE": return 4;
    default: return 0;
  }
}
// ALLOCATED and IN_TRANSIT appear on both legs — pastDistributor picks the 2nd.
function viaIndex(status: string, pastDistributor: boolean): number {
  switch (status) {
    case "ALLOCATED": return pastDistributor ? 3 : 0;
    case "IN_TRANSIT": return pastDistributor ? 4 : 1;
    case "AT_DISTRIBUTOR": return 2;
    case "AT_DEALER": return 5;
    case "PDI_DONE": return 6;
    case "DELIVERED":
    case "IN_SERVICE": return 7;
    default: return 0;
  }
}

function Attr({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="mt-0.5 font-medium">{value || "—"}</p>
    </div>
  );
}

function InfoCard({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Icon className="size-4 text-muted-foreground" /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
        {children}
      </CardContent>
    </Card>
  );
}

export default async function PortalVehicleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { id } = await params;
  const v = await getDealerVehicleDetail(session.dealerId, id);
  if (!v) notFound();

  // A distributor can allocate an at-distributor unit to one of its dealers.
  const info = await getDistributorInfo(session.dealerId);
  const isDistributor = !!info?.isDistributor;
  const childDealers =
    isDistributor && v.status === "AT_DISTRIBUTOR"
      ? (await distributorChildDealers(session.dealerId)).map((d) => ({ id: d.id, name: d.name }))
      : [];

  const color = VEHICLE_STATUS_COLORS[v.status as VehicleStatus] ?? "#64748b";
  const statusLabel = VEHICLE_STATUS_LABELS[v.status as VehicleStatus] ?? v.status;
  const steps = v.viaDistributor ? VIA_DIST_STEPS : DIRECT_STEPS;
  const curIdx = v.viaDistributor
    ? viaIndex(v.status, v.pastDistributor)
    : directIndex(v.status);

  return (
    <>
      <div className="mb-1">
        <Link
          href="/portal/stock"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> My Stock
        </Link>
      </div>
      <PageHeader
        title={`${v.model}${v.variant ? ` · ${v.variant}` : ""}`}
        subtitle={v.vin}
        actions={
          <div className="flex items-center gap-2">
            <Badge
              variant="secondary"
              style={{ backgroundColor: `${color}22`, color }}
              className="font-medium"
            >
              {v.held ? statusLabel : `Incoming · ${statusLabel}`}
            </Badge>
            {/* Only the vehicle's current holder can act on it. A distributor
                tracking a unit now at one of its dealers sees no actions. */}
            {v.isHolder && (
              <PortalVehicleActions
                vehicleId={v.id}
                status={v.status}
                isDistributor={isDistributor}
                childDealers={childDealers}
                warrantyPlanId={v.warrantyPlanId}
              />
            )}
          </div>
        }
      />

      {/* Read-only tracking notice when the viewer isn't the holder. */}
      {!v.isHolder && (
        <div className="mb-5 flex items-center gap-2 rounded-lg border bg-muted/40 px-4 py-2.5 text-sm text-muted-foreground">
          <Store className="size-4" />
          This vehicle is now with <span className="font-medium text-foreground">{v.holderName ?? "your dealer"}</span> — you&apos;re tracking its progress. Only they can act on it.
        </div>
      )}

      <div className="space-y-5">
        {/* Lifecycle tracker */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Where it is in its journey</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex min-w-0 items-start overflow-x-auto">
              {steps.map((s, i) => {
                const done = i < curIdx;
                const current = i === curIdx;
                const Icon = done ? Check : s.icon;
                return (
                  <div key={s.label} className="flex min-w-[64px] flex-1 flex-col items-center">
                    <div className="flex w-full items-center">
                      <span
                        className={`h-0.5 flex-1 rounded-full ${i === 0 ? "opacity-0" : i <= curIdx ? "bg-primary" : "bg-border"}`}
                      />
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center rounded-full border-2 ${
                          done
                            ? "border-primary bg-primary text-primary-foreground"
                            : current
                              ? "border-primary bg-primary/10 text-primary ring-4 ring-primary/15"
                              : "border-border bg-background text-muted-foreground"
                        }`}
                      >
                        <Icon className="size-[18px]" />
                      </span>
                      <span
                        className={`h-0.5 flex-1 rounded-full ${i === steps.length - 1 ? "opacity-0" : i < curIdx ? "bg-primary" : "bg-border"}`}
                      />
                    </div>
                    <span
                      className={`mt-2 text-center text-[11px] leading-tight ${current ? "font-semibold text-foreground" : "font-medium text-muted-foreground"}`}
                    >
                      {s.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          {/* Image */}
          <div className="space-y-3">
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border bg-gradient-to-br from-muted/60 to-muted/20">
              {v.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={v.imageUrl} alt={v.model} className="size-full object-cover" />
              ) : (
                <Car className="size-20 text-muted-foreground/25" />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {v.color && <Badge variant="secondary">{v.color}</Badge>}
              <Badge variant="outline">
                {v.rtoRequired ? "RTO registration" : "Non-RTO"}
              </Badge>
              {v.batterySoH != null && (
                <Badge variant="outline">Battery {v.batterySoH}%</Badge>
              )}
            </div>
          </div>

          {/* Info cards */}
          <div className="space-y-4">
            <InfoCard icon={Car} title="Identity">
              <Attr label="VIN" value={<span className="font-mono text-xs">{v.vin}</span>} />
              <Attr label="Chassis no." value={v.chassisNo} />
              <Attr label="Key no." value={v.keyNo} />
              <Attr label="Model" value={v.model} />
              <Attr label="Variant" value={v.variant} />
              <Attr label="Colour" value={v.color} />
              <Attr label="Mfg date" value={v.mfgDate ? fmtDate(v.mfgDate) : null} />
            </InfoCard>

            <InfoCard icon={Cpu} title="EV powertrain">
              <Attr label="Motor serial" value={v.motorSerial} />
              <Attr label="Controller serial" value={v.controllerSerial} />
              <Attr label="Inverter serial" value={v.inverterSerial} />
              <Attr label="Battery serial" value={v.batterySerial} />
              <Attr label="BMS serial" value={v.bmsSerial} />
              <Attr label="Charger serial" value={v.chargerSerial} />
              <Attr
                label="Battery health"
                value={v.batterySoH != null ? `${v.batterySoH}%` : null}
              />
            </InfoCard>

            {v.rtoRequired && (
              <InfoCard icon={FileText} title="RTO registration">
                <Attr
                  label="Status"
                  value={
                    REGISTRATION_STATUS_LABELS[
                      v.registrationStatus as RegistrationStatus
                    ] ?? v.registrationStatus
                  }
                />
                <Attr label="Registration no." value={v.registrationNo} />
                <Attr label="RTO office" value={v.rtoOffice} />
              </InfoCard>
            )}

            <InfoCard icon={ShieldCheck} title="Insurance & warranty">
              <Attr label="Insurer" value={v.insurer} />
              <Attr label="Policy no." value={v.insurancePolicyNo} />
              <Attr
                label="Valid till"
                value={v.insuranceValidTill ? fmtDate(v.insuranceValidTill) : null}
              />
              <Attr label="Warranty plan" value={v.warrantyPlanName} />
            </InfoCard>
          </div>
        </div>

        {/* Activity timeline */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <BatteryCharging className="size-4 text-muted-foreground" /> Activity
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ActivityTimeline
              emptyMessage="No movements recorded yet."
              items={v.timeline.map((e) => ({
                id: e.id,
                title: VEHICLE_STATUS_LABELS[e.stage as VehicleStatus] ?? e.stage,
                at: e.at,
                meta: e.byUser,
                note: e.note,
                color: VEHICLE_STATUS_COLORS[e.stage as VehicleStatus],
                icon: STAGE_ICON[e.stage],
              }))}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
