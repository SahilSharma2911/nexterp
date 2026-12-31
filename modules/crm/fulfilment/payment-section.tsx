"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Banknote, CalendarClock, Landmark, Plus, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { errMsg } from "@/modules/crm/use-crm-me";
import { FINANCE_LABELS, FINANCE_STATUSES, PAYMENT_MODE_LABELS, PAYMENT_MODES } from "@/lib/booking-pipeline";
import { PAYER_LABELS, PAYMENT_KIND_LABELS, PAYMENT_METHOD_LABELS } from "@/lib/booking-payments";
import { PAYMENT_STATUS_OPTIONS } from "@/modules/crm/sales/schema";
import type { BookingFulfilment } from "./schema";
import { Actions, F, Field, FormRow, Pick, TONE, num, useSave, type Props } from "./section-kit";

// "Payment & finance" — one component for the booking page and Customer 360 →
// Booking. Everything here is set by hand: the price (platform price unless a
// manager changes it), the payment status, the mode and the loan details. The
// recorded payments are shown as plain sums next to them — they never change
// the status.

const MODE_ICON: Record<string, typeof Banknote> = { CASH: Banknote, ONLINE: Smartphone, FINANCE: Landmark };
const day = (v: string | null) => (v ? v.slice(0, 10) : "");
const dateOnly = (v: string | null) => (v ? fmtDateTime(v).split(",")[0] : "—");

/** PUT/POST/DELETE a payment endpoint that answers with the refreshed booking. */
function useCall(onChange: Props["onChange"]) {
  const [busy, setBusy] = useState(false);
  async function call(method: "put" | "post" | "delete", url: string, body: unknown, ok: string) {
    setBusy(true);
    try {
      const { data } = await api.request<BookingFulfilment>({ method, url, data: body });
      onChange(data);
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(errMsg(e, "Couldn't save"));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, call };
}

export function PaymentFinanceSection({ d, onChange }: Props) {
  const b = d.booking;
  const p = d.pipeline;
  const sum = d.payment.summary;
  const fin = p.paymentMode === "FINANCE";
  const cancelled = b.status === "CANCELLED";
  const stepTone = d.payment.stepDone ? TONE.APPROVED : fin && p.financeStatus === "REJECTED" ? TONE.REJECTED : TONE.PENDING;
  const { busy, call } = useCall(onChange);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          Payment &amp; finance
          <Badge variant="outline" className={stepTone}>{d.payment.stepDone ? "Done" : fin && p.financeStatus === "REJECTED" ? "Loan rejected" : "Pending"}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <PriceRow d={d} onChange={onChange} />

        {/* Summary strip: price · received · balance · the status staff picked. */}
        <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Price" value={fmtMoney(b.amount)} />
          <Field label="Received (recorded)" value={fmtMoney(sum.received)} />
          <div>
            <p className="text-xs text-muted-foreground">Balance (recorded)</p>
            <p className="text-sm font-medium">{fmtMoney(sum.balance)}</p>
            {fin && sum.balance > 0 && (
              <p className="text-xs text-muted-foreground">Customer {fmtMoney(sum.dueCustomer)} · Bank {fmtMoney(sum.dueBank)}</p>
            )}
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Payment status</p>
            <Select
              value={b.paymentStatus ?? ""}
              disabled={busy}
              onValueChange={(v) => call("put", `/crm/bookings/${b.id}/payment-status`, { paymentStatus: v }, "Payment status updated")}
            >
              <SelectTrigger className="h-8 w-full" aria-label="Payment status"><SelectValue placeholder="Not recorded" /></SelectTrigger>
              <SelectContent>{PAYMENT_STATUS_OPTIONS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        {d.payment.hint && <p className="text-xs text-muted-foreground">{d.payment.hint}</p>}

        <ModeAndFinance d={d} onChange={onChange} />

        <PaymentsLedger d={d} onChange={onChange} />

        {!d.payment.stepDone && d.payment.gaps.length > 0 && (
          <p className="text-xs text-muted-foreground">Still open: {d.payment.gaps.join("; ")}.</p>
        )}
        {!cancelled && <DeliveryOverride d={d} onChange={onChange} />}
      </CardContent>
    </Card>
  );
}

// ── price: platform price, or a manager's change with a reason ──────────────
function PriceRow({ d, onChange }: Props) {
  const b = d.booking;
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ amount: "", reason: "" });
  const { busy, call } = useCall(onChange);
  const changed = !!b.priceOverriddenAt;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          {b.platformPrice != null ? <>Platform price <span className="font-medium">{fmtMoney(b.platformPrice)}</span></> : <span className="text-muted-foreground">No platform price for this model — price entered at booking</span>}
          {changed && (
            <span className="text-muted-foreground"> · changed to <span className="font-medium text-foreground">{fmtMoney(b.amount)}</span> by {b.priceOverriddenBy} ({dateOnly(b.priceOverriddenAt)}) — {b.priceOverrideReason}</span>
          )}
        </p>
        {d.canManagePayments && d.editable && !editing && (
          <Button size="sm" variant="outline" onClick={() => { setF({ amount: String(b.amount), reason: "" }); setEditing(true); }}>Change price</Button>
        )}
      </div>
      {editing && (
        <div className="rounded-lg border p-3">
          <FormRow>
            <F label="Booking price (₹)" htmlFor="bp-amt"><Input id="bp-amt" type="number" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></F>
            <F label="Reason for the change" htmlFor="bp-why"><Input id="bp-why" value={f.reason} placeholder="e.g. Festive offer approved by owner" onChange={(e) => setF({ ...f, reason: e.target.value })} /></F>
          </FormRow>
          {b.platformPrice != null && (
            <Button size="sm" variant="link" className="h-auto px-0 text-xs" onClick={() => setF({ ...f, amount: String(b.platformPrice) })}>Use the platform price</Button>
          )}
          <Actions
            saving={busy}
            onCancel={() => setEditing(false)}
            onSave={async () => {
              if (await call("put", `/crm/bookings/${b.id}/price`, { amount: Number(f.amount), reason: f.reason || null }, "Price updated")) setEditing(false);
            }}
          />
        </div>
      )}
    </div>
  );
}

