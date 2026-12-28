"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, ClipboardCheck, Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { BarcodeScan } from "@/components/barcode-scan";
import { ItemThumb } from "@/components/item-art";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { useWarrantyPlanOptions } from "@/modules/dms/warranty-plans/queries";
import { useCustomerOptions } from "@/features/customers/queries";
import { useItemOptions } from "@/features/items/queries";
import { fmtMoney } from "@/lib/format";
import { VEHICLE_STATUS_LABELS } from "./schema";
import { LIFECYCLE_ORDER, PDI_CHECKLIST } from "./lifecycle-schema";
import { StatusBadge } from "./columns";
import {
  useAddVehicleAccessory,
  useAllocateVehicle,
  useDeliverVehicle,
  useDispatchVehicle,
  useReceiveVehicle,
  useRemoveVehicleAccessory,
  useRunPdi,
  useVehicleLifecycle,
} from "./lifecycle-queries";

type DialogKind = null | "allocate" | "dispatch" | "receive" | "pdi" | "deliver";

export function VehicleLifecyclePanel({
  vehicleId,
  onNavigate,
}: {
  vehicleId: string;
  onNavigate?: (tab: "transport" | "pdi" | "handover") => void;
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
  const pdi = useRunPdi(vehicleId);
  const deliver = useDeliverVehicle(vehicleId);
  const addAcc = useAddVehicleAccessory(vehicleId);
  const removeAcc = useRemoveVehicleAccessory(vehicleId);

  const [open, setOpen] = useState<DialogKind>(null);
  const [newAcc, setNewAcc] = useState({ itemId: "", qty: 1, rate: 0 });
  const [dealerId, setDealerId] = useState("");
  const [warrantyPlanId, setWarrantyPlanId] = useState("");
  const [note, setNote] = useState("");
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
  const curIdx = LIFECYCLE_ORDER.indexOf(stage);
  const close = () => setOpen(null);

  const openDialog = (k: DialogKind) => {
    setDealerId("");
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
                Allocate to dealer
              </Button>
            )}
            {stage === "ALLOCATED" && (
              <Button
                size="sm"
                onClick={() =>
                  onNavigate ? onNavigate("transport") : openDialog("dispatch")
                }
              >
                Dispatch
              </Button>
            )}
            {stage === "IN_TRANSIT" && (
              <Button
                size="sm"
                onClick={() =>
                  onNavigate ? onNavigate("transport") : openDialog("receive")
                }
              >
                Receive at dealer
              </Button>
            )}
            {stage === "AT_DEALER" && (
              <Button
                size="sm"
                onClick={() => (onNavigate ? onNavigate("pdi") : openDialog("pdi"))}
              >
                <ClipboardCheck className="size-4" />
                Run PDI
              </Button>
            )}
            {stage === "PDI_DONE" && (
              <Button
                size="sm"
                onClick={() =>
                  onNavigate ? onNavigate("handover") : openDialog("deliver")
                }
              >
                <CheckCircle2 className="size-4" />
                Deliver
              </Button>
            )}
          </>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Stepper */}
        <ol className="flex flex-wrap items-center gap-1 text-xs">
          {LIFECYCLE_ORDER.map((s, i) => {
            const done = curIdx >= 0 && i < curIdx;
            const current = s === stage;
            return (
              <li key={s} className="flex items-center gap-1">
                <span
                  className={cn(
                    "rounded px-2 py-1 font-medium",
                    current
                      ? "bg-primary text-primary-foreground"
                      : done
                        ? "bg-primary/10 text-primary"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {VEHICLE_STATUS_LABELS[s]}
                </span>
                {i < LIFECYCLE_ORDER.length - 1 && (
                  <ArrowRight className="size-3 text-muted-foreground" />
                )}
              </li>
            );
          })}
          {stage === "IN_SERVICE" && (
            <li className="ml-2">
              <StatusBadge status="IN_SERVICE" />
            </li>
          )}
        </ol>

        {(data.accessories.length > 0 ||
          (canWrite && stage !== "DELIVERED")) && (
          <div className="rounded-lg border">
            <div className="border-b px-3 py-2 text-xs font-medium text-muted-foreground">
              {stage === "DELIVERED"
                ? "Accessories sold"
                : "Accessories (fitted — billed at delivery)"}
            </div>
            <ul className="divide-y text-sm">
              {data.accessories.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <span className="flex items-center gap-2.5">
                    <ItemThumb name={a.itemName} className="size-8" />
                    <span>
                      <span className="block font-medium">{a.itemName}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">{a.itemCode}</span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums text-muted-foreground">
                      {a.qty} × {fmtMoney(a.rate)} = {fmtMoney(a.amount)}
                    </span>
                    {canWrite && stage !== "DELIVERED" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        disabled={removeAcc.isPending}
                        onClick={() => removeAcc.mutate(a.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </span>
                </li>
              ))}
              {data.accessories.length === 0 && (
                <li className="px-3 py-2 text-xs text-muted-foreground">
                  None fitted yet.
                </li>
              )}
            </ul>
            {canWrite && stage !== "DELIVERED" && (
              <div className="space-y-2 border-t p-3">
                <BarcodeScan
                  placeholder="Scan accessory barcode…"
                  onItem={(it) =>
                    addAcc.mutate({
                      itemId: it.id,
                      qty: 1,
                      rate: it.valuationRate,
                    })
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
                      onSuccess: () =>
                        setNewAcc({ itemId: "", qty: 1, rate: 0 }),
                    })
                  }
                >
                  <Plus className="size-4" />
                  Add
                </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Timeline */}
        {data.timeline.length > 0 ? (
          <ol className="space-y-3 border-l pl-4">
            {data.timeline.map((e) => (
              <li key={e.id} className="relative">
                <span className="absolute top-1.5 -left-[22px] size-2.5 rounded-full border-2 border-background bg-primary" />
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <StatusBadge status={e.stage} />
                  <span className="text-muted-foreground">
                    {fmtDateTime(e.at)}
                  </span>
                  {e.dealer && (
                    <span className="text-muted-foreground">· {e.dealer}</span>
                  )}
                  {e.byUser && (
                    <span className="text-muted-foreground">· {e.byUser}</span>
                  )}
                </div>
                {e.note && (
                  <p className="mt-0.5 text-sm text-muted-foreground">{e.note}</p>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">
            No movements yet — allocate this vehicle to start its journey.
          </p>
        )}
      </CardContent>

      {/* ---- Allocate ---- */}
      <Dialog open={open === "allocate"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Allocate to dealer</DialogTitle>
            <DialogDescription>Assign this unit to a dealer.</DialogDescription>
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
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Warranty plan (optional)</Label>
              <Select
                value={warrantyPlanId || "none"}
                onValueChange={(v) => setWarrantyPlanId(v === "none" ? "" : v)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="No plan yet" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No plan yet</SelectItem>
                  {planOptions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} · {p.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Optional here — you can pre-attach the intended plan now, but
                it's confirmed (and required) at delivery.
              </p>
            </div>
            <NoteField value={note} onChange={setNote} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              disabled={busy || !dealerId}
              onClick={() =>
                allocate.mutate(
                  { dealerId, warrantyPlanId: warrantyPlanId || null, note: note || undefined },
                  { onSuccess: close },
                )
              }
            >
              Allocate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- Dispatch / Receive (note only) ---- */}
      <SimpleNoteDialog
        open={open === "dispatch"}
        onClose={close}
        title="Dispatch to dealer"
        action="Dispatch"
        note={note}
        setNote={setNote}
        busy={busy}
        onConfirm={() => dispatch.mutate(note || undefined, { onSuccess: close })}
      />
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
