import { z } from "zod";
import { WARRANTY_COMPONENTS } from "@/modules/dms/warranties/schema";

export { COMPONENT_LABELS, WARRANTY_COMPONENTS } from "@/modules/dms/warranties/schema";

export const OEM_CLAIM_STATUSES = [
  "DRAFT",
  "READY",
  "SUBMITTED",
  "ACKNOWLEDGED",
  "UNDER_REVIEW",
  "INFO_REQUIRED",
  "INSPECTION",
  "APPROVED",
  "PARTIAL",
  "REJECTED",
  "REIMB_PENDING",
  "REIMBURSED",
  "CLOSED",
  "WITHDRAWN",
] as const;
export type OemClaimStatus = (typeof OEM_CLAIM_STATUSES)[number];
export const OEM_STATUS_LABELS: Record<OemClaimStatus, string> = {
  DRAFT: "Draft",
  READY: "Ready for submission",
  SUBMITTED: "Submitted to OEM",
  ACKNOWLEDGED: "Acknowledged",
  UNDER_REVIEW: "Under review",
  INFO_REQUIRED: "Info required",
  INSPECTION: "Inspection required",
  APPROVED: "Approved",
  PARTIAL: "Partially approved",
  REJECTED: "Rejected",
  REIMB_PENDING: "Reimbursement pending",
  REIMBURSED: "Reimbursed",
  CLOSED: "Closed",
  WITHDRAWN: "Withdrawn",
};

export const createOemClaimSchema = z.object({
  claimId: z.string().min(1),
  supplierId: z.string().min(1, "Pick an OEM / supplier"),
});
export type CreateOemClaimValues = z.infer<typeof createOemClaimSchema>;

export const updateOemClaimSchema = z.object({
  status: z.enum(OEM_CLAIM_STATUSES).optional(),
  oemClaimNo: z.string().trim().optional().nullable(),
  approvedValue: z.number().min(0).optional(),
  rejectedValue: z.number().min(0).optional(),
  reimbursedValue: z.number().min(0).optional(),
});
export type UpdateOemClaimValues = z.infer<typeof updateOemClaimSchema>;

export const oemCommentSchema = z.object({
  author: z.string().trim().optional().nullable(),
  body: z.string().trim().min(1, "Comment is required"),
});
export type OemCommentValues = z.infer<typeof oemCommentSchema>;

export const oemMappingSchema = z.object({
  component: z.enum(WARRANTY_COMPONENTS),
  supplierId: z.string().min(1, "Pick a supplier"),
  notes: z.string().trim().optional().nullable(),
});
export type OemMappingValues = z.infer<typeof oemMappingSchema>;

export type OemComm = { id: string; author: string | null; body: string; at: string };
export type OemClaimRow = {
  id: string;
  name: string;
  supplierId: string;
  supplier: string;
  oemClaimNo: string | null;
  status: OemClaimStatus;
  submittedValue: number;
  approvedValue: number;
  rejectedValue: number;
  reimbursedValue: number;
  outstanding: number;
  submittedAt: string | null;
  comms: OemComm[];
};
export type OemMappingRow = {
  id: string;
  component: string;
  supplierId: string;
  supplier: string;
  notes: string | null;
};
