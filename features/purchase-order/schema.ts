import { z } from "zod";

export const PO_REQUIREMENT_SOURCES = [
  "Manual",
  "Low Stock",
  "BOM",
  "Work Order",
] as const;

export const PO_APPROVAL_STATUSES = [
  "DRAFT",
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const;

export type OrderApprovalStatus = (typeof PO_APPROVAL_STATUSES)[number];

export const PO_APPROVAL_LABELS: Record<OrderApprovalStatus, string> = {
  DRAFT: "Draft",
  PENDING: "Pending Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export const poItemSchema = z.object({
  itemId: z.string().min(1, "Select an item"),
  qty: z.number().positive("Qty must be > 0"),
  rate: z.number().min(0, "Rate must be ≥ 0"),
});

export const purchaseOrderFormSchema = z.object({
  supplierId: z.string().min(1, "Select a supplier"),
  warehouseId: z.string().min(1, "Select a warehouse"),
  requiredBy: z.string().optional().nullable(),
  requirementSource: z.string().optional().nullable(),
  taxPercent: z.number().min(0).max(100).optional().nullable(),
  remarks: z.string().trim().optional(),
  items: z.array(poItemSchema).min(1, "Add at least one item"),
});

export type PurchaseOrderFormValues = z.infer<typeof purchaseOrderFormSchema>;

export const emptyPoItem = { itemId: "", qty: 1, rate: 0 };

export const emptyPurchaseOrder: PurchaseOrderFormValues = {
  supplierId: "",
  warehouseId: "",
  requiredBy: null,
  requirementSource: "Manual",
  taxPercent: null,
  remarks: "",
  items: [{ ...emptyPoItem }],
};

export type PurchaseOrderListItem = {
  id: string;
  name: string;
  supplier: string;
  status: string;
  approvalStatus: OrderApprovalStatus;
  receiptStatus: string;
  grandTotal: number;
  requiresFinanceApproval: boolean;
  totalQty: number;
  totalAmount: number;
  itemCount: number;
  requiredBy: string | null;
  delayed: boolean;
};

export type PurchaseOrderItemRow = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  qty: number;
  rate: number;
  amount: number;
  receivedQty: number;
};

export type PurchaseOrderRevisionRow = {
  version: number;
  totalQty: number;
  grandTotal: number;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
};

export type PurchaseOrderDetail = {
  id: string;
  name: string;
  supplierId: string;
  warehouseId: string;
  supplier: string;
  warehouse: string;
  status: string;
  approvalStatus: OrderApprovalStatus;
  receiptStatus: string;
  requirementSource: string | null;
  requisitionId: string | null;
  requisitionName: string | null;
  requisitionBom: string | null;
  requiredBy: string | null;
  remarks: string | null;
  totalQty: number;
  totalAmount: number;
  taxPercent: number | null;
  taxAmount: number;
  grandTotal: number;
  version: number;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedReason: string | null;
  requiresFinanceApproval: boolean;
  financeThreshold: number;
  delayed: boolean;
  items: PurchaseOrderItemRow[];
  revisions: PurchaseOrderRevisionRow[];
};

export type PurchaseOrderPrefill = {
  id: string;
  name: string;
  supplierId: string;
  warehouseId: string;
  items: {
    itemId: string;
    itemCode: string;
    itemName: string;
    remaining: number;
    rate: number;
  }[];
};

export type PurchaseOrdersTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
