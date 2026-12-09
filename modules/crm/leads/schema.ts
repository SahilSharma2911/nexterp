import { z } from "zod";

export const LEAD_STATUSES = [
  "NEW", "ASSIGNED", "ACCEPTED", "CONTACT_PENDING", "CONTACTED", "INTERESTED",
  "TEST_DRIVE_SCHEDULED", "TEST_DRIVE_COMPLETED", "QUOTATION_SHARED",
  "NEGOTIATION", "BOOKING_INITIATED", "CONVERTED", "LOST", "ON_HOLD",
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: "New", ASSIGNED: "Assigned", ACCEPTED: "Accepted", CONTACT_PENDING: "Contact pending",
  CONTACTED: "Contacted", INTERESTED: "Interested", TEST_DRIVE_SCHEDULED: "Test drive scheduled",
  TEST_DRIVE_COMPLETED: "Test drive done", QUOTATION_SHARED: "Quotation shared",
  NEGOTIATION: "Negotiation", BOOKING_INITIATED: "Booking initiated", CONVERTED: "Converted",
  LOST: "Lost", ON_HOLD: "On hold",
};

export const TEMPERATURES = ["HOT", "WARM", "COLD"] as const;
export type LeadTemperature = (typeof TEMPERATURES)[number];

export const LEAD_SOURCES = [
  "Website", "Google Ads", "Facebook Ads", "Instagram Ads", "WhatsApp",
  "Walk-in", "Telephone", "Exhibition", "Referral", "Dealer", "Manual", "Other",
] as const;

export const LOST_REASONS = [
  "Price too high", "Competitor selected", "Product not suitable",
  "Financing unavailable", "Purchase postponed", "Customer unreachable",
  "Wrong inquiry", "Duplicate", "Other",
] as const;

export const captureLeadSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required"),
  mobile: z.string().trim().min(6, "Mobile is required"),
  email: z.string().trim().optional().nullable(),
  city: z.string().trim().optional().nullable(),
  state: z.string().trim().optional().nullable(),
  pinCode: z.string().trim().optional().nullable(),
  source: z.string().trim().min(1, "Source is required"),
  interestedModel: z.string().trim().optional().nullable(),
  purchaseTimeline: z.string().trim().optional().nullable(),
  priority: z.string().optional().nullable(),
  message: z.string().trim().optional().nullable(),
});
export type CaptureLeadValues = z.infer<typeof captureLeadSchema>;

export const assignSchema = z.object({
  dealerId: z.string().min(1),
  reason: z.string().trim().optional().nullable(),
});
export const statusSchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  temperature: z.enum(TEMPERATURES).nullable().optional(),
  lostReason: z.string().trim().optional().nullable(),
});

export type LeadRow = {
  id: string; name: string; customer: string; mobile: string;
  source: string; interestedModel: string | null;
  status: LeadStatus; temperature: string | null;
  dealer: string | null; pinCode: string | null; createdAt: string;
};
export type LeadAssignmentRow = {
  id: string; type: string; from: string | null; to: string | null; reason: string | null; at: string;
};
export type LeadDetail = {
  id: string; name: string; status: LeadStatus; temperature: string | null;
  source: string; interestedModel: string | null; purchaseTimeline: string | null;
  priority: string; message: string | null; lostReason: string | null;
  dealerId: string | null; dealer: string | null; createdAt: string;
  score: number; scoreBand: string;
  customer: { id: string; code: string; name: string; mobile: string; email: string | null; city: string | null; pinCode: string | null; source: string | null };
  assignments: LeadAssignmentRow[];
};
export type LeadStats = {
  total: number; unassigned: number; hot: number; warm: number; cold: number;
  converted: number; byStatus: { name: string; value: number }[];
  bySource: { name: string; value: number }[];
};
