"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { VehicleArt } from "@/components/vehicle-art";
import { useRouter } from "next/navigation";
import {
  BatteryCharging,
  Building2,
  Calendar,
  Cpu,
  Gauge,
  ListChecks,
  MapPin,
  Palette,
  Pencil,
  Printer,
  FileText,
  ScanLine,
  ShieldCheck,
  ShieldAlert,
  Truck,
  Trash2,
  TrendingUp,
  Wallet,
  Wrench,
  BadgeIndianRupee,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useCanWrite } from "@/components/session-context";
import { MultiFileUpload } from "@/components/multi-file-upload";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import type { Transporter } from "@/modules/dms/transporters/schema";
import { toast } from "sonner";
import { Barcode } from "@/components/barcode";
import { HandoverTab } from "@/modules/dms/handover/handover-tab";
import { VehiclePdiTab } from "@/modules/dms/pdi/vehicle-pdi-tab";
import { VehicleGenealogy } from "@/features/genealogy/vehicle-genealogy";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { VEHICLE_STATUS_LABELS, REGISTRATION_STATUS_LABELS, type Vehicle } from "./schema";
import { StatusBadge } from "./columns";
import { useDeleteVehicle, useVehicle, useVehicleRelated } from "./queries";
import { VehicleLifecyclePanel } from "./vehicle-lifecycle-panel";

function compactMoney(v: number) {
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  return fmtMoney(v);
}

function sohClass(soh: number) {
  if (soh >= 80) return "text-emerald-600 dark:text-emerald-400";
  if (soh >= 60) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}

// Compact inline metric for the header.
function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div>
      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p className={cn("mt-0.5 text-base font-semibold tabular-nums", className)}>
        {value}
      </p>
    </div>
  );
}

// Warranty status at the top of a vehicle — the "attach a plan / register" call
// to action. Delivered vehicles without a formal registration are flagged so
// staff follow up and associate a plan.
function WarrantyBanner({ v }: { v: Vehicle }) {
  const delivered = v.status === "DELIVERED";
  const registered = !!v.warrantyRegistered;
  const covered = !!v.warrantyCovered;

  // Registered under a plan → nothing to nag about.
  if (registered) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
        <ShieldCheck className="size-4 shrink-0" />
        <span>
          <span className="font-medium">Warranty registered</span>
          {v.warrantyPlanName ? ` under ${v.warrantyPlanName}` : ""}.
        </span>
        <Link href={`/dms/warranties/vehicle/${v.id}`} className="ml-auto font-medium hover:underline">
          View warranty
        </Link>
      </div>
    );
  }

  // Delivered but no formal registration → warn (covered or not).
  if (delivered) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
        <ShieldAlert className="size-4 shrink-0" />
        <span>
          <span className="font-medium">No warranty plan registered.</span>{" "}
          {covered
            ? "Default coverage is active — attach a plan to issue the certificate."
            : "This delivered vehicle has no coverage — register a warranty."}
        </span>
        <Link
          href={`/dms/warranties/register?vehicle=${v.id}`}
          className="ml-auto font-medium hover:underline"
        >
          Register warranty
        </Link>
      </div>
    );
  }

  // Not delivered yet — if a plan is attached, reassure it'll auto-register.
  if (v.warrantyPlanName) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-4 py-2.5 text-sm text-muted-foreground">
        <ShieldCheck className="size-4 shrink-0" />
        <span>
          Plan <span className="font-medium text-foreground">{v.warrantyPlanName}</span> attached —
          it auto-registers when this vehicle is delivered.
        </span>
      </div>
    );
  }
  return null;
}

// Compact icon-led label/value for the detail cards.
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
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        <Icon className="size-3.5" />
        {label}
      </p>
      <p className="mt-0.5 truncate text-sm font-medium">{value}</p>
    </div>
  );
}

// A single label → value line in a spec sheet. Empty values read as a faint
// "Not recorded" rather than a bare dash, so partially-filled cards still look
// intentional instead of broken.
function SpecRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
}) {
  const empty = value == null || value === "";
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4 shrink-0 opacity-60" />
        {label}
      </span>
      <span
        className={cn(
          "min-w-0 truncate text-right text-sm",
          empty ? "italic text-muted-foreground/50" : "font-medium",
        )}
      >
        {empty ? "Not recorded" : value}
      </span>
    </div>
  );
}

function SpecSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground/70 uppercase">
        {title}
      </p>
      <div className="divide-y rounded-lg border bg-muted/20">{children}</div>
    </div>
  );
}