// ── payment mode tiles, loan details, balance due date ──────────────────────
function ModeAndFinance({ d, onChange }: Props) {
  const p = d.pipeline;
  const { saving, save } = useSave(d.booking.id, onChange);
  const [editing, setEditing] = useState(false);
  const pathname = usePathname();
  const init = (mode = p.paymentMode) => ({
    paymentMode: mode,
    financeStatus: p.paymentMode === "FINANCE" ? p.financeStatus : "APPLIED",
    financier: p.financier ?? "", financeAppNo: p.financeAppNo ?? "", financeAppliedAt: day(p.financeAppliedAt),
    loanApplied: p.loanApplied?.toString() ?? "", loanAmount: p.loanAmount?.toString() ?? "",
    downPayment: p.downPayment?.toString() ?? "", tenureMonths: p.tenureMonths?.toString() ?? "",
    emi: p.emi?.toString() ?? "", processingFee: p.processingFee?.toString() ?? "",
    doNumber: p.doNumber ?? "", doDate: day(p.doDate), financeRef: p.financeRef ?? "", remarks: p.financeRemarks ?? "",
    balanceDueAt: day(p.balanceDueAt),
  });
  const [f, setF] = useState(() => init());
  const open = (mode?: string) => { setF(init(mode)); setEditing(true); };
  const mode = editing ? f.paymentMode : p.paymentMode;
  const onCustomer = pathname?.startsWith("/crm/customers/");
  // Staff schedule the call themselves — Customer 360 → Follow-ups, about this booking.
  const followUpHref = `/crm/customers/${d.booking.customerId}?tab=followups&booking=${d.booking.id}`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">How the customer is paying</p>
        {d.editable && !editing && <Button size="sm" variant="outline" onClick={() => open()}>Update</Button>}
      </div>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment mode">
        {PAYMENT_MODES.map((m) => {
          const Icon = MODE_ICON[m];
          const on = mode === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={!d.editable}
              onClick={() => (editing ? setF({ ...f, paymentMode: m }) : m !== p.paymentMode && open(m))}
              className={cn(
                "flex flex-col items-center gap-1 rounded-lg border px-2 py-3 text-xs font-medium transition-colors disabled:cursor-default",
                on ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent",
              )}
            >
              <Icon className="size-4" />
              {PAYMENT_MODE_LABELS[m]}
            </button>
          );
        })}
      </div>

      {!editing ? (
        <div className="space-y-3">
          {p.paymentMode === "FINANCE" && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Financier" value={p.financier} />
                <Field label="Loan status" value={<Badge variant="outline" className={TONE[p.financeStatus] ?? ""}>{FINANCE_LABELS[p.financeStatus]}</Badge>} />
                <Field label="Application no. / date" value={p.financeAppNo ? `${p.financeAppNo}${p.financeAppliedAt ? ` · ${dateOnly(p.financeAppliedAt)}` : ""}` : "—"} />
                <Field label="Applied for" value={p.loanApplied != null ? fmtMoney(p.loanApplied) : "—"} />
                <Field label="Sanctioned" value={p.loanAmount != null ? fmtMoney(p.loanAmount) : "—"} />
                <Field label="Down payment" value={p.downPayment != null ? fmtMoney(p.downPayment) : "—"} />
                <Field label="Tenure · EMI" value={p.tenureMonths ? `${p.tenureMonths} months${p.emi != null ? ` · ${fmtMoney(p.emi)}` : ""}` : "—"} />
                <Field label="Processing fee" value={p.processingFee != null ? fmtMoney(p.processingFee) : "—"} />
                <Field label="Delivery Order (DO)" value={p.doNumber ? `${p.doNumber}${p.doDate ? ` · ${dateOnly(p.doDate)}` : ""}` : "—"} />
                {p.financeRef && <Field label="Sanction ref." value={p.financeRef} />}
                {p.financeRemarks && <div className="sm:col-span-3"><Field label="Remarks" value={p.financeRemarks} /></div>}
              </div>
              {p.financeStatus === "REJECTED" && (
                <p className="rounded-md border border-rose-200 bg-rose-50 p-2 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                  The loan was rejected. Switch the payment mode to Cash or Online, or update the details to apply with another financier.
                </p>
              )}
            </>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
            <span className="flex items-center gap-2 text-sm">
              <CalendarClock className="size-4 text-muted-foreground" />
              Balance due date: <span className="font-medium">{p.balanceDueAt ? dateOnly(p.balanceDueAt) : "Not set"}</span>
            </span>
            <Button asChild size="sm" variant="outline">
              <Link href={followUpHref} scroll={!onCustomer}>Schedule follow-up</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-lg border p-3">
          {f.paymentMode === "FINANCE" && (
            <>
              <FormRow>
                <F label="Financier / bank" htmlFor="fin"><Input id="fin" value={f.financier} onChange={(e) => setF({ ...f, financier: e.target.value })} /></F>
                <F label="Loan status" htmlFor="fs"><Pick id="fs" value={f.financeStatus} onChange={(v) => setF({ ...f, financeStatus: v })} options={FINANCE_STATUSES.filter((x) => x !== "NOT_REQUIRED")} labels={FINANCE_LABELS} /></F>
                <F label="Application no." htmlFor="fapp"><Input id="fapp" value={f.financeAppNo} onChange={(e) => setF({ ...f, financeAppNo: e.target.value })} /></F>
                <F label="Applied on" htmlFor="fapd"><Input id="fapd" type="date" value={f.financeAppliedAt} onChange={(e) => setF({ ...f, financeAppliedAt: e.target.value })} /></F>
                <F label="Amount applied for (₹)" htmlFor="la0"><Input id="la0" type="number" min={0} value={f.loanApplied} onChange={(e) => setF({ ...f, loanApplied: e.target.value })} /></F>
                <F label="Sanctioned amount (₹)" htmlFor="la"><Input id="la" type="number" min={0} value={f.loanAmount} onChange={(e) => setF({ ...f, loanAmount: e.target.value })} /></F>
                <F label="Down payment (₹)" htmlFor="dp"><Input id="dp" type="number" min={0} value={f.downPayment} onChange={(e) => setF({ ...f, downPayment: e.target.value })} /></F>
                <F label="Tenure (months)" htmlFor="ten"><Input id="ten" type="number" min={1} max={120} value={f.tenureMonths} onChange={(e) => setF({ ...f, tenureMonths: e.target.value })} /></F>
                <F label="EMI (₹)" htmlFor="emi"><Input id="emi" type="number" min={0} value={f.emi} onChange={(e) => setF({ ...f, emi: e.target.value })} /></F>
                <F label="Processing fee (₹)" htmlFor="pf"><Input id="pf" type="number" min={0} value={f.processingFee} onChange={(e) => setF({ ...f, processingFee: e.target.value })} /></F>
                <F label="Delivery Order (DO) no." htmlFor="do"><Input id="do" value={f.doNumber} placeholder="After approval" onChange={(e) => setF({ ...f, doNumber: e.target.value })} /></F>
                <F label="DO date" htmlFor="dod"><Input id="dod" type="date" value={f.doDate} onChange={(e) => setF({ ...f, doDate: e.target.value })} /></F>
                <F label="Sanction ref." htmlFor="fref"><Input id="fref" value={f.financeRef} onChange={(e) => setF({ ...f, financeRef: e.target.value })} /></F>
              </FormRow>
              <F label={f.financeStatus === "REJECTED" ? "Reason for rejection" : "Remarks"} htmlFor="frm"><Input id="frm" value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></F>
            </>
          )}
          <div className="sm:max-w-xs">
            <F label="Balance due date" htmlFor="bdue"><Input id="bdue" type="date" value={f.balanceDueAt} onChange={(e) => setF({ ...f, balanceDueAt: e.target.value })} /></F>
          </div>
          <p className="text-xs text-muted-foreground">When the customer will pay the balance — for your reference. Use &quot;Schedule follow-up&quot; to set a reminder call.</p>
          <Actions
            saving={saving}
            onCancel={() => setEditing(false)}
            onSave={async () => {
              const loan = f.paymentMode === "FINANCE";
              const ok = await save({
                section: "payment", paymentMode: f.paymentMode, financeStatus: loan ? f.financeStatus : "NOT_REQUIRED",
                financier: f.financier || null, financeAppNo: f.financeAppNo || null, financeAppliedAt: f.financeAppliedAt || null,
                loanApplied: num(f.loanApplied), loanAmount: num(f.loanAmount), downPayment: num(f.downPayment),
                tenureMonths: num(f.tenureMonths), emi: num(f.emi), processingFee: num(f.processingFee),
                doNumber: f.doNumber || null, doDate: f.doDate || null, financeRef: f.financeRef || null,
                remarks: f.remarks || null, balanceDueAt: f.balanceDueAt || null,
              }, "Payment & finance updated");
              if (ok) setEditing(false);
            }}
          />
        </div>
      )}
    </div>
  );
}

