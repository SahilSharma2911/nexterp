// Booking payments (pure — no DB). Every booking goes through "Payment &
// finance": the customer pays cash / online, or part of it comes from a loan.
// Nothing is automatic: staff pick the payment status themselves, and the
// recorded payments (BookingPayment rows) are shown as plain information next
// to it — the sums never change the status.

export const PAYERS = ["CUSTOMER", "FINANCIER"] as const;
export const PAYER_LABELS: Record<string, string> = { CUSTOMER: "Customer", FINANCIER: "Bank / financier" };
export const PAYMENT_KINDS = ["RECEIPT", "REFUND"] as const;
export const PAYMENT_KIND_LABELS: Record<string, string> = { RECEIPT: "Receipt", REFUND: "Refund" };
export const PAYMENT_METHODS = ["CASH", "UPI", "CARD", "NEFT_RTGS", "CHEQUE", "LOAN_DISBURSAL"] as const;
export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: "Cash", UPI: "UPI", CARD: "Card", NEFT_RTGS: "NEFT / RTGS", CHEQUE: "Cheque", LOAN_DISBURSAL: "Loan disbursal",
};
/** Methods that leave a trail — the UTR / txn id / cheque no. is required. */
export const NEEDS_REFERENCE = new Set(["UPI", "CARD", "NEFT_RTGS", "CHEQUE", "LOAN_DISBURSAL"]);

export type PaymentLine = { payer: string; kind: string; amount: number | string | { toString(): string }; voidedAt?: Date | string | null };

export type PaymentSummaryInput = {
  amount: number;
  paymentMode: string;
  financeStatus: string;
  /** Sanctioned loan amount. */
  loanAmount?: number | null;
  payments: PaymentLine[];
};

export type PaymentSummary = {
  paidCustomer: number;
  paidFinancier: number;
  refunded: number;
  /** Net received (receipts − refunds). */
  received: number;
  /** What the customer pays themselves (price − sanctioned loan). */
  customerShare: number;
  dueCustomer: number;
  dueBank: number;
  balance: number;
};

export const fmtInr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const inr = fmtInr;
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const pos = (n: number) => Math.max(0, r2(n));
export const loanSanctioned = (financeStatus: string) => financeStatus === "APPROVED" || financeStatus === "DISBURSED";

export function paymentSummary(v: PaymentSummaryInput): PaymentSummary {
  const live = v.payments.filter((p) => !p.voidedAt);
  const sum = (f: (p: PaymentLine) => boolean) => r2(live.filter(f).reduce((t, p) => t + Number(p.amount), 0));
  const paidCustomer = sum((p) => p.kind !== "REFUND" && p.payer === "CUSTOMER");
  const paidFinancier = sum((p) => p.kind !== "REFUND" && p.payer === "FINANCIER");
  const refunded = sum((p) => p.kind === "REFUND");
  const received = r2(paidCustomer + paidFinancier - refunded);

  const finance = v.paymentMode === "FINANCE";
  // Only a sanctioned loan reduces what the customer owes (never more than the price).
  const sanctioned = finance && loanSanctioned(v.financeStatus) ? Math.min(Number(v.loanAmount ?? 0), v.amount) : 0;
  const customerShare = pos(v.amount - sanctioned);
  const balance = pos(v.amount - received);
  const dueBank = finance ? pos(sanctioned - paidFinancier) : 0;
  // Whatever the bank still owes is theirs; the rest of the balance is the customer's.
  const dueCustomer = pos(balance - dueBank);
  return { paidCustomer, paidFinancier, refunded, received, customerShare, dueCustomer, dueBank, balance };
}

export type PaymentStepInput = { paymentMode: string; paymentStatus: string | null; financeStatus: string; doNumber?: string | null };

/**
 * What still keeps the "Payment & finance" step open — all from what staff set
 * by hand (empty = done). Cash / online: the status is "Fully paid". Finance:
 * the customer's share is "Fully paid", the loan is approved / disbursed and the
 * bank's Delivery Order number is entered.
 */
