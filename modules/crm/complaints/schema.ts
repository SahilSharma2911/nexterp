import { z } from "zod";
import { COMPLAINT_CATEGORIES, COMPLAINT_CHANNELS, COMPLAINT_PRIORITIES, COMPLAINT_STATUSES } from "@/lib/complaint-rules";

const uuid = z.string().uuid();

export const complaintInputSchema = z.object({
  customerId: uuid,
  category: z.enum(COMPLAINT_CATEGORIES),
  channel: z.enum(COMPLAINT_CHANNELS).optional().nullable(),
  subject: z.string().trim().min(3, "Describe the complaint in a few words").max(200),
  description: z.string().trim().max(4000).optional().nullable(),
  priority: z.enum(COMPLAINT_PRIORITIES),
  vehicleId: uuid.optional().nullable(),
  bookingId: uuid.optional().nullable(),
  assignedToId: uuid.optional().nullable(),
});
export type ComplaintInput = z.infer<typeof complaintInputSchema>;

export const complaintUpdateSchema = z.object({
  status: z.enum(COMPLAINT_STATUSES).optional(),
  priority: z.enum(COMPLAINT_PRIORITIES).optional(),
  assignedToId: uuid.nullable().optional(),
  resolution: z.string().trim().max(2000).optional().nullable(),
  reason: z.string().trim().max(1000).optional().nullable(),
});
export type ComplaintUpdate = z.infer<typeof complaintUpdateSchema>;

export const complaintNoteSchema = z.object({ body: z.string().trim().min(1, "Write a note first").max(2000) });

export type ComplaintRow = {
  id: string; name: string; customer: string; customerId: string; dealer: string | null; category: string;
  subject: string; priority: string; status: string; assignedTo: string | null; dueAt: string | null;
  overdue: boolean; createdAt: string;
};

export type ComplaintList = {
  kpis: { open: number; overdue: number; critical: number; resolvedThisMonth: number; avgResolutionHours: number | null };
  rows: ComplaintRow[];
};

export type ComplaintDetail = {
  id: string; name: string; category: string; channel: string | null; subject: string; description: string | null;
  priority: string; status: string; dueAt: string | null; overdue: boolean; resolution: string | null;
  resolvedAt: string | null; resolvedBy: string | null; closedAt: string | null; reopenCount: number;
  createdBy: string | null; createdAt: string;
  customer: { id: string; name: string; code: string; mobile: string };
  dealer: { id: string; name: string } | null;
  assignedTo: { id: string; name: string } | null;
  vehicle: { vin: string; model: string } | null;
  booking: { id: string; name: string } | null;
  notes: { id: string; kind: string; body: string; by: string | null; at: string }[];
  assignees: { id: string; name: string }[];
  canAssign: boolean;
  canClose: boolean;
};
