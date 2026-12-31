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

// Fixed standard Pre-Delivery Inspection checklist (v1) — flat, staff quick flow.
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

// Categorised checklist (v2) — the richer portal PDI, grouped into the standard
// inspection areas. Each category becomes a tab; each item a pass/fail/NA line.
export const PDI_CATEGORIES = [
  "Exterior",
  "Interior",
  "Electrical",
  "Functional",
  "Safety",
  "Documents",
] as const;
export type PdiCategory = (typeof PDI_CATEGORIES)[number];

export const PDI_CHECKLIST_V2: Record<PdiCategory, string[]> = {
  Exterior: [
    "Body panels alignment",
    "Paint finish & quality",
    "Glass & mirrors",
    "Lights (head, tail, indicators)",
    "Wipers & washer",
    "Tyres & wheels",
    "Door handles & locks",
    "Bumpers & trims",
    "Badges & emblems",
    "Underbody check",
  ],
  Interior: [
    "Seats & upholstery",
    "Dashboard & controls",
    "Infotainment / display",
    "AC / climate control",
    "Interior lights",
    "Floor mats & trim",
  ],
  Electrical: [
    "Battery State of Health",
    "Charging port & cable",
    "Motor & controller",
    "Horn",
    "Instrument cluster",
    "Warning lights check",
  ],
  Functional: [
    "Brakes",
    "Steering",
    "Suspension",
    "Throttle / acceleration",
    "Regenerative braking",
    "Parking brake",
  ],
  Safety: [
    "Seatbelts",
    "Airbag indicators",
    "ABS",
    "Mirror adjustment",
    "Reverse camera / sensors",
  ],
  Documents: [
    "RC / registration",
    "Insurance papers",
    "Owner's manual",
    "Service booklet",
    "Keys (×2)",
    "Warranty card",
  ],
};

export const PDI_ITEM_STATUSES = ["PASS", "FAIL", "NA"] as const;
export type PdiItemStatusV2 = (typeof PDI_ITEM_STATUSES)[number];
export const PDI_DEFECT_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type PdiDefectSeverity = (typeof PDI_DEFECT_SEVERITIES)[number];

export const allocateSchema = z.object({
  dealerId: z.string().min(1, "Select a dealer"),
  // Optional pre-attach — staff may set the intended plan now, but it's
  // enforced (and can be changed) at delivery, where the sale actually happens.
  warrantyPlanId: z.string().optional().nullable(),
  // Consignment reference — set when allocating a batch together so the units
  // can later be dispatched as one shipment.
  allocationBatch: z.string().optional().nullable(),
  note: z.string().trim().optional(),
});

export const noteSchema = z.object({
  note: z.string().trim().optional(),
});

// Dispatch to a dealer / distributor — logistics info captured as the unit ships.
export const dispatchSchema = z.object({
  note: z.string().trim().optional(),
  transporter: z.string().trim().optional(),
  dispatchVehicleNo: z.string().trim().optional(),
  dispatchDocketNo: z.string().trim().optional(),
  ewayBillNo: z.string().trim().optional(),
  dispatchDate: z.string().trim().optional(), // ISO date (yyyy-mm-dd)
  expectedArrival: z.string().trim().optional(),
  // Dispatch every still-ALLOCATED unit in this unit's consignment batch too.
  applyToBatch: z.boolean().optional(),
});
export type DispatchValues = z.infer<typeof dispatchSchema>;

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

// Richer PDI (v2) — categorised items with pass/fail/NA, photos, and punch items.
export const pdiItemV2Schema = z.object({
  // Free-text: the checklist (and its categories) is admin-managed, so this is
  // no longer limited to the built-in PDI_CATEGORIES.
  category: z.string().trim().min(1),
  label: z.string().min(1),
  status: z.enum(PDI_ITEM_STATUSES),
  note: z.string().trim().optional(),
});
export const pdiDefectSchema = z.object({
  title: z.string().trim().min(1, "Describe the issue"),
  description: z.string().trim().optional(),
  severity: z.enum(PDI_DEFECT_SEVERITIES),
});
export const pdiV2Schema = z.object({
  inspector: z.string().trim().optional(),
  odometer: z.number().min(0).optional().nullable(),
  remarks: z.string().trim().optional(),
  items: z.array(pdiItemV2Schema).min(1),
  photos: z.array(z.string()).default([]),
  defects: z.array(pdiDefectSchema).default([]),
});
export type PdiV2Values = z.input<typeof pdiV2Schema>;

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

// Dealer-portal delivery: the warranty plan is Seeka's call, locked in at
// allocation — so the dealer only records the buyer. The attached plan carries
// over (deliverVehicle keeps it), and accessories carry over from what was fitted.
export const portalDeliverSchema = z.object({
  customerId: z.string().optional().nullable(),
  customerName: z.string().trim().min(1, "Customer name is required"),
});
export type PortalDeliverValues = z.infer<typeof portalDeliverSchema>;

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
  // Current holder (dealer / distributor the unit is assigned to). Once it's at a
  // dealer, PDI & delivery are the dealer's job (done in their portal) — staff
  // only watch, so the panel uses this name in its read-only banner.
  dealerName: string | null;
  // Plan pre-attached at allocation (pre-fills the delivery picker; may be null).
  warrantyPlanId: string | null;
  // Consignment: the allocation batch this unit belongs to, and how many units
  // in it are still ALLOCATED (ready to dispatch together).
  allocationBatch: string | null;
  batchAllocatedCount: number;
  // Distributor-hop awareness. viaDistributor → the unit is routed through a
  // distributor (extended stepper). pastDistributor → it has already reached the
  // distributor (positions the second leg). childDealers → forwarding options
  // when it's currently at a distributor.
  viaDistributor: boolean;
  pastDistributor: boolean;
  distributorName: string | null;
  childDealers: { id: string; name: string }[];
  // FIFO position among in-stock units of the same model (null unless in stock).
  fifo: { olderInStock: number; isOldest: boolean } | null;
  // Dealer with the top open request for this model (FIFO order), suggested on allocate.
  suggestedDealer: { id: string; name: string; requestName: string; priority: number } | null;
  timeline: TimelineEvent[];
  inspections: InspectionRead[];
  accessories: AccessoryRead[];
};