export function paymentStepGaps(b: PaymentStepInput): string[] {
  const gaps: string[] = [];
  if (b.paymentStatus !== "Fully paid")
    gaps.push(`payment status is "${b.paymentStatus || "Not recorded"}" — set it to "Fully paid" once the ${b.paymentMode === "FINANCE" ? "customer's share is" : "money is"} in`);
  if (b.paymentMode === "FINANCE") {
    if (b.financeStatus === "REJECTED") gaps.push("the loan was rejected — switch to cash / online or apply with another financier");
    else if (!loanSanctioned(b.financeStatus)) gaps.push("the loan isn't approved yet");
    if (!b.doNumber?.trim()) gaps.push("the bank's Delivery Order (DO) number isn't entered");
  }
  return gaps;
}
export const paymentStepDone = (b: PaymentStepInput) => paymentStepGaps(b).length === 0;

/**
 * A neutral note when the hand-picked status and the recorded payments disagree
 * ("Fully paid" but the records still show money due). Never changes anything.
 */
export function paymentHint(b: { paymentMode: string; paymentStatus: string | null }, sum: PaymentSummary): string | null {
  if (b.paymentStatus !== "Fully paid") return null;
  const due = b.paymentMode === "FINANCE" ? sum.dueCustomer : sum.balance;
  return due > 0 ? `Recorded payments show ${fmtInr(due)} still due.` : null;
}


/** Validation for a new ledger entry (null = OK). `net` is what's been received so far. */
export function paymentEntryError(
  v: { payer: string; kind: string; mode: string; amount: number; receivedAt: Date; reference?: string | null },
  b: { paymentMode: string; status: string; net: number },
  now = new Date(),
): string | null {
  if (!(PAYERS as readonly string[]).includes(v.payer)) return "Pick who paid.";
  if (!(PAYMENT_KINDS as readonly string[]).includes(v.kind)) return "Pick receipt or refund.";
  if (!(PAYMENT_METHODS as readonly string[]).includes(v.mode)) return "Pick how it was paid.";
  if (!(v.amount > 0)) return "Enter an amount above zero.";
  if (Number.isNaN(v.receivedAt.getTime())) return "Pick a valid date.";
  // A minute's grace for clock drift between the browser and the server.
  if (v.receivedAt.getTime() > now.getTime() + 60_000) return "The payment date can't be in the future.";
  if (v.mode === "LOAN_DISBURSAL" && v.payer !== "FINANCIER") return "A loan disbursal comes from the bank / financier.";
  if (v.payer === "FINANCIER" && b.paymentMode !== "FINANCE") return "Switch the booking to Finance before recording a bank payment.";
  if (NEEDS_REFERENCE.has(v.mode) && !v.reference?.trim()) return "Enter the reference (UTR / transaction id / cheque no.).";
  if (v.kind === "RECEIPT" && b.status === "CANCELLED") return "This booking is cancelled — only refunds can be recorded.";
  if (v.kind === "REFUND" && v.amount > r2(b.net) + 0.001) return `A refund can't exceed what's been received (${inr(Math.max(0, b.net))}).`;
  return null;
}

export type PaymentStateInput = PaymentStepInput & {
  amount: number | { toString(): string };
  loanAmount?: number | { toString(): string } | null;
  paymentOverrideAt?: Date | string | null;
  payments: PaymentLine[];
};

/**
 * Everything the booking page and the ERP delivery guard need: the recorded
 * sums (info), the hand-set step state, the mismatch hint, and why delivery is
 * held back (null when the step is done or a manager overrode it).
 */
export function paymentState(b: PaymentStateInput) {
  const summary = paymentSummary({
    amount: Number(b.amount), paymentMode: b.paymentMode, financeStatus: b.financeStatus,
    loanAmount: b.loanAmount == null ? null : Number(b.loanAmount), payments: b.payments,
  });
  const gaps = paymentStepGaps(b);
  const stepDone = gaps.length === 0;
  const due = b.paymentMode === "FINANCE" ? summary.dueCustomer : summary.balance;
  const deliveryBlock = stepDone || b.paymentOverrideAt
    ? null
    : `payment & finance isn't complete — ${gaps.join("; ")}${due > 0 ? ` (recorded payments show ${fmtInr(due)} due from the customer)` : ""}`;
  return { summary, stepDone, gaps, hint: paymentHint(b, summary), deliveryBlock };
}
