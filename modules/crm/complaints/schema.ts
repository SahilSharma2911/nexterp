import { z } from "zod";
import {
  COMPLAINT_CATEGORIES, COMPLAINT_CHANNELS, COMPLAINT_PRIORITIES, COMPLAINT_STATUSES, TICKET_STAGES, TICKET_TYPES,
} from "@/lib/complaint-rules";

// Support tickets (stored as CrmComplaint — hence the "complaint" names).

const uuid = z.string().uuid();

export const attachmentSchema = z.object({
  url: z.string().trim().min(1).max(1000),
  name: z.string().trim().min(1).max(200),
});
export type Attachment = z.infer<typeof attachmentSchema>;

export const complaintInputSchema = z.object({
  customerId: uuid,
  ticketType: z.enum(TICKET_TYPES).default("COMPLAINT"),
  /** Omit to work it out from the booking / vehicle / job card / customer. */
  stage: z.enum(TICKET_STAGES).optional().nullable(),
  category: z.enum(COMPLAINT_CATEGORIES),
  channel: z.enum(COMPLAINT_CHANNELS).optional().nullable(),
  subject: z.string().trim().min(3, "Describe the issue in a few words").max(200),
  description: z.string().trim().max(4000).optional().nullable(),
  priority: z.enum(COMPLAINT_PRIORITIES),
  vehicleId: uuid.optional().nullable(),
  bookingId: uuid.optional().nullable(),
  jobCardId: uuid.optional().nullable(),
  assignedToId: uuid.optional().nullable(),
  attachments: z.array(attachmentSchema).max(10).optional(),
});
export type ComplaintInput = z.input<typeof complaintInputSchema>;

export const complaintUpdateSchema = z.object({
  status: z.enum(COMPLAINT_STATUSES).optional(),
  priority: z.enum(COMPLAINT_PRIORITIES).optional(),
  assignedToId: uuid.nullable().optional(),
  resolution: z.string().trim().max(2000).optional().nullable(),
  reason: z.string().trim().max(1000).optional().nullable(),
  /** Required when moving to a waiting status. */
  waitingOn: z.string().trim().max(500).optional().nullable(),
  /** Customer satisfaction, captured when closing. */
  rating: z.number().int().min(1).max(5).optional().nullable(),
  feedback: z.string().trim().max(1000).optional().nullable(),
  attachments: z.array(attachmentSchema).max(10).optional(),
});
export type ComplaintUpdate = z.infer<typeof complaintUpdateSchema>;

export const complaintNoteSchema = z.object({ body: z.string().trim().min(1, "Write a note first").max(2000) });

export type ComplaintRow = {
  id: string; name: string; customer: string; customerId: string; dealer: string | null;
  ticketType: string; stage: string | null; category: string;
  subject: string; priority: string; status: string; assignedTo: string | null; dueAt: string | null;
  overdue: boolean; firstResponseOverdue: boolean; createdAt: string;
};

export type ComplaintList = {
  kpis: {
    open: number; overdue: number; critical: number; waiting: number; firstResponseOverdue: number;
    resolvedThisMonth: number; avgResolutionHours: number | null; avgRating: number | null;
  };
  /** Open tickets per stage — where in the journey customers are struggling. */
  byStage: { stage: string; open: number }[];
  rows: ComplaintRow[];
};

export type ComplaintDetail = {
  id: string; name: string; ticketType: string; stage: string | null;
  category: string; channel: string | null; subject: string; description: string | null;
  priority: string; status: string; dueAt: string | null; overdue: boolean; resolution: string | null;
  resolvedAt: string | null; resolvedBy: string | null; closedAt: string | null; reopenCount: number;
  createdBy: string | null; createdAt: string;
  firstResponseDueAt: string | null; firstResponseAt: string | null; firstResponseOverdue: boolean;
  waitingOn: string | null; pausedAt: string | null;
  rating: number | null; feedback: string | null;
  attachments: Attachment[];
  customer: { id: string; name: string; code: string; mobile: string };
  dealer: { id: string; name: string } | null;
  assignedTo: { id: string; name: string } | null;
  vehicle: { vin: string; model: string } | null;
  booking: { id: string; name: string } | null;
  jobCard: { id: string; name: string } | null;
  notes: { id: string; kind: string; body: string; by: string | null; at: string }[];
  assignees: { id: string; name: string }[];
  nextStatuses: string[];
  canAssign: boolean;
  canClose: boolean;
};

/** What the raise-ticket form needs to know about a customer (to suggest the stage). */
export type TicketContext = {
  suggestedStage: string;
  bookings: { id: string; name: string; model: string; status: string; stage: string }[];
  vehicles: { id: string; vin: string; model: string }[];
  jobCards: { id: string; name: string; vin: string | null; date: string }[];
};