// ── payments ledger ─────────────────────────────────────────────────────────
function PaymentsLedger({ d, onChange }: Props) {
  const pathname = usePathname();
  const [voiding, setVoiding] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  // Back to wherever "Record payment" was opened from (booking page or Customer 360).
  const back = pathname?.startsWith("/crm/customers/") ? `?back=${encodeURIComponent(`${pathname}?tab=booking`)}` : "";
  const canRecord = d.booking.status !== "CANCELLED" || d.payment.summary.received > 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">Payments recorded</p>
        {canRecord && (
          <Button asChild size="sm">
            <Link href={`/crm/bookings/${d.booking.id}/payments/new${back}`}><Plus className="size-4" /> Record payment</Link>
          </Button>
        )}
      </div>
      {d.payments.length === 0 ? (
        <p className="rounded-lg border border-dashed p-3 text-center text-sm text-muted-foreground">No payments recorded yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="p-2 font-medium">Date</th>
                <th className="p-2 font-medium">From</th>
                <th className="p-2 font-medium">Mode</th>
                <th className="p-2 text-right font-medium">Amount</th>
                <th className="p-2 font-medium">Reference</th>
                <th className="p-2 font-medium">Receipt no.</th>
                <th className="p-2 font-medium">By</th>
                {d.canManagePayments && <th className="p-2"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {d.payments.map((x) => {
                const voided = !!x.voidedAt;
                return (
                  <tr key={x.id} className="border-b last:border-0 align-top">
                    <td className={cn("p-2 whitespace-nowrap", voided && "text-muted-foreground line-through")}>{dateOnly(x.receivedAt)}</td>
                    <td className={cn("p-2", voided && "text-muted-foreground line-through")}>
                      {PAYER_LABELS[x.payer] ?? x.payer}
                      {x.kind === "REFUND" && <Badge variant="outline" className="ml-1 text-[10px]">{PAYMENT_KIND_LABELS.REFUND}</Badge>}
                    </td>
                    <td className={cn("p-2", voided && "text-muted-foreground line-through")}>{PAYMENT_METHOD_LABELS[x.mode] ?? x.mode}</td>
                    <td className={cn("p-2 text-right tabular-nums", voided && "text-muted-foreground line-through")}>{x.kind === "REFUND" ? "−" : ""}{fmtMoney(x.amount)}</td>
                    <td className={cn("p-2", voided && "text-muted-foreground line-through")}>{x.reference ?? "—"}</td>
                    <td className={cn("p-2", voided && "text-muted-foreground line-through")}>{x.receiptNo ?? "—"}</td>
                    <td className="p-2 text-xs text-muted-foreground">
                      {x.recordedBy ?? "—"}
                      {voided && <span className="block">Voided by {x.voidedBy}: {x.voidReason}</span>}
                    </td>
                    {d.canManagePayments && (
                      <td className="p-2 text-right">
                        {!voided && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setReason(""); setVoiding(x.id); }}>Void</Button>}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        open={!!voiding}
        onOpenChange={(o) => !o && setVoiding(null)}
        title="Void this payment?"
        description={
          <span className="block space-y-2">
            <span className="block">It stays on the list, struck through, and no longer counts. Give the reason.</span>
            <Input aria-label="Reason for voiding" placeholder="e.g. Entered twice" value={reason} onChange={(e) => setReason(e.target.value)} />
          </span>
        }
        confirmLabel="Void payment"
        onConfirm={async () => {
          if (!reason.trim()) throw new Error("Give a reason for voiding the payment.");
          const { data } = await api.post<BookingFulfilment>(`/crm/bookings/${d.booking.id}/payments/${voiding}/void`, { reason });
          onChange(data);
          toast.success("Payment voided");
        }}
      />
    </div>
  );
}

// ── manager's delivery override ─────────────────────────────────────────────
function DeliveryOverride({ d, onChange }: Props) {
  const p = d.pipeline;
  const [reason, setReason] = useState("");
  const { busy, call } = useCall(onChange);
  if (p.paymentOverrideAt)
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        <span>Delivery allowed with payment pending by {p.paymentOverrideBy} on {dateOnly(p.paymentOverrideAt)} — {p.paymentOverrideReason}</span>
        {d.canManagePayments && d.editable && (
          <Button size="sm" variant="outline" className="bg-card" disabled={busy} onClick={() => call("delete", `/crm/bookings/${d.booking.id}/payment-override`, undefined, "Override removed")}>Remove</Button>
        )}
      </div>
    );
  if (d.payment.stepDone || !d.editable || !d.canManagePayments) return null;
  return (
    <div className="space-y-2 border-t pt-3">
      <p className="text-xs text-muted-foreground">Manager only: let the vehicle be delivered before payment &amp; finance is complete.</p>
      <div className="flex flex-wrap items-center gap-2">
        <Input className="h-8 max-w-md" placeholder="Reason (e.g. balance by cheque on delivery day)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <Button size="sm" variant="outline" disabled={busy || !reason.trim()} onClick={async () => { if (await call("post", `/crm/bookings/${d.booking.id}/payment-override`, { reason }, "Delivery allowed")) setReason(""); }}>
          Allow delivery
        </Button>
      </div>
    </div>
  );
}
