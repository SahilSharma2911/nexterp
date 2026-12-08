import { z } from "zod";

export const STOCK_ENTRY_PURPOSES = [
  "MATERIAL_RECEIPT",
  "MATERIAL_ISSUE",
  "MATERIAL_TRANSFER",
  "MANUFACTURE",
  "REPACK",
] as const;

export type StockEntryPurpose = (typeof STOCK_ENTRY_PURPOSES)[number];

export const PURPOSE_LABELS: Record<StockEntryPurpose, string> = {
  MATERIAL_RECEIPT: "Material Receipt",
  MATERIAL_ISSUE: "Material Issue",
  MATERIAL_TRANSFER: "Material Transfer",
  MANUFACTURE: "Manufacture",
  REPACK: "Repack",
};

// Plain-English explanation of what each purpose does, shown on the form.
export const PURPOSE_DESCRIPTIONS: Record<StockEntryPurpose, string> = {
  MATERIAL_RECEIPT: "Bring stock in — opening stock or goods with no purchase order.",
  MATERIAL_ISSUE: "Take stock out — consumption, scrap or write-off.",
  MATERIAL_TRANSFER: "Move stock from one warehouse to another.",
  MANUFACTURE: "Consume materials and receive finished goods.",
  REPACK: "Consume one item and produce another (re-packing).",
};

// Where a material receipt's stock comes from. Opening stock records what
// already existed on the go-live date; a direct purchase is a new local buy
// made without a purchase order. Both post through the same stock engine.
export const RECEIPT_TYPES = ["OPENING_STOCK", "DIRECT_PURCHASE", "OTHER"] as const;
export type ReceiptType = (typeof RECEIPT_TYPES)[number];
// What a user may pick here. Opening stock and other misc inward are merged into
// one "Opening / other" tile; direct purchase links a registered supplier. The
// third source — a registered supplier WITH a PO — is offered as a tile that
// redirects to Buying › Purchase Receipt (not a stored receipt type).
export const RECEIPT_TYPE_OPTIONS = ["OPENING_STOCK", "DIRECT_PURCHASE"] as const;
export const RECEIPT_TYPE_LABELS: Record<ReceiptType, string> = {
  OPENING_STOCK: "Opening / other inward",
  DIRECT_PURCHASE: "Direct purchase (no PO)",
  OTHER: "Other receipt",
};
export const RECEIPT_TYPE_DESCRIPTIONS: Record<ReceiptType, string> = {
  OPENING_STOCK:
    "Go-live opening balances, or any non-supplier inward (found stock, samples, returns).",
  DIRECT_PURCHASE: "Bought from a supplier without a PO — pick the supplier so it stays linked.",
  OTHER: "Any other inward — found stock, samples, returns not on a document.",
};

// Tax treatment on a direct purchase — so a no-GST buy is recorded as a
// deliberate choice, not an assumption.
export const TAX_TREATMENTS = ["TAXABLE", "UNREGISTERED", "EXEMPT"] as const;
export const TAX_TREATMENT_LABELS: Record<string, string> = {
  TAXABLE: "GST (taxable)",
  UNREGISTERED: "Unregistered — no GST",
  EXEMPT: "Exempt / nil-rated",
};

