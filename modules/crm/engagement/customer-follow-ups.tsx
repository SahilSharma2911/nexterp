"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/axios";
import { Skeleton } from "@/components/ui/skeleton";
import { FollowUpsBasic } from "./follow-ups-basic";
import type { FollowUpRow } from "./schema";

/** A customer's follow-ups (calls / WhatsApp) — general or about one of their bookings. */
export function CustomerFollowUps({
  customerId, bookings, initialBooking,
}: {
  customerId: string; bookings: { id: string; name: string; model: string; status: string }[];
  /** Booking to pre-select in "About" (?booking= from a booking's "Schedule follow-up"). */
  initialBooking?: string | null;
}) {
  const [rows, setRows] = useState<FollowUpRow[] | null>(null);
  const load = () => api.get<FollowUpRow[]>(`/crm/customers/${customerId}/follow-ups`).then(({ data }) => setRows(data)).catch(() => setRows([]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [customerId]);
  if (!rows) return <Skeleton className="h-48 w-full" />;
  return (
    <FollowUpsBasic
      key={initialBooking ?? "general"}
      initialBooking={initialBooking}
      customerId={customerId}
      rows={rows}
      onChange={load}
      // Cancelled bookings need no more calls.
      bookings={bookings.filter((b) => b.status !== "CANCELLED")}
    />
  );
}
