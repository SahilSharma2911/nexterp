import { z } from "zod";
import { BOOKING_DOC_TYPES, HANDOVER_ITEMS, type PipelineStage } from "@/lib/booking-pipeline";

export type FulfilStage = PipelineStage;

export type BookingDoc = { id: string; type: string; name: string; url: string; uploadedBy: string | null; createdAt: string };

export type BookingPipeline = {
  kycStatus: string; kycIdType: string | null; kycIdMasked: string | null; kycRemarks: string | null;
  kycVerifiedBy: string | null; kycVerifiedAt: string | null;
  paymentMode: string; financeStatus: string; financier: string | null; loanAmount: number | null;
  downPayment: number | null; financeRef: string | null; financeRemarks: string | null;
  insuranceStatus: string; insurer: string | null; policyNo: string | null; insurancePremium: number | null;
  insuranceValidTill: string | null;
  registrationStatus: string; rtoApplicationNo: string | null; registrationNo: string | null; registeredAt: string | null;
  subsidyApplicable: boolean; subsidyStatus: string; subsidyScheme: string | null; subsidyAmount: number | null;
  subsidyRef: string | null;
  handoverChecklist: Record<string, boolean>;
  gaps: string[];
};

export type BookingFulfilment = {
  booking: {
    id: string; name: string; model: string; variant: string | null;
    status: string; customer: string; customerId: string; dealer: string | null; paymentStatus: string | null;
    amount: number; expectedDeliveryAt: string | null; notes: string | null;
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
    section: z.literal("finance"),
    paymentMode: z.string(),
    financeStatus: z.string(),
    financier: optStr, loanAmount: optNum, downPayment: optNum, financeRef: optStr,
    remarks: z.string().trim().max(500).optional().nullable(),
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

export const bookingDocSchema = z.object({
  type: z.enum(BOOKING_DOC_TYPES),
  name: z.string().trim().min(1).max(200),
  url: z.string().min(1, "Upload the file first").max(1000),
});

export type PipelineSummary = {
  kpis: { total: number; confirmed: number; inProgress: number; readyForDelivery: number; delivered: number };
  stages: { key: string; label: string; count: number }[];
  kyc: { verified: number; submitted: number; rejected: number; pending: number };
  subsidy: { eligible: number; approvedAmount: number; pending: number; disbursedAmount: number; avgPerBooking: number };
  rows: {
    id: string; name: string; customer: string; customerId: string; model: string; variant: string | null; dealer: string | null;
    amount: number; expectedDeliveryAt: string | null; status: string; stage: string; stageState: string;
    /** Pipeline steps this booking has completed — what a click on a pipeline stage filters by. */
    doneStages: string[];
  }[];
};
