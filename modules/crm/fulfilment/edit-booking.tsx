"use client";

import { BackLink } from "@/components/back-link";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { errMsg } from "@/modules/crm/use-crm-me";
import type { BookingFulfilment } from "./schema";

/** Full-page edit of an open booking's expected delivery and notes. */
export function EditBookingForm({ bookingId, backHref = `/crm/bookings/${bookingId}` }: { bookingId: string; backHref?: string }) {
  const router = useRouter();
  const [b, setB] = useState<BookingFulfilment["booking"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [edForm, setEdForm] = useState({ expectedDeliveryAt: "", notes: "" });

  useEffect(() => {
    api
      .get<BookingFulfilment>(`/crm/bookings/${bookingId}/fulfilment`)
      .then(({ data }) => {
        setB(data.booking);
        setEdForm({
          expectedDeliveryAt: data.booking.expectedDeliveryAt ? data.booking.expectedDeliveryAt.slice(0, 10) : "",
          notes: data.booking.notes ?? "",
        });
      })
      .catch((e) => setError(errMsg(e, "Booking not found")));
  }, [bookingId]);

  async function save() {
    setSaving(true);
    try {
      await api.patch(`/crm/bookings/${bookingId}`, {
        expectedDeliveryAt: edForm.expectedDeliveryAt || null,
        notes: edForm.notes || null,
      });
      toast.success("Booking updated");
      router.push(backHref);
    } catch (e) {
      toast.error(errMsg(e, "Update failed"));
    } finally {
      setSaving(false);
    }
  }

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!b) return <Skeleton className="h-64 w-full" />;
  // Closed bookings are read-only — the detail page hides Edit for them too.
  const open = !["CANCELLED", "COMPLETED"].includes(b.status);

  return (
    <div className="space-y-4">
      <BackLink fallbackHref={backHref} fallbackLabel="Booking" />
      <Card>
        <CardContent className="space-y-5">
          <p className="text-sm font-semibold">{b.name} · {b.model} · {b.customer}</p>
          {!open ? (
            <p className="text-sm text-muted-foreground">This booking is closed and can no longer be edited.</p>
          ) : (
            <div className="grid gap-4">
              <div className="space-y-2 sm:max-w-xs">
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
                  rows={4}
                  value={edForm.notes}
                  onChange={(e) => setEdForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      {open && (
        <div className="flex justify-end gap-2">
          <Button asChild variant="outline"><Link href={backHref}>Cancel</Link></Button>
          <Button disabled={saving} onClick={save}>{saving ? "Saving…" : "Save changes"}</Button>
        </div>
      )}
    </div>
  );
}
