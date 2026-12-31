import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { notify } from "@/lib/services/crm-notifications";
import { OPEN_BOOKING } from "@/lib/crm-rules";
import { assertBooking } from "@/lib/crm-scope";
import { canApproveDiscount, type CrmScope } from "@/lib/crm-access";
import { paymentEntryError, paymentSummary } from "@/lib/booking-payments";
import { PAYMENT_STATUS_OPTIONS } from "@/modules/crm/sales/schema";
import type { BookingPaymentInput, BookingPaymentRow } from "@/modules/crm/fulfilment/schema";

// Booking payments ledger + the manual payment controls (status, price change,
// delivery override). Nothing here changes the booking's payment status on its
// own — staff set it; the ledger is the record of what came in.

/** Dealer owner / manager and Seeka: void a payment, change the price, override delivery. */
export const canManagePayments = canApproveDiscount;

const fail = (code: number, msg: string): never => { throw new HttpError(code, msg); };
function requireManager(s: CrmScope, what: string) {
  if (!canManagePayments(s)) fail(403, `Only the dealer owner / manager or Seeka can ${what}.`);
}

export function paymentRow(p: {
  id: string; payer: string; kind: string; mode: string; amount: unknown; receivedAt: Date; reference: string | null;
  receiptNo: string | null; notes: string | null; recordedBy: string | null; voidedAt: Date | null; voidedBy: string | null;
  voidReason: string | null; createdAt: Date;
}): BookingPaymentRow {
  return {
    id: p.id, payer: p.payer, kind: p.kind, mode: p.mode, amount: Number(p.amount), receivedAt: p.receivedAt.toISOString(),
    reference: p.reference, receiptNo: p.receiptNo, notes: p.notes, recordedBy: p.recordedBy,
    voidedAt: p.voidedAt?.toISOString() ?? null, voidedBy: p.voidedBy, voidReason: p.voidReason, createdAt: p.createdAt.toISOString(),
  };
}

/** The booking's payments, newest first — voided ones included (marked). */
export async function listBookingPayments(s: CrmScope, bookingId: string): Promise<BookingPaymentRow[]> {
  await assertBooking(s, bookingId);
  const rows = await prisma.bookingPayment.findMany({ where: { bookingId }, orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }] });
  return rows.map(paymentRow);
}

async function netReceived(bookingId: string) {
  const b = await prisma.booking.findUniqueOrThrow({
    where: { id: bookingId },
    select: { amount: true, paymentMode: true, financeStatus: true, loanAmount: true, payments: { where: { voidedAt: null }, select: { payer: true, kind: true, amount: true } } },
  });
  return paymentSummary({
    amount: Number(b.amount), paymentMode: b.paymentMode, financeStatus: b.financeStatus,
    loanAmount: b.loanAmount == null ? null : Number(b.loanAmount), payments: b.payments,
  }).received;
}

export async function addBookingPayment(s: CrmScope, bookingId: string, v: BookingPaymentInput) {
  const b = await assertBooking(s, bookingId);
  const full = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { name: true, paymentMode: true } });
  const receivedAt = new Date(v.receivedAt);
  const err = paymentEntryError(
    { payer: v.payer, kind: v.kind ?? "RECEIPT", mode: v.mode, amount: v.amount, receivedAt, reference: v.reference },
    { paymentMode: full.paymentMode, status: b.status, net: await netReceived(bookingId) },
  );
  if (err) fail(422, err);
  const p = await prisma.bookingPayment.create({
    data: {
      bookingId, payer: v.payer, kind: v.kind ?? "RECEIPT", mode: v.mode, amount: v.amount, receivedAt,
      reference: v.reference?.trim() || null, receiptNo: v.receiptNo?.trim() || null, notes: v.notes?.trim() || null,
      recordedBy: s.userName,
    },
  });
  await recordAudit(prisma, {
    entity: "Booking", entityId: bookingId, entityLabel: full.name, action: "PAYMENT_RECORDED", actor: s.userName,
    detail: { paymentId: p.id, payer: v.payer, kind: v.kind ?? "RECEIPT", mode: v.mode, amount: v.amount, reference: v.reference ?? null },
  });
  return { id: p.id };
}

/** A wrong entry is never deleted — it's voided with a reason (managers only). */
export async function voidBookingPayment(s: CrmScope, bookingId: string, paymentId: string, reason: string) {
  await assertBooking(s, bookingId);
  requireManager(s, "void a payment");
  if (!reason?.trim()) fail(422, "Give a reason for voiding the payment.");
  const p = await prisma.bookingPayment.findFirst({ where: { id: paymentId, bookingId } });
  if (!p) return fail(404, "Payment not found");
  if (p.voidedAt) fail(409, "This payment is already voided.");
  // Voiding a receipt mustn't leave refunds larger than what was received.
  if (p.kind !== "REFUND" && (await netReceived(bookingId)) - Number(p.amount) < -0.001)
    fail(409, "Refunds on this booking would exceed the money received — void the refund first.");
  await prisma.bookingPayment.update({
    where: { id: paymentId }, data: { voidedAt: new Date(), voidedBy: s.userName, voidReason: reason.trim() },
  });
  await recordAudit(prisma, {
    entity: "Booking", entityId: bookingId, action: "PAYMENT_VOIDED", actor: s.userName, reason: reason.trim(),
    detail: { paymentId, amount: Number(p.amount), mode: p.mode, kind: p.kind },
  });
}

