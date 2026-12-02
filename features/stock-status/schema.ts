import { z } from "zod";

export const STOCK_STATUSES = [
  "UNRESTRICTED",
  "QUALITY_INSPECTION",
  "BLOCKED",
  "DAMAGED",
  "IN_TRANSIT",
  "WIP",
  "SCRAP",
] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];

export const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  UNRESTRICTED: "Available",
  QUALITY_INSPECTION: "Quality Inspection",
  BLOCKED: "Blocked",
  DAMAGED: "Damaged",
  IN_TRANSIT: "In Transit",
  WIP: "WIP",
  SCRAP: "Scrap",
};

// Statuses a user can manually move available stock into/out of. IN_TRANSIT and
// WIP are system-managed (transfers / work orders) and aren't offered here.
export const HOLDABLE_STATUSES = [
  "QUALITY_INSPECTION",
  "BLOCKED",
  "DAMAGED",
  "SCRAP",
] as const;
export type HoldableStatus = (typeof HOLDABLE_STATUSES)[number];

export const holdSchema = z.object({
  itemId: z.string().min(1),
  warehouseId: z.string().min(1),
  status: z.enum(HOLDABLE_STATUSES),
  qty: z.number().positive("Quantity must be > 0"),
  reason: z.string().trim().optional().nullable(),
});
export type HoldValues = z.infer<typeof holdSchema>;

export const releaseHoldSchema = z.object({
  itemId: z.string().min(1),
  warehouseId: z.string().min(1),
  status: z.enum(STOCK_STATUSES),
  qty: z.number().positive("Quantity must be > 0"),
  reason: z.string().trim().optional().nullable(),
});
export type ReleaseHoldValues = z.infer<typeof releaseHoldSchema>;

export type StockHoldRow = {
  id: string;
  itemId: string;
  warehouseId: string;
  warehouse: string;
  status: StockStatus;
  qty: number;
};
