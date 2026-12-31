import { z } from "zod";
import { BOOKING_DOC_TYPES, HANDOVER_ITEMS, type PipelineStage } from "@/lib/booking-pipeline";
import { PAYERS, PAYMENT_KINDS, PAYMENT_METHODS, type PaymentSummary } from "@/lib/booking-payments";

export type FulfilStage = PipelineStage;

export type BookingDoc = { id: string; type: string; name: string; url: string; uploadedBy: string | null; createdAt: string };

export type BookingPipeline = {
  kycStatus: string; kycIdType: string | null; kycIdMasked: string | null; kycRemarks: string | null;
  kycVerifiedBy: string | null; kycVerifiedAt: string | null;
  paymentMode: string; financeStatus: string; financier: string | null;
  /** Sanctioned loan amount. */
  loanAmount: number | null;
  downPayment: number | null; financeRef: string | null; financeRemarks: string | null;
  financeAppNo: string | null; financeAppliedAt: string | null; loanApplied: number | null; tenureMonths: number | null;
  emi: number | null; processingFee: number | null; doNumber: string | null; doDate: string | null;
  balanceDueAt: string | null;
  paymentOverrideBy: string | null; paymentOverrideAt: string | null; paymentOverrideReason: string | null;
  insuranceStatus: string; insurer: string | null; policyNo: string | null; insurancePremium: number | null;
  insuranceValidTill: string | null;
  registrationStatus: string; rtoApplicationNo: string | null; registrationNo: string | null; registeredAt: string | null;
  subsidyApplicable: boolean; subsidyStatus: string; subsidyScheme: string | null; subsidyAmount: number | null;
  subsidyRef: string | null;
  handoverChecklist: Record<string, boolean>;
  gaps: string[];
};

export type BookingPaymentRow = {
  id: string; payer: string; kind: string; mode: string; amount: number; receivedAt: string;
  reference: string | null; receiptNo: string | null; notes: string | null; recordedBy: string | null;
  voidedAt: string | null; voidedBy: string | null; voidReason: string | null; createdAt: string;
};

export type BookingFulfilment = {
  booking: {
    id: string; name: string; model: string; variant: string | null;
    status: string; customer: string; customerId: string; dealer: string | null; paymentStatus: string | null;
    amount: number; expectedDeliveryAt: string | null; notes: string | null;
    /** Price synced from the platform; amount differs only when a manager changed it. */
    platformPrice: number | null;
    priceOverriddenBy: string | null; priceOverriddenAt: string | null; priceOverrideReason: string | null;
  };
  vehicle: {
    id: string; vin: string; status: string; statusLabel: string;
    deliveredAt: string | null; batterySoH: number | null;
  } | null;
  pdi: { name: string; status: string; completedAt: string | null } | null;
  warrantyCert: string | null;
  stages: FulfilStage[];
  pipeline: BookingPipeline;
  documents: BookingDoc[];
  /** Ledger, newest first (voided entries included, marked). */
  payments: BookingPaymentRow[];
  payment: {
    /** Plain sums of what staff recorded — information only. */
    summary: PaymentSummary;
    /** Hand-set step state (status / loan / DO) and what's still open. */
    stepDone: boolean;
    gaps: string[];
    /** "Fully paid" but the records still show money due. */
    hint: string | null;
    /** Why ERP delivery is held back (null = clear: done or overridden). */
    deliveryBlock: string | null;
  };
  /** Dealer owner / manager / Seeka: void payments, override delivery, change the price. */
  canManagePayments: boolean;
  /** May this user verify / reject KYC. */
  canVerifyKyc: boolean;
  /** Pipeline editable (booking still open). */
  editable: boolean;
};

const optStr = z.string().trim().max(200).optional().nullable();
const optNum = z.number().min(0).optional().nullable();
const optDate = z.string().optional().nullable();

export const pipelineUpdateSchema = z.discriminatedUnion("section", [
  z.object({
    section: z.literal("kyc"),
    kycStatus: z.string(),
    idType: optStr,
    idNumber: z.string().trim().max(40).optional().nullable(),
    remarks: z.string().trim().max(500).optional().nullable(),
  }),
  z.object({
    section: z.literal("payment"),
    paymentMode: z.string(),
    financeStatus: z.string(),
    financier: optStr, financeAppNo: optStr, financeAppliedAt: optDate,
    loanApplied: optNum, loanAmount: optNum, downPayment: optNum,
    tenureMonths: z.number().int().min(1).max(120).optional().nullable(),
    emi: optNum, processingFee: optNum,
    doNumber: optStr, doDate: optDate, financeRef: optStr,
    remarks: z.string().trim().max(500).optional().nullable(),
    balanceDueAt: optDate,
  }),
  z.object({
    section: z.literal("insurance"),
    insuranceStatus: z.string(),
    insurer: optStr, policyNo: optStr, premium: optNum, validTill: optDate,
  }),
  z.object({
    section: z.literal("registration"),
    registrationStatus: z.string(),
    rtoApplicationNo: optStr, registrationNo: optStr, registeredAt: optDate,
  }),
  z.object({
    section: z.literal("subsidy"),
    subsidyApplicable: z.boolean(),
    subsidyStatus: z.string(),
    subsidyScheme: optStr, subsidyAmount: optNum, subsidyRef: optStr,
  }),
  z.object({
    section: z.literal("handover"),
    checklist: z.partialRecord(z.enum(HANDOVER_ITEMS.map((i) => i.key) as [string, ...string[]]), z.boolean()),
  }),
]);
export type PipelineUpdate = z.infer<typeof pipelineUpdateSchema>;

export const bookingPaymentSchema = z.object({
  payer: z.enum(PAYERS),
  kind: z.enum(PAYMENT_KINDS).default("RECEIPT"),
  mode: z.enum(PAYMENT_METHODS),
  amount: z.number().positive("Enter an amount above zero").max(1e10),
  receivedAt: z.string().min(1, "Pick the date"),
  reference: optStr, receiptNo: optStr,
  notes: z.string().trim().max(500).optional().nullable(),
});
export type BookingPaymentInput = z.infer<typeof bookingPaymentSchema>;

export const reasonSchema = z.object({ reason: z.string().trim().min(1, "Give a reason").max(500) });
export const bookingPriceSchema = z.object({
  amount: z.number().min(0).max(1e10),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const bookingDocSchema = z.object({
  type: z.enum(BOOKING_DOC_TYPES),
  name: z.string().trim().min(1).max(200),
  url: z.string().min(1, "Upload the file first").max(1000),
});

export type PipelineSummary = {
  kpis: {
    total: number; confirmed: number; inProgress: number; readyForDelivery: number; delivered: number;
    /** Live bookings whose recorded payments leave a balance (info), and that balance summed. */
    balancePending: number; amountDue: number;
  };
  stages: { key: string; label: string; count: number }[];
  kyc: { verified: number; submitted: number; rejected: number; pending: number };
  subsidy: { eligible: number; approvedAmount: number; pending: number; disbursedAmount: number; avgPerBooking: number };
  rows: {
    id: string; name: string; customer: string; customerId: string; model: string; variant: string | null; dealer: string | null;
    amount: number; expectedDeliveryAt: string | null; status: string; stage: string; stageState: string;
    /** Pipeline steps this booking has completed — what a click on a pipeline stage filters by. */
    doneStages: string[];
    paymentStatus: string | null;
    /** From recorded payments — information only. */
    paid: number; balance: number; dueCustomer: number; dueBank: number;
  }[];
};
