"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Combobox } from "@/components/ui/combobox";
import { fmtDateTime } from "@/lib/format";
import { errMsg } from "@/modules/crm/use-crm-me";
import { useSession } from "@/components/session-context";
import { sessionCanNav } from "@/lib/permissions";
import type { BookingFulfilment } from "./schema";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-sm font-medium">{value ?? "—"}</p></div>;
}

/**
 * The ERP vehicle (VIN) allocated to a booking — link or change it. Shared by
 * the booking page and the customer's profile, so both stay the same.
 */
export function VehicleAllocation({ d, onChange }: { d: BookingFulfilment; onChange: (d: BookingFulfilment) => void }) {
  // Dealer logins can't open ERP pages — show the VIN as text for them.
  const canOpenErp = sessionCanNav(useSession(), "dms");
  const bookingId = d.booking.id;
  const open = !["CANCELLED", "COMPLETED"].includes(d.booking.status);
  const [vehicles, setVehicles] = useState<{ id: string; vin: string; model: string }[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [confirmLink, setConfirmLink] = useState(false);

  // Linkable ERP stock comes through the booking (already narrowed to the booked
  // model, the dealer and free stock), so dealer users see it too.
  useEffect(() => {
    if (!open) return;
    api.get<{ id: string; vin: string; model: string }[]>(`/crm/bookings/${bookingId}/vehicle`).then(({ data }) => setVehicles(data)).catch(() => setVehicles([]));
  }, [bookingId, open]);

  async function linkVehicle() {
    if (!vehicleId) return;
    try {
      const { data } = await api.put<BookingFulfilment>(`/crm/bookings/${bookingId}/vehicle`, { vehicleId });
      onChange(data); setVehicleId(""); toast.success("Vehicle linked");
    } catch (e) { toast.error(errMsg(e, "Couldn't link the vehicle")); }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-sm">Allocated vehicle (ERP)</CardTitle>
        {open && (
          <div className="flex items-center gap-2">
            <div className="w-56">
              <Combobox options={vehicles.map((v) => ({ value: v.id, label: `${v.vin} · ${v.model}` }))} value={vehicleId} onChange={setVehicleId} placeholder={`Link a ${d.booking.model} VIN…`} searchPlaceholder="Search VIN…" />
            </div>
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
    </Card>
  );
}