export const APPROVAL_LABELS: Record<string, string> = {
  PENDING: "Awaiting approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

/** Display label for an entry: receipts show their receipt type. */
export function entryLabel(purpose: StockEntryPurpose, receiptType?: string | null) {
  if (purpose === "MATERIAL_RECEIPT" && receiptType && receiptType in RECEIPT_TYPE_LABELS)
    return RECEIPT_TYPE_LABELS[receiptType as ReceiptType];
  return PURPOSE_LABELS[purpose];
}

// Which warehouse fields a purpose uses — drives the form + validation.
export function purposeNeeds(purpose: StockEntryPurpose) {
  switch (purpose) {
    case "MATERIAL_RECEIPT":
      return { from: false, to: true, finished: false };
    case "MATERIAL_ISSUE":
      return { from: true, to: false, finished: false };
    case "MATERIAL_TRANSFER":
      return { from: true, to: true, finished: false };
    case "MANUFACTURE":
    case "REPACK":
      return { from: true, to: true, finished: true };
  }
}

export const stockEntryItemSchema = z.object({
  itemId: z.string().min(1, "Select an item"),
  qty: z.number().positive("Qty must be > 0"),
  basicRate: z.number().min(0, "Rate must be ≥ 0"),
  isFinishedItem: z.boolean(),
  note: z.string().trim().optional(),
  // Batch/lot captured when receiving a batch-tracked item.
  batchNo: z.string().trim().optional(),
  batchExpiry: z.string().optional().nullable(),
  // Serial numbers (one per line) captured when receiving a serialised item.
  serials: z.string().optional().nullable(),
});

export const stockEntryFormSchema = z
  .object({
    purpose: z.enum(STOCK_ENTRY_PURPOSES),
    fromWarehouseId: z.string().optional().nullable(),
    toWarehouseId: z.string().optional().nullable(),
    remarks: z.string().trim().optional(),
    receiptType: z.enum(RECEIPT_TYPES).optional().nullable(),
    supplierName: z.string().trim().optional().nullable(),
    supplierId: z.string().trim().optional().nullable(),
    taxTreatment: z.string().optional().nullable(),
    taxRate: z.number().min(0).max(100).optional().nullable(),
    referenceNo: z.string().trim().optional().nullable(),
    attachmentUrl: z.string().optional().nullable(),
    items: z.array(stockEntryItemSchema).min(1, "Add at least one item"),
  })
  .superRefine((v, ctx) => {
    const needs = purposeNeeds(v.purpose);
    if (needs.from && !v.fromWarehouseId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Source warehouse is required",
        path: ["fromWarehouseId"],
      });
    }
    if (needs.to && !v.toWarehouseId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Target warehouse is required",
        path: ["toWarehouseId"],
      });
    }
    if (
      v.purpose === "MATERIAL_TRANSFER" &&
      v.fromWarehouseId &&
      v.toWarehouseId &&
      v.fromWarehouseId === v.toWarehouseId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Source and target must differ",
        path: ["toWarehouseId"],
      });
    }
    if (needs.finished && !v.items.some((i) => i.isFinishedItem)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Mark at least one row as the finished item",
        path: ["items"],
      });
    }
  });

export type StockEntryFormValues = z.infer<typeof stockEntryFormSchema>;

export const emptyStockEntryItem = {
  itemId: "",
  qty: 1,
  basicRate: 0,
  isFinishedItem: false,
  note: "",
  batchNo: "",
  batchExpiry: "",
  serials: "",
};

export const emptyStockEntry: StockEntryFormValues = {
  purpose: "MATERIAL_RECEIPT",
  fromWarehouseId: null,
  toWarehouseId: null,
  remarks: "",
  receiptType: "OPENING_STOCK",
  supplierName: "",
  supplierId: "",
  taxTreatment: "UNREGISTERED",
  taxRate: null,
  referenceNo: "",
  attachmentUrl: null,
  items: [{ ...emptyStockEntryItem }],
};

// ---- read models ----

export type StockEntryListItem = {
  id: string;
  name: string;
  purpose: StockEntryPurpose;
  status: string;
  postingAt: string;
  fromWarehouse: string | null;
  toWarehouse: string | null;
  itemCount: number;
  valueDifference: number;
  receiptType: string | null;
  approvalStatus: string | null;
};

export type StockEntryItem = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  qty: number;
  uom: string;
  basicRate: number;
  valuationRate: number;
  amount: number;
  isFinishedItem: boolean;
  note: string | null;
  batchNo: string | null;
  batchExpiry: string | null;
  serials: string | null;
};

export type StockEntryDetail = {
  id: string;
  name: string;
  purpose: StockEntryPurpose;
  status: string;
  postingAt: string;
  fromWarehouseId: string | null;
  toWarehouseId: string | null;
  fromWarehouse: string | null;
  toWarehouse: string | null;
  remarks: string | null;
  receiptType: string | null;
  supplierName: string | null;
  supplierId: string | null;
  taxTreatment: string | null;
  taxRate: number | null;
  referenceNo: string | null;
  attachmentUrl: string | null;
  approvalStatus: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  createdBy: string | null;
  totalIncomingValue: number;
  totalOutgoingValue: number;
  valueDifference: number;
  items: StockEntryItem[];
};

export type StockEntriesTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
