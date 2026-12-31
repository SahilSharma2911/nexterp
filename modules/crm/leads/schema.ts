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
  NEGOTIATION: "Negotiation", BOOKING_INITIATED: "Booking initiated", CONVERTED: "Delivered (won)",
  LOST: "Lost", ON_HOLD: "On hold",
};

export const TEMPERATURES = ["HOT", "WARM", "COLD"] as const;
export type LeadTemperature = (typeof TEMPERATURES)[number];

export const LEAD_SOURCES = [
  "Website", "Google Ads", "Facebook Ads", "Instagram Ads", "WhatsApp",
  "Walk-in", "Telephone", "Exhibition", "Referral", "Dealer", "Direct purchase", "Manual", "Other",
] as const;

export const LEAD_ORIGIN_LABELS: Record<string, string> = { CENTRAL: "Seeka (central)", DEALER: "Dealership" };
export const LEAD_CHANNEL_LABELS: Record<string, string> = { MANUAL: "Added manually", WEBSITE: "Website", META: "Meta ads" };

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
  altMobile: z.string().trim().optional().nullable(),
  consent: z.boolean().optional(), // agreed to updates on email and WhatsApp
  sourceCategory: z.string().trim().optional().nullable(),
  campaign: z.string().trim().optional().nullable(),
  referralName: z.string().trim().optional().nullable(),
  landingPage: z.string().trim().optional().nullable(),
  utmSource: z.string().trim().optional().nullable(),
  utmMedium: z.string().trim().optional().nullable(),
  utmCampaign: z.string().trim().optional().nullable(),
  vehicleCategory: z.string().trim().optional().nullable(),
  interestedModel: z.string().trim().optional().nullable(),
  /** Accessories / add-ons picked on the website configurator (e.g. "Helmet", "Extended warranty"). */
  accessories: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  purchaseTimeline: z.string().trim().optional().nullable(),
  priority: z.string().optional().nullable(),
  message: z.string().trim().optional().nullable(),
});
export type CaptureLeadValues = z.infer<typeof captureLeadSchema>;

// Typed in by staff: the full contact details are required up front, because the
// same customer record later carries the booking, delivery and warranty.
// (Website / ad leads still come in without them — see missingCustomerDetails.)
export const manualLeadSchema = captureLeadSchema.extend({
  mobile: z.string().trim().refine((v) => v.replace(/\D/g, "").length >= 10, "Enter a valid 10-digit mobile number"),
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email"),
  pinCode: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit PIN code"),
  /** A Seeka sales manager adds a lead for one of their own dealers (others leave it to routing). */
  dealerId: z.string().uuid().optional().nullable(),
});
export type ManualLeadValues = z.infer<typeof manualLeadSchema>;

export const assignSchema = z.object({
  dealerId: z.string().min(1, "Pick a dealer"),
  reason: z.string().trim().optional().nullable(),
  /** Central only: also add the lead's PIN to this dealer's coverage. */
  addPinToCoverage: z.boolean().optional(),
});

export const respondSchema = z.object({
  accept: z.boolean(),
  note: z.string().trim().optional().nullable(),
});

export const salespersonSchema = z.object({ userId: z.string().nullable() });
export const statusSchema = z
  .object({
    status: z.enum(LEAD_STATUSES).optional(),
    temperature: z.enum(TEMPERATURES).nullable().optional(),
    lostReason: z.enum(LOST_REASONS).optional().nullable(),
    // qualification (PRD §10.3)
    budgetRange: z.string().trim().optional().nullable(),
    intendedUsage: z.string().trim().optional().nullable(),
    financeRequired: z.boolean().optional().nullable(),
    decisionMaker: z.string().trim().optional().nullable(),
    objections: z.string().trim().optional().nullable(),
    purchaseTimeline: z.string().trim().optional().nullable(),
    /** Picked from Seeka's product list — can be set or changed whenever the customer decides. */
    interestedModel: z.string().trim().max(120).optional().nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.status === "LOST" && !v.lostReason)
      ctx.addIssue({ code: "custom", message: "Pick why the lead was lost", path: ["lostReason"] });
  });

export const ACCEPTANCE_LABELS: Record<string, string> = {
  PENDING: "Awaiting dealer acceptance",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  TIMED_OUT: "Timed out",
};

export type LeadRow = {
  id: string; name: string; customerId: string; customer: string; mobile: string;
  source: string; interestedModel: string | null;
  status: LeadStatus; temperature: string | null;
  dealer: string | null; salesperson: string | null; acceptanceStatus: string | null;
  pinCode: string | null; createdAt: string;
  /** The lead's person has been converted into a customer. */
  isCustomer: boolean;
  /** CENTRAL = Seeka brought it in; DEALER = the dealership itself. */
  origin: string;
  /** MANUAL | WEBSITE | META */
  channel: string;
};
export type LeadAssignmentRow = {
  id: string; type: string; from: string | null; to: string | null; reason: string | null;
  by: string | null; response: string | null; responseNote: string | null; at: string;
};
export type LeadDetail = {
  id: string; name: string; status: LeadStatus; temperature: string | null;
  source: string; campaign: string | null; referralName: string | null;
  utm: { source: string | null; medium: string | null; campaign: string | null } | null;
  interestedModel: string | null; purchaseTimeline: string | null;
  accessories: string[];
  /** CENTRAL = brought in by Seeka (website, ads, central team); DEALER = the dealership's own walk-in / call. */
  origin: string;
  priority: string; message: string | null; lostReason: string | null;
  dealerId: string | null; dealer: string | null;
  salespersonId: string | null; salesperson: string | null;
  acceptanceStatus: string | null; assignedAt: string | null;
  qualification: {
    budgetRange: string | null; intendedUsage: string | null; financeRequired: boolean | null;
    decisionMaker: string | null; objections: string | null;
  };
  createdAt: string;
  score: number; scoreBand: string;
  customer: {
    id: string; code: string; name: string; mobile: string; email: string | null; city: string | null; pinCode: string | null; source: string | null;
    altMobile: string | null; state: string | null; address: string | null;
    /** Null = still only a lead; set once converted into a customer. */
    convertedAt: string | null; convertedBy: string | null;
  };
  assignments: LeadAssignmentRow[];
  /** Central only: dealers already serving the customer's PIN (null = not shown / no valid PIN). */
  pinDealerIds: string[] | null;
};
export type LeadStats = {
  total: number; unassigned: number; pendingAcceptance: number; hot: number; warm: number; cold: number;
  converted: number; byStatus: { name: string; value: number }[];
  bySource: { name: string; value: number }[];
};
