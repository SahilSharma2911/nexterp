import { z } from "zod";

export const ACTIVITY_TYPES = [
  "CALL", "WHATSAPP", "SMS", "EMAIL", "MEETING", "VISIT", "DEMO",
  "TEST_DRIVE", "FOLLOW_UP", "NOTE", "OTHER",
] as const;
export const ACTIVITY_LABELS: Record<string, string> = {
  CALL: "Call", WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "Email", MEETING: "Meeting",
  VISIT: "Visit", DEMO: "Demo", TEST_DRIVE: "Test drive", FOLLOW_UP: "Follow-up",
  NOTE: "Note", OTHER: "Other",
};

export const TEST_DRIVE_STATUSES = [
  "REQUESTED", "SCHEDULED", "CONFIRMED", "COMPLETED", "CANCELLED", "RESCHEDULED", "NO_SHOW",
] as const;
export const TD_STATUS_LABELS: Record<string, string> = {
  REQUESTED: "Requested", SCHEDULED: "Scheduled", CONFIRMED: "Confirmed",
  COMPLETED: "Completed", CANCELLED: "Cancelled", RESCHEDULED: "Rescheduled", NO_SHOW: "No show",
};

export const addActivitySchema = z.object({
  customerId: z.string().min(1),
  leadId: z.string().optional().nullable(),
  type: z.enum(ACTIVITY_TYPES),
  title: z.string().trim().optional().nullable(),
  summary: z.string().trim().min(1, "Summary is required"),
  outcome: z.string().trim().optional().nullable(),
  nextFollowUpAt: z.string().optional().nullable(),
});

export const followUpSchema = z.object({
  /** Omitted from a customer's profile: the booking's lead (or their latest) is used. */
  leadId: z.string().min(1).optional().nullable(),
  bookingId: z.string().uuid().optional().nullable(),
  customerId: z.string().min(1),
  type: z.string().trim().optional().nullable(),
  scheduledAt: z.string().min(1, "Date is required"),
  priority: z.string().optional().nullable(),
  description: z.string().trim().optional().nullable(),
});

export const TD_APPOINTMENT_TYPES = ["DEALERSHIP", "HOME", "CUSTOMER_LOCATION", "EVENT"] as const;
export const TD_APPOINTMENT_LABELS: Record<string, string> = {
  DEALERSHIP: "At dealership", HOME: "Home test drive", CUSTOMER_LOCATION: "Customer's location", EVENT: "Event",
};

export const testDriveSchema = z.object({
  customerId: z.string().min(1),
  leadId: z.string().optional().nullable(),
  model: z.string().trim().min(1, "Model is required"),
  scheduledAt: z.string().min(1, "Date is required"),
  endAt: z.string().optional().nullable(),
  vehicleRef: z.string().trim().optional().nullable(),
  appointmentType: z.enum(TD_APPOINTMENT_TYPES).optional().nullable(),
});

export const followUpUpdateSchema = z.object({
  action: z.enum(["complete", "reschedule", "cancel"]),
  scheduledAt: z.string().optional().nullable(),
  outcome: z.string().trim().max(2000).optional().nullable(),
  /** Call recording uploaded through /api/uploads/file. */
  recordingUrl: z.string().trim().max(500).optional().nullable(),
});
/** Basic follow-up kinds. */
export const FOLLOW_UP_TYPES = ["Call", "WhatsApp"] as const;

export const tdUpdateSchema = z.object({
  status: z.enum(TEST_DRIVE_STATUSES).optional(),
  feedback: z.string().trim().optional().nullable(),
  satisfaction: z.number().int().min(1).max(5).optional().nullable(),
  outcome: z.string().trim().optional().nullable(),
  scheduledAt: z.string().optional().nullable(), // for RESCHEDULED
  temperature: z.enum(["HOT", "WARM", "COLD"]).optional().nullable(),
});

export type ActivityRow = { id: string; type: string; title: string | null; summary: string | null; outcome: string | null; by: string | null; at: string };
export type FollowUpRow = {
  id: string; leadId: string; leadName: string; customer: string; customerId: string; mobile: string;
  dealer: string | null; owner: string | null; type: string | null;
  scheduledAt: string; status: string; priority: string; description: string | null; overdue: boolean; escalated: boolean;
  /** Filled when it was marked done. */
  outcome: string | null; recordingUrl: string | null; completedBy: string | null; completedAt: string | null;
  /** A customer follow-up about this booking (null = general). */
  bookingId: string | null; booking: string | null;
};
export type TestDriveRow = {
  id: string; name: string; leadId: string | null; customer: string; model: string; dealer: string | null;
  scheduledAt: string; endAt: string | null; vehicleRef: string | null; appointmentType: string | null;
  status: string; satisfaction: number | null; feedback: string | null;
};
export type LeadEngagement = {
  activities: ActivityRow[];
  followUps: FollowUpRow[];
  testDrives: TestDriveRow[];
};
export type Customer360 = {
  customer: {
    id: string; code: string; name: string; mobile: string; altMobile: string | null; email: string | null; city: string | null;
    state: string | null; pinCode: string | null; source: string | null; consent: boolean; createdAt: string;
    preferredChannel: string | null; preferredContactTime: string | null;
    /** Null = still only a lead's contact (not listed under Customers yet). */
    convertedAt: string | null; convertedBy: string | null;
  };
  counts: {
    leads: number; testDrives: number; activities: number; openFollowUps: number; quotations: number; bookings: number;
    vehicles: number; serviceVisits: number; warrantyClaims: number; openComplaints: number;
  };
  summary: {
    totalSpent: number; purchaseValue: number; serviceSpend: number; lastPurchaseAt: string | null; lastServiceAt: string | null;
    nextServiceDue: string | null; totalInteractions: number; preferredDealer: string | null;
  };
  service: { id: string; name: string; vin: string; date: string; odometer: number | null; total: number; status: string; complaint: string | null }[];
  warrantyClaims: { id: string; name: string; vin: string; status: string; amount: number; issue: string | null; createdAt: string }[];
  complaints: { id: string; name: string; subject: string; category: string; priority: string; status: string; dealer: string | null; dueAt: string | null; createdAt: string }[];
  communications: { id: string; channel: string; body: string; status: string; template: string | null; sentBy: string | null; at: string }[];
  documents: { id: string; type: string; name: string; url: string; booking: string; createdAt: string }[];
  leads: { id: string; name: string; status: string; source: string; dealer: string | null; salesperson: string | null; createdAt: string }[];
  testDrives: TestDriveRow[];
  quotations: { id: string; name: string; model: string; variant: string | null; total: number; status: string; createdAt: string }[];
  bookings: {
    id: string; name: string; model: string; status: string; dealer: string | null; paymentStatus: string | null; createdAt: string;
    /** Booking price, and what recorded payments add up to (info only). */
    amount: number; paid: number; balance: number;
  }[];
  vehicles: { id: string; vin: string; model: string; status: string; deliveredAt: string | null; dealer: string | null }[];
  timeline: { at: string; kind: string; text: string; by: string | null }[];
};
