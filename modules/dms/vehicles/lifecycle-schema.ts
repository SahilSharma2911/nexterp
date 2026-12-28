import { z } from "zod";
import type { VehicleStatus } from "./schema";

// Minimal vehicle summary returned by a VIN/barcode scan at a workflow station.
export type VehicleScanResult = {
  id: string;
  vin: string;
  model: string;
  variant: string | null;
  status: VehicleStatus;
  dealerName: string | null;
  imageUrl: string | null;
};

// Forward lifecycle order. Each stage knows the single action that advances it.
export const LIFECYCLE_ORDER: VehicleStatus[] = [
  "IN_STOCK",
  "ALLOCATED",
  "IN_TRANSIT",
  "AT_DEALER",
  "PDI_DONE",
  "DELIVERED",
];

// Fixed standard Pre-Delivery Inspection checklist (v1).
export const PDI_CHECKLIST = [
  "Battery State of Health",
  "Motor & controller",
  "Charger & charging cable",
  "Lights & indicators",
  "Brakes",
  "Tyres & wheels",
  "Bodywork & paint",
  "Documents & keys",
] as const;

export const allocateSchema = z.object({
  dealerId: z.string().min(1, "Select a dealer"),
  // Optional pre-attach — staff may set the intended plan now, but it's
  // enforced (and can be changed) at delivery, where the sale actually happens.
  warrantyPlanId: z.string().optional().nullable(),
  note: z.string().trim().optional(),
});

export const noteSchema = z.object({
  note: z.string().trim().optional(),
});

export const pdiItemSchema = z.object({
  label: z.string().min(1),
  ok: z.boolean(),
  note: z.string().trim().optional(),
});

export const pdiSchema = z.object({
  inspector: z.string().trim().optional(),
  note: z.string().trim().optional(),
  items: z.array(pdiItemSchema).min(1),
});

export const vehicleAccessorySchema = z.object({
  itemId: z.string().min(1, "Select an item"),
  qty: z.number().positive("Qty must be > 0"),
  rate: z.number().min(0, "Rate must be ≥ 0"),
});

export const deliverSchema = z.object({
  customerId: z.string().optional().nullable(),
  customerName: z.string().trim().min(1, "Customer name is required"),
  // A warranty plan is mandatory at delivery — the sale can't complete without
  // one. It registers the certificate immediately on hand-over.
  warrantyPlanId: z.string().min(1, "Select a warranty plan"),
  accessories: z.array(vehicleAccessorySchema).default([]),
  note: z.string().trim().optional(),
});

export type AllocateValues = z.infer<typeof allocateSchema>;
export type PdiValues = z.infer<typeof pdiSchema>;
export type VehicleAccessoryValues = z.infer<typeof vehicleAccessorySchema>;
// z.input so `accessories` (which has a default) is optional for callers.
export type DeliverValues = z.input<typeof deliverSchema>;
// Service-facing input: the API + UI enforce a warranty plan, but internal
// callers (handover, seed) and legacy vehicles may omit it — the delivery
// service then falls back to the default factory coverage.
export type DeliverInput = Omit<DeliverValues, "warrantyPlanId"> & {
  warrantyPlanId?: string | null;
};

// ---- read models ----

export type TimelineEvent = {
  id: string;
  stage: VehicleStatus;
  note: string | null;
  dealer: string | null;
  warehouse: string | null;
  byUser: string | null;
  at: string;
};

export type InspectionRead = {
  id: string;
  inspector: string | null;
  result: "PASS" | "FAIL";
  note: string | null;
  createdAt: string;
  items: { label: string; ok: boolean; note: string | null }[];
};

export type AccessoryRead = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  qty: number;
  rate: number;
  amount: number;
};

export type VehicleLifecycle = {
  stage: VehicleStatus;
  // Plan pre-attached at allocation (pre-fills the delivery picker; may be null).
  warrantyPlanId: string | null;
  // FIFO position among in-stock units of the same model (null unless in stock).
  fifo: { olderInStock: number; isOldest: boolean } | null;
  // Dealer with the top open request for this model (FIFO order), suggested on allocate.
  suggestedDealer: { id: string; name: string; requestName: string; priority: number } | null;
  timeline: TimelineEvent[];
  inspections: InspectionRead[];
  accessories: AccessoryRead[];
};
