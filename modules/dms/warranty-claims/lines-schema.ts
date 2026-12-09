import { z } from "zod";

export const CLAIM_DOC_STATUSES = [
  "REQUIRED",
  "PENDING",
  "UPLOADED",
  "VERIFIED",
  "REJECTED",
  "RESUBMIT",
] as const;
export type ClaimDocStatus = (typeof CLAIM_DOC_STATUSES)[number];
export const DOC_STATUS_LABELS: Record<ClaimDocStatus, string> = {
  REQUIRED: "Required",
  PENDING: "Pending",
  UPLOADED: "Uploaded",
  VERIFIED: "Verified",
  REJECTED: "Rejected",
  RESUBMIT: "Resubmit",
};

// Default checklist the PRD suggests — seeded when a claim has no docs yet.
export const DEFAULT_DOC_TYPES = [
  "Job card",
  "Vehicle invoice",
  "Warranty certificate",
  "Diagnostic report",
  "Fault-code screenshot",
  "Component photographs",
  "Battery health report",
];

export const partLineSchema = z.object({
  partNumber: z.string().trim().optional().nullable(),
  partName: z.string().trim().min(1, "Part name required"),
  qty: z.number().min(0),
  unitPrice: z.number().min(0),
  serialNo: z.string().trim().optional().nullable(),
  replacementRef: z.string().trim().optional().nullable(),
});

export const labourLineSchema = z.object({
  labourCode: z.string().trim().optional().nullable(),
  description: z.string().trim().min(1, "Description required"),
  hours: z.number().min(0),
  rate: z.number().min(0),
});

export const setLinesSchema = z.object({
  parts: z.array(partLineSchema),
  labour: z.array(labourLineSchema),
  additionalCharges: z.number().min(0).optional().nullable(),
});
export type SetLinesValues = z.infer<typeof setLinesSchema>;

export const docLineSchema = z.object({
  docType: z.string().trim().min(1),
  fileUrl: z.string().trim().optional().nullable(),
  status: z.enum(CLAIM_DOC_STATUSES),
  comments: z.string().trim().optional().nullable(),
});
export const setDocumentsSchema = z.object({
  docs: z.array(docLineSchema),
});
export type SetDocumentsValues = z.infer<typeof setDocumentsSchema>;

export type ClaimPartRow = {
  id: string;
  partNumber: string | null;
  partName: string;
  qty: number;
  unitPrice: number;
  amount: number;
  serialNo: string | null;
  replacementRef: string | null;
};
export type ClaimLabourRow = {
  id: string;
  labourCode: string | null;
  description: string;
  hours: number;
  rate: number;
  amount: number;
};
export type ClaimDocRow = {
  id: string;
  docType: string;
  fileUrl: string | null;
  status: ClaimDocStatus;
  comments: string | null;
};
export const CLAIM_BORNE_BY = ["OEM", "COMPANY", "DEALER", "CUSTOMER", "GOODWILL"] as const;
export const BORNE_BY_LABELS: Record<string, string> = {
  OEM: "OEM",
  COMPANY: "Company (Sika)",
  DEALER: "Dealer",
  CUSTOMER: "Customer",
  GOODWILL: "Goodwill",
};

export type ClaimLinesData = {
  editable: boolean;
  borneBy: string | null;
  additionalCharges: number;
  claimAmount: number;
  parts: ClaimPartRow[];
  labour: ClaimLabourRow[];
  docs: ClaimDocRow[];
};
