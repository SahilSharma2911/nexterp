import { z } from "zod";

export const workOrderFormSchema = z.object({
  bomId: z.string().min(1, "Select a BOM"),
  qty: z.number().positive("Quantity must be > 0"),
  // A Work Order builds only from a Production store (WIP warehouse).
  sourceWarehouseId: z.string().min(1, "Select the production store to build from"),
  fgWarehouseId: z.string().optional().nullable(),
  useMultiLevelBom: z.boolean(),
  remarks: z.string().trim().optional(),
});

export type WorkOrderFormValues = z.infer<typeof workOrderFormSchema>;

export const emptyWorkOrder: WorkOrderFormValues = {
  bomId: "",
  qty: 1,
  sourceWarehouseId: "",
  fgWarehouseId: null,
  useMultiLevelBom: true,
  remarks: "",
};

export const finishWorkOrderSchema = z.object({
  // 0 is valid for a scrap-only record (rejected > 0, nothing good). The
  // service rejects the all-zero case.
  qty: z.number().min(0).optional(),
  rejectedQty: z.number().min(0).optional(),
});

export type FinishWorkOrderValues = z.infer<typeof finishWorkOrderSchema>;

// B5 — Material Issue: optional per-line quantities; omit to issue everything
// outstanding.
export const issueMaterialsSchema = z.object({
  lines: z
    .array(
      z.object({
        itemId: z.string().min(1),
        qty: z.number().positive(),
      }),
    )
    .optional(),
});

export type IssueMaterialsValues = z.infer<typeof issueMaterialsSchema>;

// B5 — FG Receipt.
export const receiveFgSchema = z.object({
  qty: z.number().positive().optional(),
  rejectedQty: z.number().min(0).optional(),
});

export type ReceiveFgValues = z.infer<typeof receiveFgSchema>;

// ---- read models ----

export const WORK_ORDER_STATUSES = [
  "NOT_STARTED",
  "IN_PROCESS",
  "COMPLETED",
  "CANCELLED",
] as const;

export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

export const WO_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  NOT_STARTED: "Not Started",
  IN_PROCESS: "In Process",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export type WorkOrderListItem = {
  id: string;
  name: string;
  itemCode: string;
  itemName: string;
  bomName: string;
  qty: number;
  producedQty: number;
  status: WorkOrderStatus;
};

export type WorkOrderItemRow = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  requiredQty: number;
  issuedQty: number;
  consumedQty: number;
  returnedQty: number;
  scrapQty: number;
  variance: number;
  reservedQty: number;
  rate: number;
  warehouseId: string | null;
  warehouse: string | null;
  available: number;
};

export type WorkOrderDetail = {
  id: string;
  name: string;
  productionItemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  bomId: string;
  bomName: string;
  qty: number;
  producedQty: number;
  rejectedQty: number;
  status: WorkOrderStatus;
  useMultiLevelBom: boolean;
  materialsReserved: boolean;
  consumedValue: number;
  receivedValue: number;
  sourceWarehouseId: string | null;
  sourceWarehouse: string | null;
  fgWarehouseId: string | null;
  fgWarehouse: string | null;
  remarks: string | null;
  items: WorkOrderItemRow[];
  stockEntries: {
    id: string;
    name: string;
    status: string;
    purpose: string;
    postingAt: string;
    lines: { itemCode: string; itemName: string; qty: number; isFinished: boolean }[];
  }[];
};

export type WorkOrdersTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
