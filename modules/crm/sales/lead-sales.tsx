"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fmtMoney } from "@/lib/format";
import { BOOKABLE_QUOTE, BOOKING_FLOW, OPEN_BOOKING, QUOTE_FLOW } from "@/lib/crm-rules";
import { errMsg } from "@/modules/crm/use-crm-me";
import {
  QT_STATUS_LABELS, BK_STATUS_LABELS, PAYMENT_STATUS_OPTIONS,
  type LeadSales, type PriceRow, type QuotationRow, type BookingRow,
} from "./schema";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function BookingLine({ b, onDone }: { b: BookingRow; onDone: () => void }) {
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const next = (BOOKING_FLOW[b.status] ?? []).filter((s) => s !== "CANCELLED");

  async function patch(body: Record<string, unknown>, ok: string) {
    try { await api.patch(`/crm/bookings/${b.id}`, body); toast.success(ok); setCancelling(false); onDone(); } catch (e) { toast.error(errMsg(e)); }
  }
  const open = OPEN_BOOKING.has(b.status);
  return (
    <li className="space-y-1.5 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <Link href={`/crm/bookings/${b.id}`} className="font-mono text-xs text-primary hover:underline">{b.name}</Link> · {b.model} · <span className="font-medium">{fmtMoney(b.amount)}</span>
          <Badge variant="outline" className="ml-2 text-[11px]">{BK_STATUS_LABELS[b.status]}</Badge>
        </span>
        {open && (
          <span className="flex flex-wrap items-center gap-1.5">
            <Select value={b.paymentStatus ?? ""} onValueChange={(v) => patch({ paymentStatus: v }, "Payment status saved")}>
              <SelectTrigger className="h-7 w-36 text-xs"><SelectValue placeholder="Payment…" /></SelectTrigger>
              <SelectContent>{PAYMENT_STATUS_OPTIONS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
            </Select>
            {next.length > 0 && (
              <Select value="" onValueChange={(v) => patch({ status: v }, `Booking ${BK_STATUS_LABELS[v]?.toLowerCase()}`)}>
                <SelectTrigger className="h-7 w-36 text-xs"><SelectValue placeholder="Move to…" /></SelectTrigger>
                <SelectContent>{next.map((s) => <SelectItem key={s} value={s}>{BK_STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
              </Select>
            )}
            <Button size="sm" variant="ghost" className="h-7 text-xs text-destructive" onClick={() => setCancelling(!cancelling)}>Cancel</Button>
          </span>
        )}
      </div>
      {b.notes && <p className="text-xs text-muted-foreground">{b.notes}</p>}
      {cancelling && (
        <div className="flex gap-2">
          <Input placeholder="Why is the customer cancelling?" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button size="sm" variant="destructive" disabled={!reason.trim()} onClick={() => patch({ status: "CANCELLED", reason }, "Booking cancelled")}>Cancel booking</Button>
        </div>
      )}
    </li>
  );
}

export function LeadSalesPanel({
  leadId, customerId, model, onChange,
}: { leadId: string; customerId: string; model: string; onChange?: () => void }) {
  const [data, setData] = useState<LeadSales | null>(null);
  const [prices, setPrices] = useState<PriceRow[]>([]);
  const [priceId, setPriceId] = useState("");
  const [disc, setDisc] = useState("0");
  const [addl, setAddl] = useState("0");
  const [revising, setRevising] = useState<string | null>(null);
  const [revDisc, setRevDisc] = useState("0");

  const load = () => api.get<LeadSales>(`/crm/leads/${leadId}/sales`).then(({ data }) => setData(data)).catch(() => setData(null));
  const refresh = () => { load(); onChange?.(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [leadId]);
  useEffect(() => {
    api.get<PriceRow[]>("/crm/prices").then(({ data }) => {
      const active = data.filter((p) => p.active);
      setPrices(active);
      // Pre-pick the price for the lead's model of interest.
      const m = model.trim().toLowerCase();
      const hit = m ? active.find((p) => p.model.toLowerCase() === m) ?? active.find((p) => p.model.toLowerCase().includes(m)) : undefined;
      if (hit) setPriceId(hit.id);
    }).catch(() => setPrices([]));
  }, [model]);

  const price = useMemo(() => prices.find((p) => p.id === priceId), [prices, priceId]);
  const discount = Number(disc) || 0;
  const total = price ? round2(price.exShowroom - discount + (Number(addl) || 0)) : 0;
  const overLimit = !!price && discount > price.maxDiscount;
  const hasOpenBooking = data?.bookings.some((b) => OPEN_BOOKING.has(b.status)) ?? false;

  async function createQuotation() {
    if (!price) return;
    try {
      const { data: r } = await api.post<{ needsApproval: boolean }>("/crm/quotations", {
        customerId, leadId, model: price.model, variant: price.variant, discount, additionalCharges: Number(addl) || 0,
      });
      setDisc("0"); setAddl("0");
      toast.success(r.needsApproval ? "Quotation created — sent for discount approval" : "Quotation created");
      refresh();
    } catch (e) { toast.error(errMsg(e)); }
  }
  async function setQStatus(id: string, status: string) {
    try { await api.patch(`/crm/quotations/${id}`, { status }); toast.success(`Quotation ${QT_STATUS_LABELS[status]?.toLowerCase()}`); refresh(); } catch (e) { toast.error(errMsg(e)); }
  }
  async function revise(q: QuotationRow) {
    try {
      await api.post(`/crm/quotations/${q.id}/revise`, { discount: Number(revDisc) || 0, additionalCharges: q.additionalCharges });
      setRevising(null); toast.success("Revised quotation created"); refresh();
    } catch (e) { toast.error(errMsg(e)); }
  }
  async function book(q: QuotationRow) {
    try {
      await api.post("/crm/bookings", { customerId, leadId, quotationId: q.id, model: q.model, variant: q.variant, amount: q.total });
      toast.success("Booking created"); refresh();
    } catch (e) { toast.error(errMsg(e)); }
  }

  if (!data) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-sm">Quotations</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {prices.length === 0 ? (
            <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
              No authorised prices yet. {data.canEditPrices ? <Link href="/crm/settings" className="text-primary hover:underline">Add them in CRM settings</Link> : "Ask the central team to add model prices."}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-2">
                  <Label>Model / variant</Label>
                  <Select value={priceId} onValueChange={setPriceId}>
                    <SelectTrigger className="w-48"><SelectValue placeholder="Pick a model" /></SelectTrigger>
                    <SelectContent>{prices.map((p) => <SelectItem key={p.id} value={p.id}>{p.model}{p.variant ? ` · ${p.variant}` : ""}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="qt-disc">Discount ₹</Label>
                  <Input id="qt-disc" className="w-28" type="number" min={0} placeholder="0" value={disc} onChange={(e) => setDisc(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="qt-addl">Additional charges ₹</Label>
                  <Input id="qt-addl" className="w-36" type="number" min={0} placeholder="0" value={addl} onChange={(e) => setAddl(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Quotation total</p>
                  <p className="h-9 text-lg leading-9 font-bold tabular-nums">{fmtMoney(total)}</p>
                </div>
                <Button className="h-9" disabled={!price} onClick={createQuotation}><Plus className="size-4" />Create quotation</Button>
              </div>
              {price && (
                <p className={"text-xs " + (overLimit ? "text-amber-600" : "text-muted-foreground")}>
                  Ex-showroom {fmtMoney(price.exShowroom)} · discount allowed up to {fmtMoney(price.maxDiscount)}
                  {overLimit && " — this quotation will need approval"}
                </p>
              )}
            </>
          )}
          <ul className="divide-y text-sm">
            {data.quotations.map((q) => {
              // Revise has its own button; approving needs a manager.
              const next = (QUOTE_FLOW[q.status] ?? [])
                .filter((st) => st !== "REVISED")
                .filter(() => q.status !== "PENDING_APPROVAL" || data.canApprove);
              return (
                <li key={q.id} className="space-y-1.5 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <span className="font-mono text-xs">{q.name}</span> · {q.model}{q.variant ? ` ${q.variant}` : ""} · <span className="font-medium">{fmtMoney(q.total)}</span>
                      <Badge variant="outline" className="ml-2 text-[11px]">{QT_STATUS_LABELS[q.status]}</Badge>
                      {q.discount > 0 && <span className="ml-1 text-xs text-muted-foreground">−{fmtMoney(q.discount)}</span>}
                    </span>
                    <span className="flex items-center gap-1.5">
                      {next.length > 0 && (
                        <Select value="" onValueChange={(v) => setQStatus(q.id, v)}>
                          <SelectTrigger className="h-7 w-32 text-xs"><SelectValue placeholder="Move to…" /></SelectTrigger>
                          <SelectContent>{next.map((s) => <SelectItem key={s} value={s}>{QT_STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
                        </Select>
                      )}
                      {(q.status === "SHARED" || q.status === "ACCEPTED") && (
                        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setRevising(revising === q.id ? null : q.id); setRevDisc(String(q.discount)); }}>Revise</Button>
                      )}
                      {BOOKABLE_QUOTE.has(q.status) && !hasOpenBooking && (
                        <Button size="sm" variant="outline" className="h-7" onClick={() => book(q)}>Book</Button>
                      )}
                    </span>
                  </div>
                  {q.status === "PENDING_APPROVAL" && !data.canApprove && (
                    <p className="text-xs text-amber-600">Waiting for a manager to approve the discount.</p>
                  )}
                  {revising === q.id && (
                    <div className="flex gap-2">
                      <Input type="number" min={0} placeholder="New discount" value={revDisc} onChange={(e) => setRevDisc(e.target.value)} />
                      <Button size="sm" onClick={() => revise(q)}>Create revision</Button>
                    </div>
                  )}
                </li>
              );
            })}
            {data.quotations.length === 0 && <li className="py-2 text-muted-foreground">No quotations.</li>}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Bookings</CardTitle></CardHeader>
        <CardContent>
          <ul className="divide-y text-sm">
            {data.bookings.map((b) => <BookingLine key={b.id} b={b} onDone={refresh} />)}
            {data.bookings.length === 0 && <li className="py-2 text-muted-foreground">No bookings — share or approve a quotation, then “Book”.</li>}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">A booking completes and the lead converts automatically when the ERP delivers the allocated vehicle.</p>
        </CardContent>
      </Card>
    </div>
  );
}
