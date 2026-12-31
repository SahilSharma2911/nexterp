import { describe, expect, it } from "vitest";
import {
  paymentEntryError, paymentHint, paymentState, paymentStepGaps, paymentSummary, type PaymentLine,
} from "@/lib/booking-payments";

// Booking payments (pure): what the recorded payments add up to (information
// only), and the hand-set "Payment & finance" step that gates delivery.

const pay = (payer: string, amount: PaymentLine["amount"], extra: Partial<PaymentLine> = {}): PaymentLine => ({ payer, kind: "RECEIPT", amount, ...extra });
const cash = { amount: 100000, paymentMode: "CASH", financeStatus: "NOT_REQUIRED" };
const loan = { amount: 100000, paymentMode: "FINANCE", financeStatus: "APPROVED", loanAmount: 80000 };

describe("paymentSummary — recorded sums", () => {
  it("cash paid in full", () => {
    expect(paymentSummary({ ...cash, payments: [pay("CUSTOMER", 100000)] })).toMatchObject({
      paidCustomer: 100000, received: 100000, balance: 0, dueCustomer: 0, dueBank: 0, customerShare: 100000,
    });
  });

  it("cash part-paid leaves a balance for the customer", () => {
    expect(paymentSummary({ ...cash, payments: [pay("CUSTOMER", 25000)] })).toMatchObject({ received: 25000, balance: 75000, dueCustomer: 75000 });
  });

  it("mixed cash + UPI add up (Decimal-like amounts too)", () => {
    const s = paymentSummary({ ...cash, paymentMode: "ONLINE", payments: [pay("CUSTOMER", 40000), pay("CUSTOMER", "60000.00")] });
    expect(s).toMatchObject({ received: 100000, balance: 0 });
  });

  it("finance: down payment from the customer, the sanctioned loan due from the bank", () => {
    const s = paymentSummary({ ...loan, payments: [pay("CUSTOMER", 20000)] });
    expect(s).toMatchObject({ customerShare: 20000, paidCustomer: 20000, balance: 80000, dueBank: 80000, dueCustomer: 0 });
    const paid = paymentSummary({ ...loan, payments: [pay("CUSTOMER", 20000), pay("FINANCIER", 80000)] });
    expect(paid).toMatchObject({ paidFinancier: 80000, balance: 0, dueBank: 0, dueCustomer: 0 });
  });

  it("a sanction below what was applied for shifts the gap to the customer", () => {
    const s = paymentSummary({ ...loan, loanAmount: 70000, payments: [pay("CUSTOMER", 20000)] });
    expect(s).toMatchObject({ customerShare: 30000, dueBank: 70000, dueCustomer: 10000, balance: 80000 });
  });

  it("before the loan is sanctioned, the whole balance sits with the customer", () => {
    expect(paymentSummary({ ...loan, financeStatus: "APPLIED", payments: [pay("CUSTOMER", 20000)] })).toMatchObject({ dueBank: 0, dueCustomer: 80000 });
  });

  it("refunds subtract; voided entries are ignored", () => {
    const s = paymentSummary({
      ...cash,
      payments: [pay("CUSTOMER", 50000), pay("CUSTOMER", 10000, { kind: "REFUND" }), pay("CUSTOMER", 99999, { voidedAt: new Date() })],
    });
    expect(s).toMatchObject({ paidCustomer: 50000, refunded: 10000, received: 40000, balance: 60000 });
  });
});

