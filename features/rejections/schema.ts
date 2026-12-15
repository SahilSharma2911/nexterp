import { z } from "zod";

// Where a defect was discovered — captured on every damage report so the
// reject register shows whether it came off the line, a service job, inbound
// inspection, or a customer return.
export const DAMAGE_SOURCES = [
  "PRODUCTION",
  "SERVICE",
  "INSPECTION",
  "CUSTOMER_RETURN",
  "OTHER",
] as const;
export type DamageSource = (typeof DAMAGE_SOURCES)[number];

export const DAMAGE_SOURCE_LABELS: Record<DamageSource, string> = {
  PRODUCTION: "Found in production",
  SERVICE: "Found in service",
  INSPECTION: "Found on inspection",
  CUSTOMER_RETURN: "Customer return",
  OTHER: "Other",
};

// Report stock as damaged / rejected — it moves out of sellable (available)
// stock into the Damaged hold, still physically on hand pending a decision.
export const reportDamageSchema = z.object({
  itemId: z.string().min(1, "Pick an item"),
  warehouseId: z.string().min(1, "Pick a warehouse"),
  qty: z.number().positive("Quantity must be > 0"),
  source: z.enum(DAMAGE_SOURCES),
  reason: z.string().trim().min(1, "Say what's wrong").max(500),
});
export type ReportDamageValues = z.infer<typeof reportDamageSchema>;

// Disposition of already-damaged stock: scrap it (leaves inventory for good)
// or restore it (repaired / false alarm → back to available).
export const dispositionSchema = z.object({
  itemId: z.string().min(1),
  warehouseId: z.string().min(1),
  qty: z.number().positive("Quantity must be > 0"),
  reason: z.string().trim().max(500).optional().nullable(),
});
export type DispositionValues = z.infer<typeof dispositionSchema>;

export type RejectionRow = {
  itemId: string;
  itemCode: string;
  itemName: string;
  warehouseId: string;
  warehouse: string;
  qty: number;
};

export type RejectionEvent = {
  id: string;
  when: string;
  itemCode: string;
  itemName: string;
  warehouse: string;
  // "REPORTED" (qty held), "SCRAPPED" (written off), "RESTORED" (released)
  action: "REPORTED" | "SCRAPPED" | "RESTORED";
  qty: number;
  reason: string | null;
  by: string | null;
};
