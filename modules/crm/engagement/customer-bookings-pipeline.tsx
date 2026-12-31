"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Pencil } from "lucide-react";
import { api } from "@/lib/axios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BK_STATUS_LABELS } from "@/modules/crm/sales/schema";
import { errMsg } from "@/modules/crm/use-crm-me";
import { PipelineSections, PipelineTracker } from "@/modules/crm/fulfilment/pipeline-sections";
import { VehicleAllocation } from "@/modules/crm/fulfilment/vehicle-allocation";
import type { BookingFulfilment } from "@/modules/crm/fulfilment/schema";

type BookingRow = { id: string; name: string; model: string; status: string; dealer: string | null; createdAt: string };

const CLOSED = ["CANCELLED", "COMPLETED"];

/**
 * Customer 360 → Booking: the open booking's booking-to-delivery steps (KYC,
 * finance, insurance, RTO, handover, documents), workable right here — the same
 * sections and API as the booking page. Closed bookings just link out.
 */
export function CustomerBookingsPipeline({ bookings }: { bookings: BookingRow[] }) {
  const open = bookings.filter((b) => !CLOSED.includes(b.status));
  const closed = bookings.filter((b) => CLOSED.includes(b.status));
  const [selected, setSelected] = useState<string | null>(open[0]?.id ?? null);

  if (bookings.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">No bookings yet.</p>;

  return (
    <div className="space-y-4">
      {open.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {open.map((b) => (
            <Button key={b.id} size="sm" variant={b.id === selected ? "default" : "outline"} onClick={() => setSelected(b.id)}>
              {b.name} · {b.model}
            </Button>
          ))}
        </div>
      )}

      {open.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">No open booking — every booking is delivered or cancelled.</p>
      ) : (
        selected && <OpenBooking key={selected} id={selected} />
      )}

      {closed.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Closed bookings</p>
          <ul className="divide-y rounded-lg border text-sm">
            {closed.map((b) => (
              <li key={b.id}>
                <Link href={`/crm/bookings/${b.id}`} className={cn("flex items-center justify-between gap-2 px-3 py-2 transition-colors hover:bg-accent")}>
                  <span><span className="font-mono text-xs text-primary">{b.name}</span> · {b.model}{b.dealer ? ` · ${b.dealer}` : ""}</span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    {fmtDateTime(b.createdAt).split(",")[0]}
                    <Badge variant="outline" className="text-[11px]">{BK_STATUS_LABELS[b.status] ?? b.status}</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** One open booking's pipeline (re-mounted per booking, so state starts fresh). */
function OpenBooking({ id }: { id: string }) {
  const [d, setD] = useState<BookingFulfilment | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .get<BookingFulfilment>(`/crm/bookings/${id}/fulfilment`)
      .then(({ data }) => alive && setD(data))
      .catch((e) => alive && setError(errMsg(e, "Couldn't load the booking")));
    return () => { alive = false; };
  }, [id]);

  if (error) return <p className="rounded-lg border p-4 text-sm text-muted-foreground">{error}</p>;
  if (!d) return <Skeleton className="h-64 w-full" />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          {d.booking.name} · {d.booking.model}
          <Badge variant="outline">{BK_STATUS_LABELS[d.booking.status] ?? d.booking.status}</Badge>
        </p>
        <span className="flex gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href={`/crm/bookings/${d.booking.id}/edit?back=${encodeURIComponent(`/crm/customers/${d.booking.customerId}?tab=booking`)}`}><Pencil className="size-4" /> Edit</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href={`/crm/bookings/${d.booking.id}`}><ExternalLink className="size-4" /> Open booking page</Link>
          </Button>
        </span>
      </div>
      {/* Same pieces as the booking page, on the same data — the two always match. */}
      <PipelineTracker stages={d.stages} />
      <VehicleAllocation d={d} onChange={setD} />
      <PipelineSections d={d} onChange={setD} />
    </div>
  );
}
