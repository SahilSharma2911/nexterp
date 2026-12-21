"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Circle, MinusCircle, Pencil, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox } from "@/components/ui/combobox";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { BK_STATUS_LABELS } from "@/modules/crm/sales/schema";
import { errMsg } from "@/modules/crm/use-crm-me";
import { useSession } from "@/components/session-context";
import { sessionCanNav } from "@/lib/permissions";
import type { BookingFulfilment } from "./schema";

const STAGE_ICON = {
  done: <CheckCircle2 className="size-5 text-emerald-600" />,
  pending: <Circle className="size-5 text-muted-foreground" />,
  na: <MinusCircle className="size-5 text-muted-foreground/50" />,
  blocked: <XCircle className="size-5 text-rose-600" />,
};

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-[11px] text-muted-foreground">{label}</p><p className="text-sm font-medium">{value ?? "—"}</p></div>;
}

export function BookingFulfilmentView({ bookingId }: { bookingId: string }) {
  // Dealer logins can't open ERP pages — show the VIN as text for them.
  const canOpenErp = sessionCanNav(useSession(), "dms");
  const [vehicles, setVehicles] = useState<{ id: string; vin: string; model: string }[]>([]);
  const [d, setD] = useState<BookingFulfilment | null>(null);
  const [vehicleId, setVehicleId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmLink, setConfirmLink] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edForm, setEdForm] = useState({ expectedDeliveryAt: "", notes: "" });

  function openEdit() {
    if (!d) return;
    setEdForm({
      expectedDeliveryAt: d.booking.expectedDeliveryAt
        ? d.booking.expectedDeliveryAt.slice(0, 10)
        : "",
      notes: d.booking.notes ?? "",
    });
    setEditOpen(true);
  }
  async function saveEdit() {
    setSaving(true);
    try {
      await api.patch(`/crm/bookings/${bookingId}`, {
        expectedDeliveryAt: edForm.expectedDeliveryAt || null,
        notes: edForm.notes || null,
      });
      setEditOpen(false);
      toast.success("Booking updated");
      load();
    } catch (e) {
      toast.error(errMsg(e, "Update failed"));
    } finally {
      setSaving(false);
    }
  }

  const load = () => {
    api
      .get<BookingFulfilment>(`/crm/bookings/${bookingId}/fulfilment`)
      .then(({ data }) => setD(data))
      .catch((e) => setError(errMsg(e, "Booking not found")));
    // Linkable ERP stock comes through the booking, so dealer users see it too.
    api
      .get<{ id: string; vin: string; model: string }[]>(`/crm/bookings/${bookingId}/vehicle`)
      .then(({ data }) => setVehicles(data))
      .catch(() => setVehicles([]));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [bookingId]);

  async function linkVehicle() {
    if (!vehicleId) return;
    try {
      const { data } = await api.put<BookingFulfilment>(`/crm/bookings/${bookingId}/vehicle`, { vehicleId });
      setD(data); setVehicleId(""); toast.success("Vehicle linked");
    } catch (e) { toast.error(errMsg(e, "Couldn't link the vehicle")); }
  }

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!d) return <Skeleton className="h-64 w-full" />;
  const open = !["CANCELLED", "COMPLETED"].includes(d.booking.status);
  // Server already narrows to the booked model, dealer and free stock.
  const matching = vehicles;

  return (
    <div className="space-y-4">
      <Link
        href="/crm/bookings"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> Bookings
      </Link>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="flex items-center gap-2 text-sm">
            {d.booking.name} · {d.booking.model}
            <Badge variant="outline">{BK_STATUS_LABELS[d.booking.status] ?? d.booking.status}</Badge>
          </CardTitle>
          {open && (
            <Button size="sm" variant="outline" onClick={openEdit}>
              <Pencil className="size-4" /> Edit
            </Button>
          )}
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Customer" value={d.booking.customer} />
          <Field label="Dealer" value={d.booking.dealer} />
          <Field label="Amount" value={fmtMoney(d.booking.amount)} />
          <Field label="Expected delivery" value={d.booking.expectedDeliveryAt ? fmtDateTime(d.booking.expectedDeliveryAt) : "—"} />
          <Field label="Payment" value={d.booking.paymentStatus ?? "Not recorded"} />
          {d.booking.notes && <div className="sm:col-span-3"><Field label="Notes" value={d.booking.notes} /></div>}
        </CardContent>
      </Card>

      {/* Delivery stage tracker */}
      <Card>
        <CardHeader><CardTitle className="text-sm">Delivery progress</CardTitle></CardHeader>
        <CardContent>
          <ol className="flex flex-wrap gap-x-8 gap-y-3">
            {d.stages.map((s) => (
              <li key={s.label} className="flex items-center gap-2 text-sm">
                {STAGE_ICON[s.state]}
                <span>
                  <span className={s.state === "done" ? "font-medium" : s.state === "blocked" ? "font-medium text-rose-600" : "text-muted-foreground"}>{s.label}</span>
                  {s.note && <span className="block text-[11px] text-muted-foreground">{s.note}</span>}
                </span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {/* Allocated vehicle (ERP) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-sm">Allocated vehicle (ERP)</CardTitle>
          {open && (
            <div className="flex items-center gap-2">
              <Combobox options={matching.map((v) => ({ value: v.id, label: `${v.vin} · ${v.model}` }))} value={vehicleId} onChange={setVehicleId} placeholder={`Link a ${d.booking.model} VIN…`} searchPlaceholder="Search VIN…" />
              <Button size="sm" onClick={() => setConfirmLink(true)} disabled={!vehicleId}>{d.vehicle ? "Change" : "Link"}</Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {!d.vehicle ? (
            <p className="text-sm text-muted-foreground">No vehicle allocated yet. Link the ERP VIN to track PDI &amp; delivery.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
              <Field label="VIN" value={canOpenErp ? <Link href={`/dms/vehicles/${d.vehicle.id}`} className="text-primary hover:underline">{d.vehicle.vin}</Link> : d.vehicle.vin} />
              <Field label="Vehicle status" value={<Badge variant="outline">{d.vehicle.statusLabel}</Badge>} />
              <Field label="Delivered" value={d.vehicle.deliveredAt ? fmtDateTime(d.vehicle.deliveredAt) : "Not yet"} />
              <Field label="Battery SoH" value={d.vehicle.batterySoH != null ? `${d.vehicle.batterySoH}%` : "—"} />
              <Field label="PDI" value={d.pdi ? `${d.pdi.name} · ${d.pdi.status}` : "No PDI"} />
              <Field label="Warranty" value={d.warrantyCert ?? "Not registered"} />
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit booking</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="b-eta">Expected delivery</Label>
              <Input
                id="b-eta"
                type="date"
                value={edForm.expectedDeliveryAt}
                onChange={(e) => setEdForm((f) => ({ ...f, expectedDeliveryAt: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="b-notes">Notes</Label>
              <Textarea
                id="b-notes"
                rows={3}
                value={edForm.notes}
                onChange={(e) => setEdForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button disabled={saving} onClick={saveEdit}>{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmLink}
        onOpenChange={setConfirmLink}
        title={<>{d.vehicle ? "Change the linked vehicle?" : "Link this vehicle?"}</>}
        description={
          <>
            {d.vehicle
              ? "This replaces the currently allocated VIN on the booking."
              : "This allocates the selected ERP VIN to this booking for PDI & delivery tracking."}
          </>
        }
        confirmLabel={d.vehicle ? "Change vehicle" : "Link vehicle"}
        onConfirm={linkVehicle}
      />
    </div>
  );
}