export function VehicleDetail({ vehicleId }: { vehicleId: string }) {
  const router = useRouter();
  const canWrite = useCanWrite("dms");
  const { data: v, isLoading } = useVehicle(vehicleId);
  const del = useDeleteVehicle();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [tab, setTab] = useState("overview");

  if (isLoading || !v) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const dash = <span className="text-muted-foreground">—</span>;
  const subtitle = [v.model, v.variant, v.color].filter(Boolean).join(" · ");
  // How much of the vehicle identity has been captured — drives the "N/M
  // captured" chip and the complete-details nudge on the powertrain card.
  const detailFields = [
    v.motorSerial,
    v.controllerSerial,
    v.inverterSerial,
    v.batterySerial,
    v.bmsSerial,
    v.chargerSerial,
    v.batterySoH,
    v.color,
    v.chassisNo,
    v.keyNo,
  ];
  const detailTotal = detailFields.length;
  const detailCaptured = detailFields.filter(
    (x) => x != null && x !== "",
  ).length;
  // PDI & delivery belong to the dealer (done in their portal) — staff only
  // create → attach plan → dispatch. So on the staff page the PDI & Handover
  // tabs are ALWAYS view-only: staff watch what the dealer did, never act.
  const dealerHeld = true;

  return (
    <div className="space-y-4">
      {/* Actions */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {/* Job cards are out of scope — hide the "Service history" action.
        <Button asChild variant="outline" size="sm">
          <Link href={`/dms/job-cards?vehicle=${v.id}`}>
            <Wrench className="size-4" />
            Service history
          </Link>
        </Button>
        */}
        <Button asChild variant="outline" size="sm">
          <Link href={`/dms/warranties/vehicle/${v.id}`}>
            <ShieldCheck className="size-4" />
            Warranty
          </Link>
        </Button>
        {canWrite && (
          <>
            {/* Job cards are out of scope — hide the "New Job Card" action.
            <Button asChild size="sm">
              <Link href={`/dms/job-cards/new?vehicle=${v.id}`}>
                <Wrench className="size-4" />
                New Job Card
              </Link>
            </Button>
            */}
            <Button asChild variant="outline" size="sm">
              <Link href={`/dms/vehicles/${v.id}/edit`}>
                <Pencil className="size-4" />
                Edit
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-destructive"
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2 className="size-4" />
              Delete
            </Button>
          </>
        )}
      </div>

      <WarrantyBanner v={v} />

      {/* Compact header: image + identity + inline metrics */}
      <Card>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative h-28 w-full shrink-0 overflow-hidden rounded-lg border bg-gradient-to-b from-blue-50/70 to-slate-100 sm:h-20 sm:w-32 dark:from-slate-800 dark:to-slate-900">
            {v.imageUrl ? (
              <Image
                src={v.imageUrl}
                alt={v.vin}
                fill
                sizes="(min-width: 640px) 128px, 100vw"
                className="object-cover"
                unoptimized
              />
            ) : (
              <span className="flex h-full items-center justify-center px-2">
                <VehicleArt model={v.model} color={v.color} className="max-h-full" />
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <StatusBadge status={v.status} />
            <h1 className="mt-1.5 truncate font-mono text-xl font-semibold tracking-tight">
              {v.vin}
            </h1>
            <p className="truncate text-sm text-muted-foreground">{subtitle}</p>
          </div>

          <div className="flex gap-6 sm:border-l sm:pl-6">
            <Stat
              label="SoH"
              value={v.batterySoH != null ? `${v.batterySoH}%` : "—"}
              className={
                v.batterySoH != null ? sohClass(v.batterySoH) : undefined
              }
            />
            <Stat label="Selling" value={compactMoney(v.sellingRate)} />
            <Stat
              label="Stage"
              value={
                <span className="text-sm">{VEHICLE_STATUS_LABELS[v.status]}</span>
              }
            />
          </div>
        </CardContent>
      </Card>

      {/* Content */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="dispatch">Dispatch</TabsTrigger>
          <TabsTrigger value="pdi">PDI</TabsTrigger>
          <TabsTrigger value="handover">Handover</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <VehicleLifecyclePanel vehicleId={v.id} />

          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Cpu className="size-4 text-muted-foreground" />
                  Vehicle details
                </CardTitle>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-medium",
                    detailCaptured === detailTotal
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {detailCaptured}/{detailTotal} captured
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <SpecSection title="Powertrain">
                <SpecRow icon={Cpu} label="Motor serial" value={v.motorSerial} />
                <SpecRow icon={Cpu} label="Controller serial" value={v.controllerSerial} />
                <SpecRow icon={Cpu} label="Inverter serial" value={v.inverterSerial} />
              </SpecSection>

              <SpecSection title="Battery system">
                <SpecRow icon={BatteryCharging} label="Battery serial" value={v.batterySerial} />
                <SpecRow icon={BatteryCharging} label="BMS serial" value={v.bmsSerial} />
                <SpecRow icon={BatteryCharging} label="Charger serial" value={v.chargerSerial} />
                <SpecRow
                  icon={Gauge}
                  label="Battery SoH"
                  value={
                    v.batterySoH == null ? null : (
                      <span className={cn(sohClass(v.batterySoH))}>{v.batterySoH}%</span>
                    )
                  }
                />
              </SpecSection>

              <SpecSection title="Identity">
                <SpecRow icon={Palette} label="Colour" value={v.color} />
                <SpecRow icon={Cpu} label="Chassis no." value={v.chassisNo} />
                <SpecRow icon={Cpu} label="Key no." value={v.keyNo} />
              </SpecSection>

              {detailCaptured < detailTotal && canWrite && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed bg-muted/30 px-3 py-2.5">
                  <p className="text-xs text-muted-foreground">
                    {detailTotal - detailCaptured} field
                    {detailTotal - detailCaptured === 1 ? "" : "s"} still blank — fill in
                    serials &amp; identity before handover.
                  </p>
                  <Button asChild size="sm" variant="outline" className="shrink-0">
                    <Link href={`/dms/vehicles/${v.id}/edit`}>
                      <Pencil className="size-4" />
                      Complete details
                    </Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <VehicleGenealogy vehicleId={v.id} />

          {v.specifications && v.specifications.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ListChecks className="size-4 text-muted-foreground" />
                  Specifications
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                {v.specifications.map((s, i) => (
                  <div key={i} className="min-w-0">
                    <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      {s.label}
                    </p>
                    <p className="mt-0.5 text-sm font-medium">
                      {s.value || dash}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BadgeIndianRupee className="size-4 text-muted-foreground" />
                Commercial
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Field
                icon={MapPin}
                label="Location"
                value={
                  v.warehouseId && v.warehouse ? (
                    <Link
                      href={`/stock/warehouses/${v.warehouseId}`}
                      className="text-primary hover:underline"
                    >
                      {v.warehouse}
                    </Link>
                  ) : (
                    dash
                  )
                }
              />
              <Field
                icon={Building2}
                label="Dealer"
                value={
                  v.dealerId && v.dealer ? (
                    <Link
                      href={`/dms/dealers/${v.dealerId}`}
                      className="text-primary hover:underline"
                    >
                      {v.dealer}
                    </Link>
                  ) : (
                    dash
                  )
                }
              />
              <div className="grid grid-cols-2 gap-4">
                <Field
                  icon={Wallet}
                  label="Purchase"
                  value={fmtMoney(v.purchaseRate)}
                />
                <Field
                  icon={TrendingUp}
                  label="Selling"
                  value={fmtMoney(v.sellingRate)}
                />
              </div>
              <Field
                icon={Calendar}
                label="Mfg date"
                value={v.mfgDate ? fmtDateTime(v.mfgDate) : dash}
              />
              {v.remarks && (
                <Field icon={Pencil} label="Remarks" value={v.remarks} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">RTO registration &amp; insurance</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Field
                icon={ShieldCheck}
                label="RTO registration"
                value={
                  !v.rtoRequired ? (
                    <span className="text-muted-foreground">Non-RTO model — no registration needed</span>
                  ) : (
                    <span
                      className={
                        v.registrationStatus === "REGISTERED"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : v.registrationStatus === "APPLIED"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-muted-foreground"
                      }
                    >
                      {REGISTRATION_STATUS_LABELS[v.registrationStatus]}
                    </span>
                  )
                }
              />
              {v.registrationNo && (
                <Field icon={ShieldCheck} label="Registration no." value={v.registrationNo} />
              )}
              {v.rtoOffice && <Field icon={ShieldCheck} label="RTO office" value={v.rtoOffice} />}
              {v.registeredAt && (
                <Field icon={Calendar} label="Registered on" value={fmtDateTime(v.registeredAt)} />
              )}
              {v.insurer && <Field icon={ShieldCheck} label="Insurer" value={v.insurer} />}
              {v.insurancePolicyNo && (
                <Field icon={ShieldCheck} label="Policy no." value={v.insurancePolicyNo} />
              )}
              {v.insuranceValidTill && (
                <Field icon={Calendar} label="Insurance valid till" value={fmtDateTime(v.insuranceValidTill)} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ScanLine className="size-4 text-muted-foreground" />
                Vehicle barcode (VIN)
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-3 py-4">
              <Barcode value={v.vin} />
              <Button asChild variant="outline" size="sm">
                <Link href={`/dms/vehicles/${v.id}/label`}>
                  <Printer className="size-4" />
                  Print tag
                </Link>
              </Button>
            </CardContent>
          </Card>

            <VehicleHistory vehicleId={v.id} />
            </aside>
          </div>
        </TabsContent>

        <TabsContent value="dispatch">
          <VehicleDispatchTab v={v} />
        </TabsContent>

        <TabsContent value="pdi">
          <VehiclePdiTab vehicleId={v.id} dealerHeld={dealerHeld} />
        </TabsContent>

        <TabsContent value="handover">
          <HandoverTab
            vehicleId={v.id}
            vehicleStatus={v.status}
            dealerHeld={dealerHeld}
          />
        </TabsContent>

        <TabsContent value="documents">
          <VehicleDocumentsTab
            vehicleId={v.id}
            initial={v.documents}
            canWrite={canWrite}
            packingSlipHref={
              v.dispatchDate ||
              ["IN_TRANSIT", "AT_DISTRIBUTOR", "AT_DEALER", "PDI_DONE", "DELIVERED"].includes(
                v.status,
              )
                ? `/dms/vehicles/${v.id}/packing-slip`
                : null
            }
          />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={<>Delete {v.vin}?</>}
        description={<>This permanently removes the vehicle record. This action cannot be
              undone.</>}
        onConfirm={async () => {
          await del.mutateAsync(v.id);
          router.push("/dms/vehicles");
        }}
      />
    </div>
  );
}

function HistoryPanel({
  icon: Icon,
  title,
  empty,
  children,
}: {
  icon: React.ElementType;
  title: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Icon className="size-4 text-muted-foreground" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {empty ? (
          <p className="px-4 pb-4 text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <ul className="divide-y text-sm">{children}</ul>
        )}
      </CardContent>
    </Card>
  );
}

function VehicleHistory({ vehicleId }: { vehicleId: string }) {
  const { data } = useVehicleRelated(vehicleId);
  if (!data) return null;

  return (
    <>
      {/* Service history (job cards) and Subsidy claims are out of scope for now
          — hidden until those modules are in play. Warranties stays. */}
      {/* <HistoryPanel
        icon={Wrench}
        title="Service history"
        empty={data.jobCards.length === 0}
      >
        {data.jobCards.map((j) => (
          <li
            key={j.id}
            className="flex items-center justify-between px-4 py-2.5"
          >
            <Link
              href={`/dms/job-cards/${j.id}`}
              className="font-mono text-xs text-primary hover:underline"
            >
              {j.name}
            </Link>
            <span className="text-xs text-muted-foreground">
              {j.status} · {fmtMoney(j.total)}
            </span>
          </li>
        ))}
      </HistoryPanel> */}

      <HistoryPanel
        icon={ShieldCheck}
        title="Warranties"
        empty={data.warranties.length === 0 && data.plannedCoverages.length === 0}
      >
        {data.warranties.length > 0
          ? data.warranties.map((w) => (
              <li
                key={w.id}
                className="flex items-center justify-between px-4 py-2.5"
              >
                <Link
                  href={`/dms/warranties/${w.id}`}
                  className="text-xs text-primary hover:underline"
                >
                  {w.component}
                </Link>
                <span className="text-xs text-muted-foreground">
                  {w.active ? "Active" : w.status === "VOID" ? "Void" : "Expired"} ·{" "}
                  {fmtDateTime(w.expiryDate)}
                </span>
              </li>
            ))
          : // Not registered yet — show the attached plan's intended coverage.
            data.plannedCoverages.map((c, i) => (
              <li key={i} className="flex items-center justify-between px-4 py-2.5">
                <span className="text-xs">{c.component}</span>
                <span className="text-xs text-muted-foreground">
                  {c.months} mo{c.kmLimit ? ` / ${Math.round(c.kmLimit / 1000)}k km` : ""} ·
                  activates at delivery
                </span>
              </li>
            ))}
      </HistoryPanel>

      {/* <HistoryPanel
        icon={BadgeIndianRupee}
        title="Subsidy claims"
        empty={data.subsidyClaims.length === 0}
      >
        {data.subsidyClaims.map((s) => (
          <li
            key={s.id}
            className="flex items-center justify-between px-4 py-2.5"
          >
            <Link
              href={`/dms/subsidy-claims/${s.id}`}
              className="font-mono text-xs text-primary hover:underline"
            >
              {s.name}
            </Link>
            <span className="text-xs text-muted-foreground">
              {s.status} · {fmtMoney(s.claimAmount)}
            </span>
          </li>
        ))}
      </HistoryPanel> */}
    </>
  );
}

// Dispatch / logistics — the info captured when the unit shipped to a dealer.
function VehicleDispatchTab({ v }: { v: Vehicle }) {
  const has =
    !!v.transporter ||
    !!v.dispatchVehicleNo ||
    !!v.dispatchDocketNo ||
    !!v.ewayBillNo ||
    !!v.dispatchDate ||
    !!v.expectedArrival;
  // Resolve the recorded transporter name back to the saved carrier record so
  // we can link to it and show its contact — the dispatch stores the name only.
  const { data: transporters = [] } = useQuery({
    queryKey: ["transporters"],
    queryFn: async () => (await api.get<Transporter[]>("/transporters")).data,
    enabled: !!v.transporter,
  });
  const match = v.transporter
    ? transporters.find(
        (t) => t.name.toLowerCase() === v.transporter!.toLowerCase(),
      )
    : undefined;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Truck className="size-4 text-muted-foreground" /> Dispatch &amp; logistics
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {has ? (
          <>
            {v.transporter && (
              <Field
                icon={Truck}
                label="Transporter"
                value={
                  match ? (
                    <span>
                      <Link
                        href={`/dms/transporters/${match.id}`}
                        className="text-primary hover:underline"
                      >
                        {v.transporter}
                      </Link>
                      {(match.contactPerson || match.phone) && (
                        <span className="block text-xs font-normal text-muted-foreground">
                          {[match.contactPerson, match.phone].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                  ) : (
                    v.transporter
                  )
                }
              />
            )}
            {v.dispatchVehicleNo && (
              <Field icon={Truck} label="Vehicle / truck no." value={v.dispatchVehicleNo} />
            )}
            {v.dispatchDocketNo && (
              <Field icon={ScanLine} label="LR / docket no." value={v.dispatchDocketNo} />
            )}
            {v.ewayBillNo && <Field icon={ScanLine} label="E-way bill no." value={v.ewayBillNo} />}
            {v.dispatchDate && (
              <Field icon={Calendar} label="Dispatched on" value={fmtDateTime(v.dispatchDate)} />
            )}
            {v.expectedArrival && (
              <Field icon={Calendar} label="Expected arrival" value={fmtDateTime(v.expectedArrival)} />
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Not dispatched yet — transporter, truck no., LR / docket, e-way bill and the
            dispatch &amp; expected-arrival dates appear here once the unit ships.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// Vehicle documents — invoice, RC, insurance, delivery note, etc.
function VehicleDocumentsTab({
  vehicleId,
  initial,
  canWrite,
  packingSlipHref,
}: {
  vehicleId: string;
  initial: string[];
  canWrite: boolean;
  packingSlipHref?: string | null;
}) {
  const [docs, setDocs] = useState<string[]>(initial);
  const [saving, setSaving] = useState(false);
  async function save(next: string[]) {
    setDocs(next);
    setSaving(true);
    try {
      await api.post(`/vehicles/${vehicleId}/documents`, { documents: next });
    } catch {
      toast.error("Could not save documents");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <FileText className="size-4 text-muted-foreground" /> Documents
          {saving && <span className="text-xs font-normal text-muted-foreground">· saving…</span>}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {packingSlipHref && (
          <div className="mb-4 rounded-lg border bg-muted/30 p-3">
            <p className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Generated
            </p>
            <Link
              href={packingSlipHref}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            >
              <FileText className="size-4" /> Packing slip
            </Link>
          </div>
        )}
        {canWrite ? (
          <MultiFileUpload value={docs} onChange={save} />
        ) : docs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No documents uploaded.</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {docs.map((u, i) => (
              <li key={i}>
                <a
                  href={u}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-primary hover:underline"
                >
                  <FileText className="size-3.5" /> Document {i + 1}
                </a>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