describe("Payment & finance step — set by hand", () => {
  it("cash / online: done only when staff mark it Fully paid (sums don't matter)", () => {
    expect(paymentStepGaps({ ...cash, paymentStatus: "Token received" })[0]).toMatch(/Fully paid/);
    expect(paymentStepGaps({ ...cash, paymentStatus: "Fully paid" })).toEqual([]);
    expect(paymentStepGaps({ ...cash, paymentMode: "ONLINE", paymentStatus: null })[0]).toMatch(/Not recorded/);
  });

  it("finance: Fully paid (customer's share) + approved / disbursed + DO number", () => {
    const f = { ...loan, paymentStatus: "Fully paid" };
    expect(paymentStepGaps({ ...f, doNumber: null })).toEqual([expect.stringMatching(/Delivery Order/)]);
    expect(paymentStepGaps({ ...f, financeStatus: "UNDER_REVIEW", doNumber: "DO-9" })).toEqual([expect.stringMatching(/isn't approved/)]);
    expect(paymentStepGaps({ ...f, financeStatus: "REJECTED", doNumber: null }).join(" ")).toMatch(/rejected/);
    expect(paymentStepGaps({ ...f, doNumber: "DO-9" })).toEqual([]);
  });

  it("hints when the status says Fully paid but the records still show money due — never changes it", () => {
    const sum = paymentSummary({ ...cash, payments: [pay("CUSTOMER", 30000)] });
    expect(paymentHint({ paymentMode: "CASH", paymentStatus: "Fully paid" }, sum)).toMatch(/₹70,000 still due/);
    expect(paymentHint({ paymentMode: "CASH", paymentStatus: "Partially paid" }, sum)).toBeNull();
  });

  it("delivery is held back until the step is done, or a manager overrides", () => {
    const b = { ...cash, paymentStatus: "Partially paid", payments: [pay("CUSTOMER", 30000)] };
    expect(paymentState(b).deliveryBlock).toMatch(/payment & finance isn't complete.*₹70,000 due/);
    expect(paymentState({ ...b, paymentOverrideAt: new Date() }).deliveryBlock).toBeNull();
    // Manual status rules even when nothing was recorded.
    expect(paymentState({ ...b, paymentStatus: "Fully paid", payments: [] })).toMatchObject({ stepDone: true, deliveryBlock: null });
  });
});

describe("paymentEntryError — ledger entries", () => {
  const now = new Date("2026-12-31T10:00:00Z");
  const ok = { payer: "CUSTOMER", kind: "RECEIPT", mode: "UPI", amount: 5000, receivedAt: new Date("2026-12-30"), reference: "UTR1" };
  const bk = { paymentMode: "CASH", status: "CONFIRMED", net: 10000 };
  it("validates payer, mode, amount, date and reference", () => {
    expect(paymentEntryError(ok, bk, now)).toBeNull();
    expect(paymentEntryError({ ...ok, amount: 0 }, bk, now)).toMatch(/above zero/);
    expect(paymentEntryError({ ...ok, receivedAt: new Date("2027-01-05") }, bk, now)).toMatch(/future/);
    expect(paymentEntryError({ ...ok, reference: "" }, bk, now)).toMatch(/reference/);
    expect(paymentEntryError({ ...ok, mode: "CASH", reference: null }, bk, now)).toBeNull();
    expect(paymentEntryError({ ...ok, mode: "LOAN_DISBURSAL" }, bk, now)).toMatch(/bank/);
    expect(paymentEntryError({ ...ok, payer: "FINANCIER", mode: "LOAN_DISBURSAL" }, bk, now)).toMatch(/Switch the booking to Finance/);
    expect(paymentEntryError({ ...ok, payer: "FINANCIER", mode: "LOAN_DISBURSAL" }, { ...bk, paymentMode: "FINANCE" }, now)).toBeNull();
  });
  it("refunds can't exceed what came in; a cancelled booking takes refunds only", () => {
    expect(paymentEntryError({ ...ok, kind: "REFUND", amount: 15000 }, bk, now)).toMatch(/can't exceed/);
    expect(paymentEntryError({ ...ok, kind: "REFUND", amount: 10000 }, bk, now)).toBeNull();
    expect(paymentEntryError(ok, { ...bk, status: "CANCELLED" }, now)).toMatch(/cancelled/);
    expect(paymentEntryError({ ...ok, kind: "REFUND" }, { ...bk, status: "CANCELLED" }, now)).toBeNull();
  });
});
