"use client";

import { useState } from "react";
import {
  ClipboardCheck,
  Plus,
  Trash2,
  Check,
  Warehouse,
  UserCheck,
  Truck,
  Store,
  PackageCheck,
  Wrench,
  Building2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
import type { TransporterOption } from "@/modules/dms/transporters/schema";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityTimeline } from "@/components/activity-timeline";
import { BarcodeScan } from "@/components/barcode-scan";
import { ItemThumb } from "@/components/item-art";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { dealerNetworkLabel } from "@/modules/dms/dealers/schema";
import { useWarrantyPlanOptions } from "@/modules/dms/warranty-plans/queries";
import { useCustomerOptions } from "@/features/customers/queries";
import { useItemOptions } from "@/features/items/queries";
import { fmtMoney } from "@/lib/format";
import { VEHICLE_STATUS_LABELS, VEHICLE_STATUS_COLORS } from "./schema";
import { LIFECYCLE_ORDER, PDI_CHECKLIST } from "./lifecycle-schema";
import {
  useAddVehicleAccessory,
  useAllocateVehicle,
  useDeliverVehicle,
  useDispatchVehicle,
  useReceiveVehicle,
  useForwardVehicle,
  useRemoveVehicleAccessory,
  useRunPdi,
  useVehicleLifecycle,
} from "./lifecycle-queries";

type DialogKind = null | "allocate" | "dispatch" | "receive" | "pdi" | "deliver" | "forward";

const STAGE_ICON: Record<string, LucideIcon> = {
  IN_STOCK: Warehouse,
  ALLOCATED: UserCheck,
  IN_TRANSIT: Truck,
  AT_DISTRIBUTOR: Building2,
  AT_DEALER: Store,
  PDI_DONE: ClipboardCheck,
  DELIVERED: PackageCheck,
  IN_SERVICE: Wrench,
};

type StepNode = { label: string; icon: LucideIcon };
const DIRECT_STEPS: StepNode[] = [
  { label: "At Warehouse", icon: Warehouse },
  { label: "Allocated", icon: UserCheck },
  { label: "In transit", icon: Truck },
  { label: "At dealer", icon: Store },
  { label: "PDI passed", icon: ClipboardCheck },
  { label: "Delivered", icon: PackageCheck },
];
// The via-distributor route adds the intermediate hop: allocate to the
// distributor, deliver there, then it's allocated on to a dealer (transit again).
const VIA_DIST_STEPS: StepNode[] = [
  { label: "At Warehouse", icon: Warehouse },
  { label: "To distributor", icon: UserCheck },
  { label: "In transit", icon: Truck },
  { label: "At distributor", icon: Building2 },
  { label: "To dealer", icon: UserCheck },
  { label: "In transit", icon: Truck },
  { label: "At dealer", icon: Store },
  { label: "PDI passed", icon: ClipboardCheck },
  { label: "Delivered", icon: PackageCheck },
];

// Where the vehicle sits on the extended (via-distributor) path. ALLOCATED and
// IN_TRANSIT appear on both legs — pastDistributor picks the second one.
function viaIndex(stage: string, pastDistributor: boolean): number {
  switch (stage) {
    case "IN_STOCK": return 0;
    case "ALLOCATED": return pastDistributor ? 4 : 1;
    case "IN_TRANSIT": return pastDistributor ? 5 : 2;
    case "AT_DISTRIBUTOR": return 3;
    case "AT_DEALER": return 6;
    case "PDI_DONE": return 7;
    case "DELIVERED": return 8;
    case "IN_SERVICE": return VIA_DIST_STEPS.length;
    default: return 0;
  }
}