/** Staff pick the payment status by hand (it is never derived from the ledger). */
export async function setPaymentStatus(s: CrmScope, bookingId: string, paymentStatus: string | null) {
  const b = await assertBooking(s, bookingId);
  if (paymentStatus && !(PAYMENT_STATUS_OPTIONS as readonly string[]).includes(paymentStatus)) fail(422, "Pick a valid payment status.");
  const cur = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { paymentStatus: true } });
  if ((cur.paymentStatus ?? null) === (paymentStatus || null)) return;
  if (b.status === "CANCELLED" && paymentStatus !== "Refunded" && paymentStatus !== "Not received")
    fail(409, "This booking is cancelled — its payment can only be marked refunded.");
  await prisma.booking.update({ where: { id: bookingId }, data: { paymentStatus: paymentStatus || null } });
  await recordAudit(prisma, {
    entity: "Booking", entityId: bookingId, action: "PAYMENT_STATUS", actor: s.userName,
    detail: { from: cur.paymentStatus, to: paymentStatus || null },
  });
}

/**
 * Change the booking price away from the platform price (managers, with a
 * reason). Setting it back to the platform price clears the change.
 */
export async function setBookingPrice(s: CrmScope, bookingId: string, v: { amount: number; reason?: string | null }) {
  const b = await assertBooking(s, bookingId);
  requireManager(s, "change the booking price");
  if (!OPEN_BOOKING.has(b.status)) fail(409, "This booking is closed — its price can't be changed.");
  if (!(v.amount >= 0)) fail(422, "Enter a valid price.");
  const cur = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { name: true, amount: true, platformPrice: true } });
  const back = cur.platformPrice != null && Number(cur.platformPrice) === v.amount;
  if (!back && !v.reason?.trim()) fail(422, "Give a reason for changing the price.");
  await prisma.booking.update({
    where: { id: bookingId },
    data: back
      ? { amount: v.amount, priceOverriddenBy: null, priceOverriddenAt: null, priceOverrideReason: null }
      : { amount: v.amount, priceOverriddenBy: s.userName, priceOverriddenAt: new Date(), priceOverrideReason: v.reason!.trim() },
  });
  await recordAudit(prisma, {
    entity: "Booking", entityId: bookingId, entityLabel: cur.name, action: "PRICE_CHANGED", actor: s.userName,
    reason: v.reason?.trim() || (back ? "Back to the platform price" : null),
    detail: { from: Number(cur.amount), to: v.amount, platformPrice: cur.platformPrice == null ? null : Number(cur.platformPrice) },
  });
}

/** Let the vehicle go with payment & finance still open (managers, with a reason). */
export async function setPaymentOverride(s: CrmScope, bookingId: string, reason: string) {
  const b = await assertBooking(s, bookingId);
  requireManager(s, "allow delivery with payment pending");
  if (!OPEN_BOOKING.has(b.status)) fail(409, "This booking is closed.");
  if (!reason?.trim()) fail(422, "Give a reason for allowing delivery with payment pending.");
  const full = await prisma.booking.update({
    where: { id: bookingId },
    data: { paymentOverrideBy: s.userName, paymentOverrideAt: new Date(), paymentOverrideReason: reason.trim() },
    select: { name: true },
  });
  await recordAudit(prisma, { entity: "Booking", entityId: bookingId, action: "PAYMENT_OVERRIDE_SET", actor: s.userName, reason: reason.trim() });
  await notify({
    event: "PaymentOverride", entityType: "Booking", entityId: bookingId, dealerId: b.dealerId, central: true, severity: "WARNING",
    message: `${full.name}: delivery allowed with payment pending — ${reason.trim()}`,
  });
}

export async function clearPaymentOverride(s: CrmScope, bookingId: string) {
  const b = await assertBooking(s, bookingId);
  requireManager(s, "remove the delivery override");
  if (!OPEN_BOOKING.has(b.status)) fail(409, "This booking is closed.");
  await prisma.booking.update({
    where: { id: bookingId }, data: { paymentOverrideBy: null, paymentOverrideAt: null, paymentOverrideReason: null },
  });
  await recordAudit(prisma, { entity: "Booking", entityId: bookingId, action: "PAYMENT_OVERRIDE_CLEARED", actor: s.userName });
}

