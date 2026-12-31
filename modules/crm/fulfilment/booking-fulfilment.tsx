"use client";

import { BackLink } from "@/components/back-link";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Pencil, LifeBuoy } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { BK_STATUS_LABELS } from "@/modules/crm/sales/schema";
import { errMsg } from "@/modules/crm/use-crm-me";
import type { BookingFulfilment } from "./schema";
import { PipelineSections, PipelineTracker } from "./pipeline-sections";
import { VehicleAllocation } from "./vehicle-allocation";


function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-sm font-medium">{value ?? "—"}</p></div>;
}

export function BookingFulfilmentView({ bookingId }: { bookingId: string }) {
  const [d, setD] = useState<BookingFulfilment | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<BookingFulfilment>(`/crm/bookings/${bookingId}/fulfilment`)
      .then(({ data }) => setD(data))
      .catch((e) => setError(errMsg(e, "Booking not found")));
  }, [bookingId]);

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!d) return <Skeleton className="h-64 w-full" />;
  const open = !["CANCELLED", "COMPLETED"].includes(d.booking.status);

  return (
    <div className="space-y-4">
      <BackLink fallbackHref="/crm/bookings" fallbackLabel="Bookings" />
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="flex items-center gap-2 text-sm">
            {d.booking.name} · {d.booking.model}
            <Badge variant="outline">{BK_STATUS_LABELS[d.booking.status] ?? d.booking.status}</Badge>
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href={`/crm/complaints/new?customerId=${d.booking.customerId}&bookingId=${d.booking.id}`}>
                <LifeBuoy className="size-4" /> Raise ticket
              </Link>
            </Button>
            {open && (
              <Button asChild size="sm" variant="outline">
                <Link href={`/crm/bookings/${bookingId}/edit`}><Pencil className="size-4" /> Edit</Link>
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Customer" value={<Link href={`/crm/customers/${d.booking.customerId}`} className="text-primary hover:underline">{d.booking.customer}</Link>} />
          <Field label="Dealer" value={d.booking.dealer} />
          <Field label="Price" value={fmtMoney(d.booking.amount)} />
          <Field label="Expected delivery" value={d.booking.expectedDeliveryAt ? fmtDateTime(d.booking.expectedDeliveryAt) : "—"} />
          <Field label="Payment" value={d.booking.paymentStatus ?? "Not recorded"} />
          {d.booking.notes && <div className="sm:col-span-3"><Field label="Notes" value={d.booking.notes} /></div>}
        </CardContent>
      </Card>

      <PipelineTracker stages={d.stages} />
      <VehicleAllocation d={d} onChange={setD} />
      <PipelineSections d={d} onChange={setD} />
    </div>
  );
}
