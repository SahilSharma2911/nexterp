import { z } from "zod";

export const SO_APPROVAL_STATUSES = [
  "DRAFT",
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const;

export type OrderApprovalStatus = (typeof SO_APPROVAL_STATUSES)[number];

export const SO_APPROVAL_LABELS: Record<OrderApprovalStatus, string> = {
  DRAFT: "Draft",
  PENDING: "Pending Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export const soItemSchema = z.object({
  itemId: z.string().min(1, "Select an item"),
  qty: z.number().positive("Qty must be > 0"),
  rate: z.number().min(0, "Rate must be ≥ 0"),
});

export const salesOrderFormSchema = z.object({
  customerId: z.string().min(1, "Select a customer"),
  warehouseId: z.string().min(1, "Select a warehouse"),
  deliveryDate: z.string().optional().nullable(),
  discountPct: z.number().min(0).max(100).optional().nullable(),
  taxPercent: z.number().min(0).max(100).optional().nullable(),
  remarks: z.string().trim().optional(),
  items: z.array(soItemSchema).min(1, "Add at least one item"),
});

export type SalesOrderFormValues = z.infer<typeof salesOrderFormSchema>;

export const emptySoItem = { itemId: "", qty: 1, rate: 0 };

export const emptySalesOrder: SalesOrderFormValues = {
  customerId: "",
  warehouseId: "",
  deliveryDate: null,
  discountPct: null,
  taxPercent: null,
  remarks: "",
  items: [{ ...emptySoItem }],
};

export type SalesOrderListItem = {
  id: string;
  name: string;
  customer: string;
  status: string;
  approvalStatus: OrderApprovalStatus;
  grandTotal: number;
  totalQty: number;
  totalAmount: number;
  itemCount: number;
  backordered: boolean;
};

export type SalesOrderItemRow = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  qty: number;
  rate: number;
  amount: number;
  deliveredQty: number;
  backorderQty: number;
};

export type SalesOrderDetail = {
  id: string;
  name: string;
  customerId: string;
  warehouseId: string;
  customer: string;
  warehouse: string;
  status: string;
  approvalStatus: OrderApprovalStatus;
  deliveryDate: string | null;
  remarks: string | null;
  totalQty: number;
  totalAmount: number;
  discountPct: number | null;
  discountAmount: number;
  taxPercent: number | null;
  taxAmount: number;
  grandTotal: number;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedReason: string | null;
  creditOverride: boolean;
  // credit snapshot
  creditLimit: number | null;
  outstanding: number;
  exposure: number;
  creditExceeded: boolean;
  anyBackorder: boolean;
  items: SalesOrderItemRow[];
};

export type SalesOrderPrefill = {
  id: string;
  name: string;
  customerId: string;
  warehouseId: string;
  items: {
    itemId: string;
    itemCode: string;
    itemName: string;
    remaining: number;
    rate: number;
  }[];
};

export type SalesOrdersTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
