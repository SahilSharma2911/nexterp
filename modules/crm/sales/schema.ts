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
  model: z.string().trim().min(1, "Model is required"),
  variant: z.string().trim().optional().nullable(),
  // The base price comes from the price master on the server.
  discount: z.number().min(0),
  additionalCharges: z.number().min(0),
  validUntil: z.string().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export const quotationStatusSchema = z.object({ status: z.enum(QUOTATION_STATUSES) });

export const reviseSchema = z.object({
  discount: z.number().min(0),
  additionalCharges: z.number().min(0),
  validUntil: z.string().optional().nullable(),
});

export const bookingSchema = z.object({
  customerId: z.string().min(1),
  leadId: z.string().optional().nullable(),
  quotationId: z.string().optional().nullable(),
  model: z.string().trim().min(1, "Model is required"),
  variant: z.string().trim().optional().nullable(),
  amount: z.number().min(0),
  expectedDeliveryAt: z.string().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export const PAYMENT_STATUS_OPTIONS = ["Not received", "Token received", "Partially paid", "Fully paid", "Refunded"] as const;

export const bookingUpdateSchema = z.object({
  status: z.enum(BOOKING_STATUSES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUS_OPTIONS).optional().nullable(),
  reason: z.string().trim().optional().nullable(),
  expectedDeliveryAt: z.string().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export const priceSchema = z.object({
  model: z.string().trim().min(1, "Model is required"),
  variant: z.string().trim().optional().nullable(),
  exShowroom: z.number().positive("Enter the ex-showroom price"),
  maxDiscount: z.number().min(0),
  active: z.boolean().optional(),
});

export type QuotationRow = {
  id: string; name: string; leadId: string | null; customer: string; dealer: string | null;
  model: string; variant: string | null; basePrice: number; discount: number; additionalCharges: number;
  total: number; status: string; validUntil: string | null; approvedBy: string | null; createdAt: string;
};
export type BookingRow = {
  id: string; name: string; leadId: string | null; customer: string; dealer: string | null;
  model: string; variant: string | null; amount: number; status: string; paymentStatus: string | null;
  quotationId: string | null; vehicleId: string | null; notes: string | null;
  expectedDeliveryAt: string | null; createdAt: string;
};
export type LeadSales = { quotations: QuotationRow[]; bookings: BookingRow[]; canApprove: boolean; canEditPrices: boolean };
export type PriceRow = { id: string; model: string; variant: string | null; exShowroom: number; maxDiscount: number; active: boolean };
