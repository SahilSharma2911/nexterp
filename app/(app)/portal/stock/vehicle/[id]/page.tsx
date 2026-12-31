import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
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
  SquarePen,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerVehicleDetail } from "@/lib/services/dealer-stock";
import { portalGetVehiclePdi, portalGetPdiDraft } from "@/lib/services/portal-vehicle";
import { getDistributorInfo, distributorChildDealers } from "@/lib/services/distributor-allocation";
import { PortalVehicleActions } from "@/modules/portal/portal-vehicle-actions";
import { PortalVehicleTabs } from "@/modules/portal/portal-vehicle-tabs";
import { PortalVehicleDocuments } from "@/modules/portal/portal-vehicle-documents";
import { PortalPdiDashboard } from "@/modules/portal/portal-pdi-dashboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";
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

// Warranty coverage display helpers.
const WARRANTY_COMPONENT: Record<string, string> = {
  VEHICLE: "Bumper-to-bumper",
  POWERTRAIN: "Powertrain",
  BATTERY: "Battery",
  MOTOR: "Motor",
  CONTROLLER: "Controller",
  CHARGER: "On-board charger",
  CORROSION: "Corrosion",
};
const warrantyComponentLabel = (c: string) => WARRANTY_COMPONENT[c] ?? c;
const fmtMonths = (m: number) => (m % 12 === 0 ? `${m / 12} yr` : `${m} mo`);
// Expiry = start + N months, as a date-only string.
const expiryOf = (startIso: string, months: number) => {
  const d = new Date(startIso);
  d.setMonth(d.getMonth() + months);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
const kmLabel = (km: number | null) => (km ? `${km.toLocaleString("en-IN")} km` : "Unlimited km");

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

// Spec-sheet row: label on the left, value on the right.
function Attr({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value || "—"}</span>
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
      <CardContent className="divide-y py-0 text-sm">{children}</CardContent>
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
  const pdi = await portalGetVehiclePdi(session.dealerId, id);
  const pdiDraft = await portalGetPdiDraft(session.dealerId, id);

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

  // Only the holder can act. The single relevant action lives in its own tab:
  // Run PDI → PDI tab, Deliver → Handover tab, everything else (receive /
  // allocate-on) → Overview. Open the page on whichever tab holds the next step.
  const actionTab =
    v.isHolder && v.status === "AT_DEALER"
      ? "pdi"
      : v.isHolder && v.status === "PDI_DONE"
        ? "handover"
        : "overview";
  const actions = v.isHolder ? (
    <div className="flex flex-wrap items-center gap-2">
      <Button asChild variant={v.detailsComplete ? "outline" : "default"} size="sm">
        <Link href={`/portal/stock/vehicle/${v.id}/identity`}>
          <SquarePen className="size-4" />
          {v.detailsComplete ? "Edit details" : "Complete details"}
        </Link>
      </Button>
      <PortalVehicleActions
        vehicleId={v.id}
        status={v.status}
        isDistributor={isDistributor}
        childDealers={childDealers}
        pdiDraft={pdiDraft}
      />
    </div>
  ) : null;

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
      {/* Header bar — image + identity + metrics, like the staff vehicle page,
          and it stays above the tabs so the page never looks empty. */}
      <Card className="mb-4">
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative flex h-28 w-full shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-br from-muted/60 to-muted/20 sm:h-20 sm:w-32">
            {v.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={v.imageUrl} alt={v.model} className="size-full object-cover" />
            ) : (
              <Car className="size-10 text-muted-foreground/25" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <Badge
              variant="secondary"
              style={{ backgroundColor: `${color}22`, color }}
              className="font-medium"
            >
              {v.held ? statusLabel : `Incoming · ${statusLabel}`}
            </Badge>
            <h1 className="mt-1.5 truncate font-mono text-xl font-semibold tracking-tight">
              {v.vin}
            </h1>
            <p className="truncate text-sm text-muted-foreground">
              {`${v.model}${v.variant ? ` · ${v.variant}` : ""}`}
            </p>
          </div>

          <div className="flex gap-6 sm:border-l sm:pl-6">
            <div>
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                SoH
              </p>
              <p className="mt-0.5 text-base font-semibold tabular-nums">
                {v.batterySoH != null ? `${v.batterySoH}%` : "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Selling
              </p>
              <p className="mt-0.5 text-base font-semibold tabular-nums">
                {fmtMoney(v.sellingRate)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Stage
              </p>
              <p className="mt-0.5 text-base font-semibold">{statusLabel}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Read-only tracking notice when the viewer isn't the holder. */}
      {!v.isHolder && (
        <div className="mb-5 flex items-center gap-2 rounded-lg border bg-muted/40 px-4 py-2.5 text-sm text-muted-foreground">
          <Store className="size-4" />
          This vehicle is now with <span className="font-medium text-foreground">{v.holderName ?? "your dealer"}</span> — you&apos;re tracking its progress. Only they can act on it.
        </div>
      )}

      <PortalVehicleTabs
        defaultTab={actionTab}
        action={actions}
        overview={
          <>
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
                      <div key={i} className="flex min-w-[64px] flex-1 flex-col items-center">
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

            <div className="space-y-4">
              {/* Quick badges (image now lives in the header bar above). */}
              <div className="flex flex-wrap gap-2">
                {v.color && <Badge variant="secondary">{v.color}</Badge>}
                <Badge variant="outline">
                  {v.rtoRequired ? "RTO registration" : "Non-RTO"}
                </Badge>
                {v.batterySoH != null && (
                  <Badge variant="outline">Battery {v.batterySoH}%</Badge>
                )}
              </div>

              {/* Spec cards — tiled dashboard grid, not a stacked column. */}
              <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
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

                <InfoCard icon={ShieldCheck} title="Insurance">
                  <Attr label="Insurer" value={v.insurer} />
                  <Attr label="Policy no." value={v.insurancePolicyNo} />
                  <Attr
                    label="Valid till"
                    value={v.insuranceValidTill ? fmtDate(v.insuranceValidTill) : null}
                  />
                </InfoCard>
              </div>
            </div>

            {/* Warranty — the issued certificate once delivered, otherwise the
                plan's intended coverage. */}
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
                  <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
                  Warranty
                  {v.warrantyRegistration ? (
                    <Badge
                      variant="secondary"
                      className="bg-emerald-500/15 font-mono text-[11px] text-emerald-600 dark:text-emerald-400"
                    >
                      Registered · {v.warrantyRegistration.certNo}
                    </Badge>
                  ) : v.warranty ? (
                    <span className="font-normal text-muted-foreground">
                      · {v.warranty.planName}
                      <span className="ml-1 text-xs">(activates on delivery)</span>
                    </span>
                  ) : null}
                </CardTitle>
                {v.warrantyRegistration && (
                  <Link
                    href={`/portal/warranties/${v.warrantyRegistration.id}`}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    View certificate <ArrowRight className="size-3.5" />
                  </Link>
                )}
              </CardHeader>
              <CardContent>
                {v.warrantyRegistration ? (
                  <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      Registered on {fmtDate(v.warrantyRegistration.deliveryDate)}.
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {v.warrantyRegistration.coverages.map((c, i) => (
                        <div key={i} className="rounded-xl border bg-gradient-to-b from-emerald-500/5 to-transparent p-3">
                          <p className="text-sm font-medium">{warrantyComponentLabel(c.component)}</p>
                          <p className="mt-1 text-xl font-bold tabular-nums">{fmtMonths(c.months)}</p>
                          <p className="text-xs text-muted-foreground">
                            {kmLabel(c.kmLimit)}
                            {c.soHThreshold != null ? ` · SoH ≥ ${c.soHThreshold}%` : ""}
                          </p>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Covered till {expiryOf(c.startDate, c.months)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : v.warranty && v.warranty.coverages.length > 0 ? (
                  <div className="space-y-3">
                    {v.warranty.description && (
                      <p className="text-sm text-muted-foreground">{v.warranty.description}</p>
                    )}
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {v.warranty.coverages.map((c, i) => (
                        <div key={i} className="rounded-xl border bg-gradient-to-b from-muted/40 to-transparent p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium">{warrantyComponentLabel(c.component)}</p>
                            {c.transferable && (
                              <Badge variant="secondary" className="text-[10px]">Transferable</Badge>
                            )}
                          </div>
                          <p className="mt-1 text-xl font-bold tabular-nums">{fmtMonths(c.months)}</p>
                          <p className="text-xs text-muted-foreground">
                            {kmLabel(c.kmLimit)}
                            {c.soHThreshold != null ? ` · SoH ≥ ${c.soHThreshold}%` : ""}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {v.warrantyPlanName
                      ? `${v.warrantyPlanName} — coverage details not set.`
                      : "Standard OEM coverage applies — set by Seeka at allocation."}
                  </p>
                )}
              </CardContent>
            </Card>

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
          </>
        }
        dispatch={
          v.transporter ||
          v.dispatchVehicleNo ||
          v.dispatchDocketNo ||
          v.ewayBillNo ||
          v.dispatchDate ||
          v.expectedArrival ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Truck className="size-4 text-muted-foreground" /> Dispatch &amp; logistics
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {v.transporter && <Attr label="Transporter" value={v.transporter} />}
                {v.dispatchVehicleNo && (
                  <Attr label="Vehicle / truck no." value={v.dispatchVehicleNo} />
                )}
                {v.dispatchDocketNo && (
                  <Attr label="LR / docket no." value={v.dispatchDocketNo} />
                )}
                {v.ewayBillNo && <Attr label="E-way bill no." value={v.ewayBillNo} />}
                {v.dispatchDate && (
                  <Attr label="Dispatched on" value={fmtDate(v.dispatchDate)} />
                )}
                {v.expectedArrival && (
                  <Attr label="Expected arrival" value={fmtDate(v.expectedArrival)} />
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                Not dispatched yet — transporter, truck, LR/e-way and dates appear here once Seeka
                ships the unit.
              </CardContent>
            </Card>
          )
        }
        documents={
          <PortalVehicleDocuments
            vehicleId={id}
            initial={v.documents}
            canEdit={v.isHolder}
            packingSlipHref={
              v.dispatchDate ||
              ["IN_TRANSIT", "AT_DISTRIBUTOR", "AT_DEALER", "PDI_DONE", "DELIVERED"].includes(
                v.status,
              )
                ? `/portal/stock/vehicle/${id}/packing-slip`
                : null
            }
          />
        }
        pdi={
          pdi ? (
            <PortalPdiDashboard pdi={pdi} />
          ) : (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                {v.status === "AT_DEALER"
                  ? "No inspection yet — use Run PDI to start the pre-delivery inspection."
                  : v.held
                    ? "No PDI recorded for this vehicle."
                    : "The pre-delivery inspection happens once the vehicle arrives at your showroom."}
              </CardContent>
            </Card>
          )
        }
        handover={
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <PackageCheck className="size-4 text-muted-foreground" /> Customer delivery
                </CardTitle>
              </CardHeader>
              <CardContent>
                {v.status === "DELIVERED" ? (
                  <div className="flex items-center gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3 text-sm">
                    <PackageCheck className="size-5 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      Delivered to{" "}
                      <span className="font-medium">{v.customerName ?? "the customer"}</span>
                      {v.deliveredAt ? ` on ${fmtDate(v.deliveredAt)}` : ""}.
                    </span>
                  </div>
                ) : v.status === "PDI_DONE" ? (
                  <p className="text-sm text-muted-foreground">
                    PDI passed — the vehicle is ready for customer handover. Use{" "}
                    <span className="font-medium text-foreground">Deliver</span> to complete the
                    sale.
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Handover opens once the vehicle passes its pre-delivery inspection.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        }
      />
    </>
  );
}
