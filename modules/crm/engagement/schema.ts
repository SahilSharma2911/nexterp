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
  summary: z.string().trim().min(1, "Summary is required"),
  outcome: z.string().trim().optional().nullable(),
});

export const followUpSchema = z.object({
  leadId: z.string().min(1),
  customerId: z.string().min(1),
  type: z.string().trim().optional().nullable(),
  scheduledAt: z.string().min(1, "Date is required"),
  priority: z.string().optional().nullable(),
  description: z.string().trim().optional().nullable(),
});

export const testDriveSchema = z.object({
  customerId: z.string().min(1),
  leadId: z.string().optional().nullable(),
  dealerId: z.string().optional().nullable(),
  model: z.string().trim().min(1, "Model is required"),
  scheduledAt: z.string().min(1, "Date is required"),
});

export const tdUpdateSchema = z.object({
  status: z.enum(TEST_DRIVE_STATUSES).optional(),
  feedback: z.string().trim().optional().nullable(),
  satisfaction: z.number().int().min(1).max(5).optional().nullable(),
  outcome: z.string().trim().optional().nullable(),
});

export type ActivityRow = { id: string; type: string; summary: string | null; outcome: string | null; at: string };
export type FollowUpRow = {
  id: string; leadId: string; leadName: string; customer: string; type: string | null;
  scheduledAt: string; status: string; priority: string; description: string | null; overdue: boolean;
};
export type TestDriveRow = {
  id: string; name: string; customer: string; model: string; dealer: string | null;
  scheduledAt: string; status: string; satisfaction: number | null;
};
export type LeadEngagement = {
  activities: ActivityRow[];
  followUps: FollowUpRow[];
  testDrives: TestDriveRow[];
};
export type Customer360 = {
  customer: { id: string; code: string; name: string; mobile: string; email: string | null; city: string | null; state: string | null; pinCode: string | null; source: string | null; createdAt: string };
  counts: { leads: number; testDrives: number; activities: number; openFollowUps: number };
  leads: { id: string; name: string; status: string; source: string; dealer: string | null; createdAt: string }[];
  testDrives: TestDriveRow[];
  timeline: { at: string; kind: string; text: string }[];
};
