import { z } from "zod";
import { GSTIN_RE, PAN_RE } from "@/lib/tax-id";
import { phoneField, emailField, pincodeField } from "@/lib/validators";

// Dealer / Distributor = the dealer channel (82 dealers & distributors);
// everything else is an independent (direct) customer.
export const CUSTOMER_CLASSIFICATIONS = [
  "Dealer",
  "Distributor",
  "Independent",
  "Fleet",
  "Institutional",
] as const;

export const CUSTOMER_DOC_TYPES = [
  "Dealership Agreement",
  "GST",
  "Verification",
  "Other",
] as const;

export const PARTY_APPROVAL_STATUSES = [
  "DRAFT",
  "APPROVED",
  "REJECTED",
  "SUSPENDED",
] as const;

export type PartyApprovalStatus = (typeof PARTY_APPROVAL_STATUSES)[number];

export const PARTY_APPROVAL_LABELS: Record<PartyApprovalStatus, string> = {
  DRAFT: "Draft",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
};

const optStr = z.string().trim().optional();
const gstinField = optStr.refine((v) => !v || GSTIN_RE.test(v.toUpperCase()), {
  message: "Invalid GSTIN format",
});
const panField = optStr.refine((v) => !v || PAN_RE.test(v.toUpperCase()), {
  message: "Invalid PAN format",
});

export const customerFormSchema = z.object({
  customerName: z.string().trim().min(1, "Customer Name is required"),
  customerGroup: optStr,
  classification: optStr,
  territory: optStr,
  gstin: gstinField,
  pan: panField,
  aadhaar: optStr,
  currency: optStr,
  contactPerson: optStr,
  phone: phoneField,
  email: emailField,
  addressLine1: optStr,
  addressLine2: optStr,
  city: optStr,
  state: optStr,
  country: optStr,
  postalCode: pincodeField,
  priceList: optStr,
  discountPct: z.number().min(0).max(100).optional().nullable(),
  paymentTerms: optStr,
  creditDays: z.number().int().nonnegative().optional().nullable(),
  creditLimit: z.number().nonnegative().optional().nullable(),
  dealerId: z.string().optional().nullable(),
  disabled: z.boolean(),
});

export type CustomerFormValues = z.infer<typeof customerFormSchema>;

export const emptyCustomer: CustomerFormValues = {
  customerName: "",
  customerGroup: "",
  classification: "",
  territory: "",
  gstin: "",
  pan: "",
  aadhaar: "",
  currency: "INR",
  contactPerson: "",
  phone: "",
  email: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  country: "",
  postalCode: "",
  priceList: "",
  discountPct: null,
  paymentTerms: "",
  creditDays: null,
  creditLimit: null,
  dealerId: null,
  disabled: false,
};

export type CustomerDocument = {
  id: string;
  docType: string;
  fileName: string;
  fileUrl: string;
  uploadedBy: string | null;
  uploadedAt: string;
};

export type Customer = {
  id: string;
  code: string | null;
  customerName: string;
  customerGroup: string | null;
  classification: string | null;
  territory: string | null;
  approvalStatus: PartyApprovalStatus;
  disabled: boolean;
};

export type CustomerDetail = Customer & {
  gstin: string | null;
  pan: string | null;
  currency: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  priceList: string | null;
  discountPct: number | null;
  paymentTerms: string | null;
  creditDays: number | null;
  creditLimit: number | null;
  dealerId: string | null;
  dealerName: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedReason: string | null;
  documents: CustomerDocument[];
};

export type CustomerOption = {
  id: string;
  customerName: string;
};

export type CustomersTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
