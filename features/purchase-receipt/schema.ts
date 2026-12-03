import { z } from "zod";

export const prItemSchema = z.object({
  itemId: z.string().min(1, "Select an item"),
  uom: z.string().trim().optional(), // receipt UOM; converted to stock on posting
  qty: z.number().positive("Accepted qty must be > 0"),
  orderedQty: z.number().optional().nullable(),
  rejectedQty: z.number().min(0).optional().nullable(),
  quarantineQty: z.number().min(0).optional().nullable(),
  damagedQty: z.number().min(0).optional().nullable(),
  storageBinId: z.string().optional().nullable(),
  rate: z.number().min(0, "Rate must be ≥ 0"),
  batchNo: z.string().trim().optional(),
  batchExpiry: z.string().optional().nullable(),
  serials: z.string().optional().nullable(),
});

export const purchaseReceiptFormSchema = z.object({
  supplierId: z.string().min(1, "Select a supplier"),
  warehouseId: z.string().min(1, "Select a warehouse"),
  quarantineWarehouseId: z.string().optional().nullable(),
  purchaseOrderId: z.string().optional().nullable(),
  remarks: z.string().trim().optional(),
  items: z.array(prItemSchema).min(1, "Add at least one item"),
});

export const prReturnSchema = z.object({
  lines: z
    .array(z.object({ itemId: z.string().min(1), qty: z.number().positive() }))
    .min(1, "Add at least one line to return"),
});

export type PrReturnValues = z.infer<typeof prReturnSchema>;

export type PurchaseReceiptFormValues = z.infer<
  typeof purchaseReceiptFormSchema
>;

export const emptyPrItem = {
  itemId: "",
  uom: "",
  qty: 1,
  orderedQty: null,
  rejectedQty: null,
  quarantineQty: null,
  damagedQty: null,
  storageBinId: null,
  rate: 0,
  batchNo: "",
  batchExpiry: "",
  serials: "",
};

export const emptyPurchaseReceipt: PurchaseReceiptFormValues = {
  supplierId: "",
  warehouseId: "",
  quarantineWarehouseId: null,
  purchaseOrderId: null,
  remarks: "",
  items: [{ ...emptyPrItem }],
};

export type PurchaseReceiptListItem = {
  id: string;
  name: string;
  supplier: string;
  warehouse: string;
  status: string;
  totalQty: number;
  totalAmount: number;
  itemCount: number;
  postingAt: string;
};

export type PurchaseReceiptItemRow = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  qty: number;
  orderedQty: number | null;
  rejectedQty: number;
  quarantineQty: number;
  damagedQty: number;
  returnedQty: number;
  storageBinId: string | null;
  storageBin: string | null;
  rate: number;
  amount: number;
  batchNo: string | null;
  batchExpiry: string | null;
  serials: string | null;
};

export type PurchaseReceiptDetail = {
  id: string;
  name: string;
  supplierId: string;
  warehouseId: string;
  supplier: string;
  warehouse: string;
  quarantineWarehouseId: string | null;
  quarantineWarehouse: string | null;
  purchaseOrderId: string | null;
  status: string;
  postingAt: string;
  remarks: string | null;
  totalQty: number;
  totalAmount: number;
  totalRejected: number;
  totalQuarantine: number;
  items: PurchaseReceiptItemRow[];
};

export type PurchaseReceiptsTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
