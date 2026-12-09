import { z } from "zod";

export const QUOTATION_STATUSES = [
  "DRAFT", "PENDING_APPROVAL", "APPROVED", "SHARED", "ACCEPTED", "REJECTED", "EXPIRED", "REVISED",
] as const;
export const QT_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft", PENDING_APPROVAL: "Pending approval", APPROVED: "Approved", SHARED: "Shared",
  ACCEPTED: "Accepted", REJECTED: "Rejected", EXPIRED: "Expired", REVISED: "Revised",
};

export const BOOKING_STATUSES = [
  "DRAFT", "INITIATED", "PENDING_PAYMENT", "CONFIRMED", "UNDER_PROCESSING", "ON_HOLD", "CANCELLED", "COMPLETED",
] as const;
export const BK_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft", INITIATED: "Initiated", PENDING_PAYMENT: "Pending payment", CONFIRMED: "Confirmed",
  UNDER_PROCESSING: "Under processing", ON_HOLD: "On hold", CANCELLED: "Cancelled", COMPLETED: "Completed",
};

export const quotationSchema = z.object({
  customerId: z.string().min(1),
  leadId: z.string().optional().nullable(),
  dealerId: z.string().optional().nullable(),
  model: z.string().trim().min(1, "Model is required"),
  variant: z.string().trim().optional().nullable(),
  basePrice: z.number().min(0),
  discount: z.number().min(0),
  additionalCharges: z.number().min(0),
  validUntil: z.string().optional().nullable(),
});

export const bookingSchema = z.object({
  customerId: z.string().min(1),
  leadId: z.string().optional().nullable(),
  dealerId: z.string().optional().nullable(),
  quotationId: z.string().optional().nullable(),
  model: z.string().trim().min(1, "Model is required"),
  variant: z.string().trim().optional().nullable(),
  amount: z.number().min(0),
  expectedDeliveryAt: z.string().optional().nullable(),
});

export type QuotationRow = {
  id: string; name: string; customer: string; model: string; variant: string | null;
  total: number; status: string; createdAt: string;
};
export type BookingRow = {
  id: string; name: string; customer: string; model: string; variant: string | null;
  amount: number; status: string; paymentStatus: string | null; expectedDeliveryAt: string | null; createdAt: string;
};
export type LeadSales = { quotations: QuotationRow[]; bookings: BookingRow[] };
