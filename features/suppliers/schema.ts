import { z } from "zod";
import { GSTIN_RE, PAN_RE } from "@/lib/tax-id";
import { phoneField, emailField, pincodeField } from "@/lib/validators";

export const SUPPLIER_CATEGORIES = [
  "Battery",
  "Motor",
  "Controller",
  "Chassis",
  "Tyres",
  "Electronics",
  "Packaging",
  "Services",
] as const;

export const SUPPLIER_DOC_TYPES = [
  "PAN Card",
  "GST Registration Certificate",
  "Certificate of Incorporation",
  "Partnership Deed",
  "Udyam Registration Certificate",
  "Shop & Establishment / Trade Licence",
  "Address Proof",
  "Cancelled Cheque",
  "Bank Account Details",
  "Authorised Signatory ID Proof",
  "Authorisation Letter / Board Resolution",
  "Company Profile",
  "Contact Details",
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

export const supplierFormSchema = z.object({
  supplierName: z.string().trim().min(1, "Supplier Name is required"),
  supplierGroup: optStr,
  category: optStr,
  barcode: optStr,
  gstin: gstinField,
  pan: panField,
  contactPerson: optStr,
  phone: phoneField,
  email: emailField,
  addressLine1: optStr,
  addressLine2: optStr,
  city: optStr,
  state: optStr,
  country: optStr,
  postalCode: pincodeField,
  paymentTerms: optStr,
  creditDays: z.number().int().nonnegative().optional().nullable(),
  creditLimit: z.number().nonnegative().optional().nullable(),
  minOrderQty: z.number().nonnegative().optional().nullable(),
  deliveryTerms: optStr,
  currency: optStr,
  bankName: optStr,
  bankAccountNo: optStr,
  ifsc: optStr,
  disabled: z.boolean(),
  // Documents attached at creation time (uploaded to storage first). On edit,
  // documents are managed from the detail page instead.
  documents: z
    .array(
      z.object({
        docType: z.string().trim().min(1),
        fileName: z.string().trim().min(1),
        fileUrl: z.string().trim().min(1),
      }),
    )
    .optional(),
});

export type SupplierFormValues = z.infer<typeof supplierFormSchema>;

export const emptySupplier: SupplierFormValues = {
  supplierName: "",
  supplierGroup: "",
  category: "",
  barcode: "",
  gstin: "",
  pan: "",
  contactPerson: "",
  phone: "",
  email: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  country: "",
  postalCode: "",
  paymentTerms: "",
  creditDays: null,
  creditLimit: null,
  minOrderQty: null,
  deliveryTerms: "",
  currency: "INR",
  bankName: "",
  bankAccountNo: "",
  ifsc: "",
  disabled: false,
  documents: [],
};

export type SupplierDocument = {
  id: string;
  docType: string;
  fileName: string;
  fileUrl: string;
  uploadedBy: string | null;
  uploadedAt: string;
};

// List-row shape.
export type Supplier = {
  id: string;
  code: string | null;
  supplierName: string;
  supplierGroup: string | null;
  category: string | null;
  approvalStatus: PartyApprovalStatus;
  bankVerified: boolean;
  disabled: boolean;
};

// Full detail shape.
export type SupplierDetail = Supplier & {
  barcode: string | null;
  gstin: string | null;
  pan: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  paymentTerms: string | null;
  creditDays: number | null;
  creditLimit: number | null;
  minOrderQty: number | null;
  deliveryTerms: string | null;
  currency: string | null;
  bankName: string | null;
  bankAccountNo: string | null;
  ifsc: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedReason: string | null;
  documents: SupplierDocument[];
};

// ---- P2: supplier item mapping ----

export const supplierItemSchema = z.object({
  itemId: z.string().min(1, "Select an item"),
  supplierSku: z.string().trim().optional(),
  leadTimeDays: z.number().int().nonnegative().optional().nullable(),
  minOrderQty: z.number().nonnegative().optional().nullable(),
  purchasePrice: z.number().nonnegative().optional().nullable(),
  preferred: z.boolean().optional(),
});

export type SupplierItemFormValues = z.infer<typeof supplierItemSchema>;

export type SupplierItemRow = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  supplierSku: string | null;
  leadTimeDays: number | null;
  minOrderQty: number | null;
  purchasePrice: number | null;
  preferred: boolean;
};

// ---- P2: supplier performance ----

export type SupplierPerformance = {
  totalOrders: number;
  openOrders: number;
  purchaseValue: number;
  receiptCount: number;
  onTime: number;
  delayed: number;
  onTimePct: number | null; // null when no dated receipts yet
  avgDelayDays: number;
  lastOrderAt: string | null;
  // Rejection rate needs QC data (phase P4); surfaced as pending until then.
  rejectionRate: number | null;
};

export type SupplierOption = {
  id: string;
  supplierName: string;
};

export type SuppliersTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
