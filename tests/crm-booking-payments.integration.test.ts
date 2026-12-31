import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, respondToAssignment, setSalesperson } from "@/lib/services/crm-leads";
import { createBooking, updateBooking } from "@/lib/services/crm-sales";
import { bookingFulfilment, linkBookingVehicle } from "@/lib/services/crm-fulfilment";
import { bookingPipelineSummary, updatePipeline } from "@/lib/services/crm-booking-pipeline";
import {
  addBookingPayment, clearPaymentOverride, listBookingPayments, setBookingPrice, setPaymentOverride, setPaymentStatus,
  voidBookingPayment,
} from "@/lib/services/crm-booking-payments";
import { customer360 } from "@/lib/services/crm-engagement";
import { deliverVehicle } from "@/lib/services/vehicle-lifecycle";
import { resetDb, makeVehicle } from "./helpers";
import { lead, network, setPrice } from "./crm-fixtures";
import type { BookingPaymentInput } from "@/modules/crm/fulfilment/schema";

// Payment & finance on a booking: platform price + manager override, the
// payments ledger (record / void / refund), the hand-set payment status that
// drives the step and the ERP delivery guard (with a manager override), the
// bookings dashboard balance figures, and dealer isolation.

const ctx = { scope: null, createdBy: "tester" };
const yesterday = () => new Date(Date.now() - 86400_000).toISOString();

async function booked(opts: { price?: number; amount?: number; mobile?: string } = {}) {
  const net = await network();
  if (opts.price) await setPrice("City", opts.price, 5000);
  const r = await captureLead(lead(opts.mobile ? { mobile: opts.mobile } : {}), ctx);
  await respondToAssignment(net.s.ownerA, r.id, { accept: true });
  await setSalesperson(net.s.ownerA, r.id, net.execA.id);
  const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
  const b = await createBooking(net.s.execA, { customerId: l.customerId, leadId: r.id, model: "City", amount: opts.amount ?? 100000 });
  await updateBooking(net.s.execA, b.id, { paymentStatus: "Token received", status: "CONFIRMED" });
  return { net, bookingId: b.id, customerId: l.customerId };
}
const upi = (amount: number, extra: Partial<BookingPaymentInput> = {}): BookingPaymentInput =>
  ({ payer: "CUSTOMER", kind: "RECEIPT", mode: "UPI", amount, receivedAt: yesterday(), reference: `UTR-${amount}`, ...extra });

/** A booking whose vehicle is ready to go except for payment. */
async function readyForDelivery(net: Awaited<ReturnType<typeof network>>, bookingId: string, vin: string) {
  const v = await makeVehicle(vin, { model: "City", dealerId: net.dealerA.id, status: "PDI_DONE" });
  await linkBookingVehicle(net.s.ownerA, bookingId, v.id);
  await prisma.booking.update({ where: { id: bookingId }, data: { kycStatus: "VERIFIED" } });
  return v;
}

