"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { BOOKING_STATUSES, BK_STATUS_LABELS, type BookingRow } from "./schema";

export function BookingsView() {
  const [status, setStatus] = useState("all");
  const [rows, setRows] = useState<BookingRow[]>([]);
  useEffect(() => {
    api.get<BookingRow[]>(`/crm/bookings?status=${status}`).then(({ data }) => setRows(data));
  }, [status]);

  return (
    <div className="space-y-3">
      <Select value={status} onValueChange={setStatus}>
        <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          {BOOKING_STATUSES.map((s) => <SelectItem key={s} value={s}>{BK_STATUS_LABELS[s]}</SelectItem>)}
        </SelectContent>
      </Select>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No bookings yet.{" "}
              <Link href="/crm/bookings/new" className="text-primary hover:underline">
                Create one
              </Link>{" "}
              or book from a lead&apos;s quotation.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Booking</th>
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 font-medium">Model</th>
                  <th className="p-3 text-right font-medium">Amount</th>
                  <th className="p-3 font-medium">Expected delivery</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id} className="border-b last:border-0">
                    <td className="p-3">
                      <Link href={`/crm/bookings/${b.id}`} className="font-mono text-xs text-primary hover:underline">{b.name}</Link>
                    </td>
                    <td className="p-3">{b.customer}</td>
                    <td className="p-3">{b.model}{b.variant ? ` · ${b.variant}` : ""}</td>
                    <td className="p-3 text-right tabular-nums">{fmtMoney(b.amount)}</td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{b.expectedDeliveryAt ? fmtDateTime(b.expectedDeliveryAt) : "—"}</td>
                    <td className="p-3"><Badge variant="outline">{BK_STATUS_LABELS[b.status] ?? b.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
