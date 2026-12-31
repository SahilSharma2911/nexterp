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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtMoney } from "@/lib/format";
import { errMsg } from "@/modules/crm/use-crm-me";
import {
  NEEDS_REFERENCE, PAYER_LABELS, PAYERS, PAYMENT_KIND_LABELS, PAYMENT_KINDS, PAYMENT_METHOD_LABELS, PAYMENT_METHODS,
} from "@/lib/booking-payments";
import type { BookingFulfilment } from "./schema";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Full page: record a receipt or refund on a booking, then return to where it was opened from. */
export function RecordPaymentForm({ bookingId, backHref }: { bookingId: string; backHref: string }) {
  const router = useRouter();
  const [d, setD] = useState<BookingFulfilment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({
    payer: "CUSTOMER", kind: "RECEIPT", mode: "UPI", amount: "", receivedAt: today(), reference: "", receiptNo: "", notes: "",
  });

  useEffect(() => {
    api
      .get<BookingFulfilment>(`/crm/bookings/${bookingId}/fulfilment`)
      .then(({ data }) => {
        setD(data);
        // Nothing left to collect on a cancelled booking — default to a refund.
        if (data.booking.status === "CANCELLED") setF((x) => ({ ...x, kind: "REFUND" }));
      })
      .catch((e) => setError(errMsg(e, "Booking not found")));
  }, [bookingId]);

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!d) return <Skeleton className="h-64 w-full" />;
  const finance = d.pipeline.paymentMode === "FINANCE";
  // The bank pays only on finance bookings, and a loan disbursal comes only from the bank.
  const payers = finance ? PAYERS : PAYERS.filter((p) => p !== "FINANCIER");
  const modes = PAYMENT_METHODS.filter((m) => (m === "LOAN_DISBURSAL" ? f.payer === "FINANCIER" : true));
  const needsRef = NEEDS_REFERENCE.has(f.mode);
  const sum = d.payment.summary;
  const set = (patch: Partial<typeof f>) =>
    setF((x) => {
      const next = { ...x, ...patch };
      if (patch.payer === "FINANCIER" && x.payer !== "FINANCIER") next.mode = "LOAN_DISBURSAL";
      if (patch.payer === "CUSTOMER" && next.mode === "LOAN_DISBURSAL") next.mode = "UPI";
      return next;
    });

  async function save() {
    setSaving(true);
    try {
      await api.post(`/crm/bookings/${bookingId}/payments`, {
        payer: f.payer, kind: f.kind, mode: f.mode, amount: Number(f.amount),
        // Noon local time, so the date never slips a day across time zones.
        receivedAt: new Date(`${f.receivedAt}T12:00:00`).toISOString(),
        reference: f.reference || null, receiptNo: f.receiptNo || null, notes: f.notes || null,
      });
      toast.success(f.kind === "REFUND" ? "Refund recorded" : "Payment recorded");
      router.push(backHref);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't record the payment"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <BackLink fallbackHref={backHref} fallbackLabel="Booking" />
      <Card>
        <CardContent className="space-y-5">
          <div className="space-y-1">
            <p className="text-sm font-semibold">{d.booking.name} · {d.booking.model} · {d.booking.customer}</p>
            <p className="text-xs text-muted-foreground">
              Price {fmtMoney(d.booking.amount)} · received {fmtMoney(sum.received)} · balance {fmtMoney(sum.balance)}
              {finance && sum.balance > 0 ? ` (customer ${fmtMoney(sum.dueCustomer)}, bank ${fmtMoney(sum.dueBank)})` : ""}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="pay-kind">Type</Label>
              <Select value={f.kind} onValueChange={(v) => set({ kind: v })}>
                <SelectTrigger id="pay-kind" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{PAYMENT_KINDS.map((k) => <SelectItem key={k} value={k}>{PAYMENT_KIND_LABELS[k]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pay-payer">{f.kind === "REFUND" ? "Refunded to" : "Paid by"}</Label>
              <Select value={f.payer} onValueChange={(v) => set({ payer: v })}>
                <SelectTrigger id="pay-payer" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{payers.map((p) => <SelectItem key={p} value={p}>{PAYER_LABELS[p]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pay-mode">Mode</Label>
              <Select value={f.mode} onValueChange={(v) => set({ mode: v })}>
                <SelectTrigger id="pay-mode" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{modes.map((m) => <SelectItem key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pay-amt">Amount (₹)</Label>
              <Input id="pay-amt" type="number" min={0} step="0.01" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pay-date">{f.kind === "REFUND" ? "Refunded on" : "Received on"}</Label>
              <Input id="pay-date" type="date" max={today()} value={f.receivedAt} onChange={(e) => set({ receivedAt: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pay-ref">Reference{needsRef ? "" : " (optional)"}</Label>
              <Input id="pay-ref" placeholder={f.mode === "CHEQUE" ? "Cheque no." : "UTR / transaction id"} value={f.reference} onChange={(e) => set({ reference: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pay-rcpt">Receipt no. (optional)</Label>
              <Input id="pay-rcpt" value={f.receiptNo} onChange={(e) => set({ receiptNo: e.target.value })} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pay-notes">Notes (optional)</Label>
            <Textarea id="pay-notes" rows={3} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
          </div>
          <p className="text-xs text-muted-foreground">
            Recording a payment doesn&apos;t change the booking&apos;s payment status — set it on the booking when you&apos;re ready.
          </p>
        </CardContent>
      </Card>
      <div className="flex justify-end gap-2">
        <Button asChild variant="outline"><Link href={backHref}>Cancel</Link></Button>
        <Button disabled={saving || !(Number(f.amount) > 0)} onClick={save}>{saving ? "Saving…" : f.kind === "REFUND" ? "Record refund" : "Record payment"}</Button>
      </div>
    </div>
  );
}