// A horizontal progress tracker: filled nodes for done stages, a ringed node
// for the current one, muted for what's ahead — the journey at a glance.
function LifecycleStepper({
  stage,
  viaDistributor,
  pastDistributor,
}: {
  stage: string;
  viaDistributor: boolean;
  pastDistributor: boolean;
}) {
  const steps = viaDistributor ? VIA_DIST_STEPS : DIRECT_STEPS;
  const effIdx = viaDistributor
    ? viaIndex(stage, pastDistributor)
    : stage === "IN_SERVICE"
      ? DIRECT_STEPS.length
      : DIRECT_STEPS.findIndex(
          (_, i) => LIFECYCLE_ORDER[i] === stage,
        );
  const last = steps.length - 1;

  return (
    <div className="rounded-xl border bg-gradient-to-b from-muted/40 to-transparent p-4">
      <div className="flex min-w-0 items-start overflow-x-auto">
        {steps.map((step, i) => {
          const done = i < effIdx;
          const current = i === effIdx;
          const Icon = done ? Check : step.icon;
          return (
            <div key={i} className="flex min-w-[58px] flex-1 flex-col items-center">
              <div className="flex w-full items-center">
                <span
                  className={cn(
                    "h-0.5 flex-1 rounded-full",
                    i === 0 ? "opacity-0" : i <= effIdx ? "bg-primary" : "bg-border",
                  )}
                />
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                    done
                      ? "border-primary bg-primary text-primary-foreground"
                      : current
                        ? "border-primary bg-primary/10 text-primary ring-4 ring-primary/15"
                        : "border-border bg-background text-muted-foreground",
                  )}
                >
                  <Icon className="size-[18px]" />
                </span>
                <span
                  className={cn(
                    "h-0.5 flex-1 rounded-full",
                    i === last ? "opacity-0" : i < effIdx ? "bg-primary" : "bg-border",
                  )}
                />
              </div>
              <span
                className={cn(
                  "mt-2 text-center text-[11px] leading-tight",
                  current ? "font-semibold text-foreground" : "font-medium text-muted-foreground",
                )}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
      {stage === "IN_SERVICE" && (
        <div className="mt-3 flex items-center justify-center gap-2 rounded-lg bg-purple-500/10 px-3 py-1.5 text-xs font-medium text-purple-600 dark:text-purple-400">
          <Wrench className="size-3.5" /> Currently in service
        </div>
      )}
    </div>
  );
}

export function VehicleLifecyclePanel({
  vehicleId,
}: {
  vehicleId: string;
}) {
  const canWrite = useCanWrite("dms");
  const { data } = useVehicleLifecycle(vehicleId);
  const { data: dealerOptions = [] } = useDealerOptions();
  const { data: planOptions = [] } = useWarrantyPlanOptions();
  const { data: customerOptions = [] } = useCustomerOptions();
  // Vehicle add-ons are accessories (helmet, mat, seat cover) — not parts/raw.
  const { data: itemOptions = [] } = useItemOptions("accessory");

  const allocate = useAllocateVehicle(vehicleId);
  const dispatch = useDispatchVehicle(vehicleId);
  const receive = useReceiveVehicle(vehicleId);
  const forward = useForwardVehicle(vehicleId);
  const pdi = useRunPdi(vehicleId);
  const deliver = useDeliverVehicle(vehicleId);
  const addAcc = useAddVehicleAccessory(vehicleId);
  const removeAcc = useRemoveVehicleAccessory(vehicleId);

  const [open, setOpen] = useState<DialogKind>(null);
  const [newAcc, setNewAcc] = useState({ itemId: "", qty: 1, rate: 0 });
  const [showAccForm, setShowAccForm] = useState(false);
  const [dealerId, setDealerId] = useState("");
  const [forwardDealerId, setForwardDealerId] = useState("");
  const [warrantyPlanId, setWarrantyPlanId] = useState("");
  const [note, setNote] = useState("");
  const [dispatchInfo, setDispatchInfo] = useState({
    transporter: "",
    dispatchVehicleNo: "",
    dispatchDocketNo: "",
    ewayBillNo: "",
    dispatchDate: "",
    expectedArrival: "",
  });
  const setDi = (k: keyof typeof dispatchInfo) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDispatchInfo((s) => ({ ...s, [k]: e.target.value }));
  // Consignment: dispatch every still-allocated sibling in the same batch together.
  const [applyToBatch, setApplyToBatch] = useState(false);
  // Saved transporters — pick one to prefill transporter + truck instead of typing.
  const [transporterId, setTransporterId] = useState("");
  const { data: transporters = [] } = useQuery({
    queryKey: ["transporter-options"],
    queryFn: async () =>
      (await api.get<TransporterOption[]>("/transporters/options")).data,
    staleTime: 60_000,
  });
  const [inspector, setInspector] = useState("");
  const [items, setItems] = useState(
    PDI_CHECKLIST.map((label) => ({ label, ok: true, note: "" })),
  );
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [accessories, setAccessories] = useState<
    { itemId: string; qty: number; rate: number }[]
  >([]);

  if (!data) return null;
  const stage = data.stage;
  const close = () => setOpen(null);
  // Once the unit is at a dealer, PDI and delivery are the dealer's job — done in
  // their portal (where the holder-guard already lives). Seeka staff only watch,
  // so we hide "Run PDI" / "Deliver" here and show a read-only note instead.
  const dealerHeld = stage === "AT_DEALER" || stage === "PDI_DONE";
  const holder = data.dealerName ?? "the dealer";
  // Pre-fit accessories are a Seeka-side planning list, only meaningful while the
  // unit is still with us. Once dispatched it has left — the dealer finalises and
  // bills accessories at delivery (in their portal) — so staff can only view them.
  const canEditAccessories = stage === "IN_STOCK" || stage === "ALLOCATED";

  const openDialog = (k: DialogKind) => {
    setDealerId("");
    setForwardDealerId("");
    setNote("");
    setInspector("");
    setItems(PDI_CHECKLIST.map((label) => ({ label, ok: true, note: "" })));
    setCustomerId("");
    setCustomerName("");
    // Deliver: pre-fill the plan attached at allocation (staff can change it).
    setWarrantyPlanId(k === "deliver" ? (data.warrantyPlanId ?? "") : "");
    // Carry already-fitted accessories into the delivery sale.
    setAccessories(
      k === "deliver"
        ? data.accessories.map((a) => ({
            itemId: a.itemId,
            qty: a.qty,
            rate: a.rate,
          }))
        : [],
    );
    setOpen(k);
  };

  const busy =
    allocate.isPending ||
    dispatch.isPending ||
    receive.isPending ||
    forward.isPending ||
    pdi.isPending ||
    deliver.isPending;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm">Lifecycle</CardTitle>
        {canWrite && (
          <>
            {stage === "IN_STOCK" && (
              <Button size="sm" onClick={() => openDialog("allocate")}>
                Allocate to dealer/distributor
              </Button>
            )}
            {stage === "ALLOCATED" && (
              <Button size="sm" onClick={() => openDialog("dispatch")}>
                <Truck className="size-4" />
                Dispatch
              </Button>
            )}
            {/* Receive, forward-to-dealer, PDI and delivery belong to the holder
                (dealer / distributor) and are done in their portal — staff only
                allocate & dispatch, then follow progress here. */}
          </>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Progress tracker */}
        <LifecycleStepper
          stage={stage}
          viaDistributor={data.viaDistributor}
          pastDistributor={data.pastDistributor}
        />

        {(dealerHeld || stage === "IN_TRANSIT" || stage === "AT_DISTRIBUTOR") && (
          <div className="flex items-start gap-2.5 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
            <Store className="mt-0.5 size-4 shrink-0" />
            <span>
              {stage === "IN_TRANSIT" ? (
                <>
                  In transit to{" "}
                  <span className="font-medium text-foreground">{holder}</span> — they
                  confirm receipt in their portal. You can follow progress here.
                </>
              ) : stage === "AT_DISTRIBUTOR" ? (
                <>
                  At <span className="font-medium text-foreground">{data.distributorName ?? "the distributor"}</span> —
                  they forward it to a dealer from their portal. You can follow progress here.
                </>
              ) : (
                <>
                  With <span className="font-medium text-foreground">{holder}</span> — PDI
                  and delivery are handled by the dealer in their portal. You can follow
                  progress here but can&apos;t run them on their behalf.
                </>
              )}
            </span>
          </div>
        )}

        {(data.accessories.length > 0 ||
          (canWrite && canEditAccessories)) && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {stage === "DELIVERED"
                  ? "Accessories sold"
                  : "Accessories · billed at delivery"}
              </p>
              {canWrite && canEditAccessories && (
                <Button
                  size="sm"
                  variant={showAccForm ? "secondary" : "outline"}
                  onClick={() => setShowAccForm((v) => !v)}
                >
                  {showAccForm ? (
                    <>Close</>
                  ) : (
                    <>
                      <Plus className="size-4" /> Add accessory
                    </>
                  )}
                </Button>
              )}
            </div>

            {!canEditAccessories && stage !== "DELIVERED" && (
              <p className="text-[11px] text-muted-foreground">
                Locked after dispatch — the dealer finalises and bills accessories
                at delivery.
              </p>
            )}

            {/* Add form — only when the user opens it (not an always-on form). */}
            {showAccForm && canWrite && canEditAccessories && (
              <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
                <BarcodeScan
                  placeholder="Scan accessory barcode…"
                  onItem={(it) =>
                    addAcc.mutate(
                      { itemId: it.id, qty: 1, rate: it.valuationRate },
                      { onSuccess: () => setShowAccForm(false) },
                    )
                  }
                />
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[160px] flex-1">
                    <Label className="text-xs">Accessory</Label>
                    <Select
                      value={newAcc.itemId || undefined}
                      onValueChange={(v) => {
                        const opt = itemOptions.find((o) => o.id === v);
                        setNewAcc((s) => ({
                          ...s,
                          itemId: v,
                          rate: s.rate || (opt?.valuationRate ?? 0),
                        }));
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select item…" />
                      </SelectTrigger>
                      <SelectContent>
                        {itemOptions.map((o) => (
                          <SelectItem key={o.id} value={o.id}>
                            {o.itemCode} — {o.itemName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-20">
                    <Label className="text-xs">Qty</Label>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      value={newAcc.qty}
                      onChange={(e) =>
                        setNewAcc((s) => ({ ...s, qty: Number(e.target.value) }))
                      }
                    />
                  </div>
                  <div className="w-28">
                    <Label className="text-xs">Rate</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={newAcc.rate}
                      onChange={(e) =>
                        setNewAcc((s) => ({ ...s, rate: Number(e.target.value) }))
                      }
                    />
                  </div>
                  <Button
                    size="sm"
                    disabled={!newAcc.itemId || newAcc.qty <= 0 || addAcc.isPending}
                    onClick={() =>
                      addAcc.mutate(newAcc, {
                        onSuccess: () => {
                          setNewAcc({ itemId: "", qty: 1, rate: 0 });
                          setShowAccForm(false);
                        },
                      })
                    }
                  >
                    <Plus className="size-4" />
                    Add
                  </Button>
                </div>
              </div>
            )}

            {/* Fitted accessories as boxes. */}
            {data.accessories.length === 0 ? (
              <p className="rounded-xl border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                None fitted yet.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {data.accessories.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center gap-2.5 rounded-xl border bg-card p-2.5"
                  >
                    <ItemThumb name={a.itemName} className="size-9" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{a.itemName}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {a.itemCode}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums">
                        {fmtMoney(a.amount)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {a.qty} × {fmtMoney(a.rate)}
                      </p>
                    </div>
                    {canWrite && canEditAccessories && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 shrink-0"
                        disabled={removeAcc.isPending}
                        onClick={() => removeAcc.mutate(a.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Activity timeline */}
        <div>
          <p className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Activity
          </p>
          <ActivityTimeline
            emptyMessage="No movements yet — allocate this vehicle to start its journey."
            items={data.timeline.map((e) => ({
              id: e.id,
              title: VEHICLE_STATUS_LABELS[e.stage],
              at: e.at,
              meta: [e.dealer, e.byUser].filter(Boolean).join(" · ") || null,
              note: e.note,
              color: VEHICLE_STATUS_COLORS[e.stage],
              icon: STAGE_ICON[e.stage],
            }))}
          />
        </div>
      </CardContent>

      {/* ---- Allocate ---- */}
      <Dialog open={open === "allocate"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Allocate to dealer/distributor</DialogTitle>
            <DialogDescription>Assign this unit to a dealer or distributor.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {data?.fifo &&
              (data.fifo.isOldest ? (
                <p className="rounded-md bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  ✓ Oldest in-stock unit of this model — first in line (FIFO).
                </p>
              ) : (
                <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                  ⚠ {data.fifo.olderInStock} older in-stock unit
                  {data.fifo.olderInStock === 1 ? "" : "s"} of this model — FIFO allocates those
                  first. Use <strong>Auto-allocate</strong> to do oldest-first automatically.
                </p>
              ))}
            {data?.suggestedDealer ? (
              <div className="flex items-center justify-between gap-2 rounded-md border bg-primary/5 px-3 py-2 text-xs">
                <span>
                  Suggested: <strong>{data.suggestedDealer.name}</strong> is waiting (
                  {data.suggestedDealer.requestName})
                  {data.suggestedDealer.priority === 1 && " · high priority"}
                </span>
                {dealerId !== data.suggestedDealer.id && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setDealerId(data.suggestedDealer!.id)}
                  >
                    Use
                  </Button>
                )}
              </div>
            ) : (
              <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
                No dealer has open demand for this model yet — pick one below, or raise a
                request in Allocation.
              </p>
            )}
            <div className="space-y-1.5">
              <Label>Dealer</Label>
              <Select value={dealerId || undefined} onValueChange={setDealerId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select dealer…" />
                </SelectTrigger>
                <SelectContent>
                  {dealerOptions.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}{" "}
                      <span className="text-muted-foreground">
                        ({dealerNetworkLabel(d)})
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Warranty plan</Label>
              <Select value={warrantyPlanId || undefined} onValueChange={setWarrantyPlanId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a warranty plan…" />
                </SelectTrigger>
                <SelectContent>
                  {planOptions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} · {p.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Required — the plan is locked in here and carried through to the
                customer at delivery (the dealer doesn&apos;t choose it).
              </p>
            </div>
            <NoteField value={note} onChange={setNote} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              disabled={busy || !dealerId || !warrantyPlanId}
              onClick={() =>
                allocate.mutate(
                  { dealerId, warrantyPlanId, note: note || undefined },
                  { onSuccess: close },
                )
              }
            >
              Allocate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- Forward from distributor to one of its dealers ---- */}
      <Dialog open={open === "forward"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Allocate to dealer</DialogTitle>
            <DialogDescription>
              {data.distributorName
                ? `Forward this unit from ${data.distributorName} to one of its dealers — it goes back in transit until the dealer receives it.`
                : "Forward this unit to one of the distributor's dealers."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Dealer</Label>
              <Select value={forwardDealerId || undefined} onValueChange={setForwardDealerId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a dealer…" />
                </SelectTrigger>
                <SelectContent>
                  {data.childDealers.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {data.childDealers.length === 0 && (
                <p className="text-xs text-amber-600">
                  This distributor has no dealers yet — add one under its network first.
                </p>
              )}
            </div>
            <NoteField value={note} onChange={setNote} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              disabled={busy || !forwardDealerId}
              onClick={() =>
                forward.mutate(
                  { dealerId: forwardDealerId, note: note || undefined },
                  { onSuccess: close },
                )
              }
            >
              Allocate to dealer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- Dispatch (logistics info) ---- */}
      <Dialog open={open === "dispatch"} onOpenChange={(o) => !o && (setApplyToBatch(false), setTransporterId(""), close())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {data.viaDistributor && !data.pastDistributor
                ? `Dispatch to ${data.distributorName ?? "distributor"}`
                : `Dispatch to ${holder}`}
            </DialogTitle>
          </DialogHeader>
          <p className="-mt-2 text-xs text-muted-foreground">
            Record the logistics — the dealer sees this while the unit is in transit.
          </p>
          {/* Transporter — pick a saved carrier; add new ones on the Transporters page */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs">Transporter</Label>
              <Link href="/dms/transporters" className="text-xs text-primary hover:underline">
                + Add transporter
              </Link>
            </div>
            {transporters.length > 0 ? (
              <>
                <Combobox
                  options={transporters.map((t) => ({
                    value: t.id,
                    label: t.vehicleNo ? `${t.name} · ${t.vehicleNo}` : t.name,
                  }))}
                  value={transporterId}
                  onChange={(id) => {
                    setTransporterId(id);
                    const t = transporters.find((x) => x.id === id);
                    setDispatchInfo((s) => ({
                      ...s,
                      transporter: t?.name ?? "",
                      dispatchVehicleNo: t?.vehicleNo ?? "",
                    }));
                  }}
                  placeholder="Select a transporter…"
                  searchPlaceholder="Search transporters…"
                />
                {transporterId && (
                  <p className="text-[11px] text-muted-foreground">
                    Truck / vehicle:{" "}
                    <span className="font-medium text-foreground">
                      {dispatchInfo.dispatchVehicleNo || "—"}
                    </span>
                  </p>
                )}
              </>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                No transporters saved yet — use{" "}
                <span className="font-medium">+ Add transporter</span> above, then pick it here.
              </p>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">LR / docket no.</Label>
              <Input value={dispatchInfo.dispatchDocketNo} onChange={setDi("dispatchDocketNo")} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">E-way bill no.</Label>
              <Input value={dispatchInfo.ewayBillNo} onChange={setDi("ewayBillNo")} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Dispatch date</Label>
              <Input type="date" value={dispatchInfo.dispatchDate} onChange={setDi("dispatchDate")} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Expected arrival</Label>
              <Input type="date" value={dispatchInfo.expectedArrival} onChange={setDi("expectedArrival")} />
            </div>
          </div>
          <NoteField value={note} onChange={setNote} />
          {data.batchAllocatedCount > 1 && (
            <label className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-sm">
              <Checkbox
                checked={applyToBatch}
                onCheckedChange={(v) => setApplyToBatch(v === true)}
                className="mt-0.5"
              />
              <span>
                Dispatch all {data.batchAllocatedCount} units in this consignment
                {data.allocationBatch ? ` (${data.allocationBatch})` : ""} together.
                <span className="block text-xs text-muted-foreground">
                  The same logistics details apply to every unit still allocated in the batch.
                </span>
              </span>
            </label>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={busy}>Cancel</Button>
            <Button
              disabled={busy}
              onClick={() =>
                dispatch.mutate(
                  { note: note || undefined, ...dispatchInfo, applyToBatch },
                  { onSuccess: close },
                )
              }
            >
              {applyToBatch && data.batchAllocatedCount > 1
                ? `Dispatch ${data.batchAllocatedCount} units`
                : "Dispatch"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* ---- Receive (note only) ---- */}
      <SimpleNoteDialog
        open={open === "receive"}
        onClose={close}
        title="Receive at dealer"
        action="Mark received"
        note={note}
        setNote={setNote}
        busy={busy}
        onConfirm={() => receive.mutate(note || undefined, { onSuccess: close })}
      />

      {/* ---- PDI ---- */}
      <Dialog open={open === "pdi"} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Pre-Delivery Inspection</DialogTitle>
            <DialogDescription>
              All items must pass to advance the vehicle to “PDI Passed”.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Inspector</Label>
              <Input
                value={inspector}
                onChange={(e) => setInspector(e.target.value)}
                placeholder="Name"
              />
            </div>
            <ul className="divide-y rounded-lg border">
              {items.map((it, i) => (
                <li key={it.label} className="flex items-center gap-3 p-3">
                  <Checkbox
                    checked={it.ok}
                    onCheckedChange={(v) =>
                      setItems((arr) =>
                        arr.map((x, j) => (j === i ? { ...x, ok: !!v } : x)),
                      )
                    }
                  />
                  <span className="flex-1 text-sm">{it.label}</span>
                  <span
                    className={cn(
                      "text-xs font-medium",
                      it.ok
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400",
                    )}
                  >
                    {it.ok ? "Pass" : "Fail"}
                  </span>
                </li>
              ))}
            </ul>
            <NoteField value={note} onChange={setNote} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                pdi.mutate(
                  { inspector: inspector || undefined, note: note || undefined, items },
                  { onSuccess: (r) => r.result === "PASS" && close() },
                )
              }
            >
              Submit PDI
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- Deliver ---- */}
      <Dialog open={open === "deliver"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deliver to customer</DialogTitle>
            <DialogDescription>Record the buyer and hand over.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Customer (existing)</Label>
              <Select
                value={customerId || undefined}
                onValueChange={(v) => {
                  setCustomerId(v);
                  const c = customerOptions.find((o) => o.id === v);
                  if (c) setCustomerName(c.customerName);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Optional — link a customer record" />
                </SelectTrigger>
                <SelectContent>
                  {customerOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.customerName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Customer name</Label>
              <Input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Buyer name"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Warranty plan</Label>
              <Select
                value={warrantyPlanId || undefined}
                onValueChange={setWarrantyPlanId}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a warranty plan…" />
                </SelectTrigger>
                <SelectContent>
                  {planOptions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} · {p.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Required — issues the warranty certificate on hand-over.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Accessories (optional)</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setAccessories((a) => [...a, { itemId: "", qty: 1, rate: 0 }])
                  }
                >
                  <Plus className="size-4" /> Add
                </Button>
              </div>
              {accessories.map((row, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Select
                    value={row.itemId || undefined}
                    onValueChange={(val) =>
                      setAccessories((arr) =>
                        arr.map((x, j) => {
                          if (j !== i) return x;
                          const opt = itemOptions.find((o) => o.id === val);
                          return {
                            ...x,
                            itemId: val,
                            rate: x.rate || opt?.valuationRate || 0,
                          };
                        }),
                      )
                    }
                  >
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Item…" />
                    </SelectTrigger>
                    <SelectContent>
                      {itemOptions.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.itemCode} — {o.itemName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    min="0"
                    step="0.001"
                    className="w-16"
                    value={row.qty}
                    onChange={(e) =>
                      setAccessories((arr) =>
                        arr.map((x, j) =>
                          j === i ? { ...x, qty: Number(e.target.value) || 0 } : x,
                        ),
                      )
                    }
                  />
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    className="w-24"
                    value={row.rate}
                    onChange={(e) =>
                      setAccessories((arr) =>
                        arr.map((x, j) =>
                          j === i ? { ...x, rate: Number(e.target.value) || 0 } : x,
                        ),
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() =>
                      setAccessories((arr) => arr.filter((_, j) => j !== i))
                    }
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>

            <NoteField value={note} onChange={setNote} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              disabled={busy || !customerName.trim() || !warrantyPlanId}
              onClick={() =>
                deliver.mutate(
                  {
                    customerId: customerId || null,
                    customerName,
                    warrantyPlanId,
                    accessories: accessories.filter((a) => a.itemId),
                    note: note || undefined,
                  },
                  { onSuccess: close },
                )
              }
            >
              Deliver
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function NoteField({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label>Note (optional)</Label>
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        placeholder="Optional note for the timeline…"
      />
    </div>
  );
}

function SimpleNoteDialog({
  open,
  onClose,
  title,
  action,
  note,
  setNote,
  busy,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  action: string;
  note: string;
  setNote: (v: string) => void;
  busy: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <NoteField value={note} onChange={setNote} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={onConfirm}>
            {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