describe("CRM — booking payment & finance", () => {
  beforeEach(resetDb);

  it("price is synced from the platform; only a manager changes it, with a reason", async () => {
    const { net, bookingId } = await booked({ price: 120000, amount: 5000 });
    let f = await bookingFulfilment(net.s.execA, bookingId);
    // the typed amount is ignored when the platform has a price
    expect(f.booking).toMatchObject({ amount: 120000, platformPrice: 120000, priceOverriddenBy: null });

    await expect(setBookingPrice(net.s.execA, bookingId, { amount: 115000, reason: "Offer" })).rejects.toThrow(/owner \/ manager/);
    await expect(setBookingPrice(net.s.ownerA, bookingId, { amount: 115000 })).rejects.toThrow(/reason/);
    await setBookingPrice(net.s.ownerA, bookingId, { amount: 115000, reason: "Festive offer" });
    f = await bookingFulfilment(net.s.execA, bookingId);
    expect(f.booking).toMatchObject({ amount: 115000, platformPrice: 120000, priceOverriddenBy: "Owner A", priceOverrideReason: "Festive offer" });
    expect(await prisma.auditLog.count({ where: { entityId: bookingId, action: "PRICE_CHANGED", reason: "Festive offer" } })).toBe(1);
    // Balance figures follow the booking's (changed) price.
    await addBookingPayment(net.s.execA, bookingId, upi(15000));
    expect((await bookingFulfilment(net.s.execA, bookingId)).payment.summary.balance).toBe(100000);
    // Back to the platform price clears the change (no reason needed).
    await setBookingPrice(net.s.ownerA, bookingId, { amount: 120000 });
    f = await bookingFulfilment(net.s.execA, bookingId);
    expect(f.booking).toMatchObject({ amount: 120000, priceOverriddenBy: null, priceOverrideReason: null });
  });

  it("without a platform price the typed booking price is used", async () => {
    const { net, bookingId } = await booked({ amount: 99000 });
    expect((await bookingFulfilment(net.s.execA, bookingId)).booking).toMatchObject({ amount: 99000, platformPrice: null });
  });

  it("records payments with validation; recording never changes the hand-set status", async () => {
    const { net, bookingId } = await booked();
    const s = net.s.execA;
    await expect(addBookingPayment(s, bookingId, upi(1000, { reference: "" }))).rejects.toThrow(/reference/);
    await expect(addBookingPayment(s, bookingId, upi(1000, { receivedAt: new Date(Date.now() + 3 * 86400_000).toISOString() }))).rejects.toThrow(/future/);
    await expect(addBookingPayment(s, bookingId, upi(1000, { payer: "FINANCIER", mode: "LOAN_DISBURSAL" }))).rejects.toThrow(/Finance/);
    await expect(addBookingPayment(s, bookingId, upi(1000, { mode: "LOAN_DISBURSAL" }))).rejects.toThrow(/bank/);
    await expect(addBookingPayment(s, bookingId, upi(1000, { kind: "REFUND" }))).rejects.toThrow(/can't exceed/);

    await addBookingPayment(s, bookingId, upi(30000));
    await addBookingPayment(s, bookingId, { payer: "CUSTOMER", kind: "RECEIPT", mode: "CASH", amount: 20000, receivedAt: yesterday(), receiptNo: "R-9" });
    const f = await bookingFulfilment(s, bookingId);
    expect(f.payment.summary).toMatchObject({ received: 50000, balance: 50000, dueCustomer: 50000 });
    expect(f.booking.paymentStatus).toBe("Token received"); // untouched
    expect(f.payments).toHaveLength(2);
    expect(f.payments.every((p) => p.recordedBy === "Exec A")).toBe(true);
    // Marking Fully paid while records show money due just hints.
    await setPaymentStatus(s, bookingId, "Fully paid");
    const g = await bookingFulfilment(s, bookingId);
    expect(g.payment.stepDone).toBe(true);
    expect(g.payment.hint).toMatch(/₹50,000 still due/);
    await expect(setPaymentStatus(s, bookingId, "Paid-ish")).rejects.toThrow(/valid payment status/);
  });

  it("voiding: managers only, with a reason; voided stays listed but stops counting", async () => {
    const { net, bookingId } = await booked();
    await addBookingPayment(net.s.execA, bookingId, upi(40000));
    const [p] = await listBookingPayments(net.s.execA, bookingId);
    await expect(voidBookingPayment(net.s.execA, bookingId, p.id, "dup")).rejects.toThrow(/owner \/ manager/);
    await expect(voidBookingPayment(net.s.ownerA, bookingId, p.id, " ")).rejects.toThrow(/reason/);
    await voidBookingPayment(net.s.ownerA, bookingId, p.id, "Entered twice");
    await expect(voidBookingPayment(net.s.ownerA, bookingId, p.id, "again")).rejects.toThrow(/already voided/);
    const f = await bookingFulfilment(net.s.execA, bookingId);
    expect(f.payments[0]).toMatchObject({ voidedBy: "Owner A", voidReason: "Entered twice" });
    expect(f.payments[0].voidedAt).not.toBeNull();
    expect(f.payment.summary.received).toBe(0);
    expect(await prisma.bookingPayment.count({ where: { bookingId } })).toBe(1); // never deleted

    // A receipt that a refund depends on can't be voided first.
    await addBookingPayment(net.s.execA, bookingId, upi(10000));
    await addBookingPayment(net.s.execA, bookingId, upi(4000, { kind: "REFUND", mode: "CASH", reference: null }));
    const rec = (await listBookingPayments(net.s.execA, bookingId)).find((x) => x.amount === 10000)!;
    await expect(voidBookingPayment(net.s.ownerA, bookingId, rec.id, "x")).rejects.toThrow(/void the refund first/);
  });

  it("finance: the bank's disbursal goes on the ledger; switching off finance needs it voided first", async () => {
    const { net, bookingId } = await booked();
    const s = net.s.execA;
    await updatePipeline(s, bookingId, { section: "payment", paymentMode: "FINANCE", financeStatus: "APPROVED", financier: "HDFC", loanAmount: 80000 });
    await addBookingPayment(s, bookingId, upi(20000));
    let f = await bookingFulfilment(s, bookingId);
    expect(f.payment.summary).toMatchObject({ dueBank: 80000, dueCustomer: 0, balance: 80000 });
    await addBookingPayment(s, bookingId, { payer: "FINANCIER", kind: "RECEIPT", mode: "LOAN_DISBURSAL", amount: 80000, receivedAt: yesterday(), reference: "NEFT-1" });
    f = await bookingFulfilment(s, bookingId);
    expect(f.payment.summary).toMatchObject({ paidFinancier: 80000, balance: 0 });
    await expect(updatePipeline(s, bookingId, { section: "payment", paymentMode: "CASH", financeStatus: "NOT_REQUIRED" })).rejects.toThrow(/void it/);
  });

  it("delivery waits for the hand-set payment step (status, loan, DO), naming what's open", async () => {
    const { net, bookingId } = await booked();
    const v = await readyForDelivery(net, bookingId, "VIN-PAY-1");
    await addBookingPayment(net.s.execA, bookingId, upi(60000));
    await expect(deliverVehicle(v.id, { customerName: "Ravi Kumar" })).rejects.toThrow(/payment & finance isn't complete.*Fully paid.*₹40,000 due/);
    expect((await bookingFulfilment(net.s.execA, bookingId)).payment.deliveryBlock).toMatch(/₹40,000/);

    // Finance: Fully paid alone isn't enough without approval + DO.
    await updatePipeline(net.s.execA, bookingId, { section: "payment", paymentMode: "FINANCE", financeStatus: "APPROVED", financier: "HDFC", loanAmount: 40000 });
    await setPaymentStatus(net.s.execA, bookingId, "Fully paid");
    await expect(deliverVehicle(v.id, { customerName: "Ravi Kumar" })).rejects.toThrow(/Delivery Order/);
    await updatePipeline(net.s.execA, bookingId, { section: "payment", paymentMode: "FINANCE", financeStatus: "APPROVED", financier: "HDFC", loanAmount: 40000, doNumber: "DO-1" });
    await deliverVehicle(v.id, { customerName: "Ravi Kumar" });
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).status).toBe("COMPLETED");
  });

  it("a manager can allow delivery with payment pending — who / when / why kept", async () => {
    const { net, bookingId } = await booked();
    const v = await readyForDelivery(net, bookingId, "VIN-PAY-2");
    await expect(setPaymentOverride(net.s.execA, bookingId, "trust")).rejects.toThrow(/owner \/ manager/);
    await expect(setPaymentOverride(net.s.ownerA, bookingId, "")).rejects.toThrow(/reason/);
    await setPaymentOverride(net.s.ownerA, bookingId, "Balance by cheque on delivery");
    let f = await bookingFulfilment(net.s.execA, bookingId);
    expect(f.pipeline).toMatchObject({ paymentOverrideBy: "Owner A", paymentOverrideReason: "Balance by cheque on delivery" });
    expect(f.payment.deliveryBlock).toBeNull();
    expect(f.pipeline.gaps).not.toContain("payment");
    // removing it blocks again; re-allow and deliver
    await clearPaymentOverride(net.s.ownerA, bookingId);
    await expect(deliverVehicle(v.id, { customerName: "Ravi Kumar" })).rejects.toThrow(/payment & finance/);
    await setPaymentOverride(net.s.ownerA, bookingId, "Balance by cheque on delivery");
    await deliverVehicle(v.id, { customerName: "Ravi Kumar" });
    f = await bookingFulfilment(net.s.execA, bookingId);
    expect(f.stages.find((x) => x.key === "DELIVERED")!.state).toBe("done");
    // The balance can still be recorded and the status set after delivery.
    await addBookingPayment(net.s.execA, bookingId, upi(100000));
    await setPaymentStatus(net.s.execA, bookingId, "Fully paid");
    expect((await bookingFulfilment(net.s.execA, bookingId)).payment.summary.balance).toBe(0);
  });

  it("bookings dashboard: balance column, 'balance pending' filter and KPIs; Customer 360 shows it too", async () => {
    const { net, bookingId, customerId } = await booked();
    await addBookingPayment(net.s.execA, bookingId, upi(30000));
    let sum = await bookingPipelineSummary(net.s.central);
    expect(sum.kpis).toMatchObject({ balancePending: 1, amountDue: 70000 });
    expect(sum.rows[0]).toMatchObject({ paid: 30000, balance: 70000, dueCustomer: 70000, dueBank: 0, paymentStatus: "Token received" });
    expect((await bookingPipelineSummary(net.s.central, { balance: "PENDING" })).rows).toHaveLength(1);
    expect(sum.stages.find((x) => x.key === "FINANCE")!.label).toBe("Payment & finance");
    const c = await customer360(net.s.ownerA, customerId);
    expect(c.bookings[0]).toMatchObject({ amount: 100000, paid: 30000, balance: 70000 });

    await addBookingPayment(net.s.execA, bookingId, upi(70000));
    sum = await bookingPipelineSummary(net.s.central);
    expect(sum.kpis).toMatchObject({ balancePending: 0, amountDue: 0 });
    expect((await bookingPipelineSummary(net.s.central, { balance: "PENDING" })).rows).toHaveLength(0);
  });

  it("cancelled booking: no new receipts, refunds still recorded", async () => {
    const { net, bookingId } = await booked();
    await addBookingPayment(net.s.execA, bookingId, upi(10000));
    await updateBooking(net.s.ownerA, bookingId, { status: "CANCELLED", reason: "Customer withdrew" });
    await expect(addBookingPayment(net.s.execA, bookingId, upi(5000))).rejects.toThrow(/cancelled/);
    await addBookingPayment(net.s.execA, bookingId, upi(10000, { kind: "REFUND", mode: "NEFT_RTGS", reference: "NEFT-R1" }));
    await setPaymentStatus(net.s.execA, bookingId, "Refunded");
    await expect(setPaymentStatus(net.s.execA, bookingId, "Fully paid")).rejects.toThrow(/refunded/);
    const sum = await bookingPipelineSummary(net.s.central);
    expect(sum.kpis.balancePending).toBe(0); // cancelled bookings don't count
  });

  it("dealer isolation: another dealer can't see or touch the payments", async () => {
    const { net, bookingId } = await booked();
    await addBookingPayment(net.s.execA, bookingId, upi(10000));
    const [p] = await listBookingPayments(net.s.execA, bookingId);
    const B = net.s.ownerB;
    await expect(listBookingPayments(B, bookingId)).rejects.toThrow(/not found/i);
    await expect(addBookingPayment(B, bookingId, upi(1))).rejects.toThrow(/not found/i);
    await expect(voidBookingPayment(B, bookingId, p.id, "x")).rejects.toThrow(/not found/i);
    await expect(setPaymentStatus(B, bookingId, "Fully paid")).rejects.toThrow(/not found/i);
    await expect(setPaymentOverride(B, bookingId, "x")).rejects.toThrow(/not found/i);
    await expect(setBookingPrice(B, bookingId, { amount: 1, reason: "x" })).rejects.toThrow(/not found/i);
    expect((await bookingPipelineSummary(B)).rows).toHaveLength(0);
    // A payment id can't be voided through another booking either.
    const r2 = await captureLead(lead({ mobile: "9876500000" }), ctx);
    await respondToAssignment(net.s.ownerA, r2.id, { accept: true });
    const l2 = await prisma.lead.findUniqueOrThrow({ where: { id: r2.id } });
    const b2 = await createBooking(net.s.ownerA, { customerId: l2.customerId, leadId: r2.id, model: "City", amount: 1000 });
    await expect(voidBookingPayment(net.s.ownerA, b2.id, p.id, "x")).rejects.toThrow(/not found/i);
  });
});
