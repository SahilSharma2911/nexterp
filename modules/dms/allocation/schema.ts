import { z } from "zod";

export const ALLOCATION_STATUSES = [
  "PENDING",
  "PARTIAL",
  "FULFILLED",
  "CANCELLED",
] as const;
export type AllocationStatus = (typeof ALLOCATION_STATUSES)[number];

export const ALLOCATION_STATUS_LABELS: Record<AllocationStatus, string> = {
  PENDING: "Pending",
  PARTIAL: "Partial",
  FULFILLED: "Fulfilled",
  CANCELLED: "Cancelled",
};

export const PRIORITY_LABELS: Record<number, string> = {
  1: "High",
  2: "Normal",
  3: "Low",
};

export const allocationRequestFormSchema = z.object({
  dealerId: z.string().min(1, "Select a dealer"),
  model: z.string().trim().min(1, "Model is required"),
  variant: z.string().trim().optional(),
  qty: z.number().int().positive("Qty must be > 0"),
  priority: z.number().int().min(1).max(3),
  note: z.string().trim().optional(),
});
export type AllocationRequestFormValues = z.infer<
  typeof allocationRequestFormSchema
>;

export const emptyAllocationRequest: AllocationRequestFormValues = {
  dealerId: "",
  model: "",
  variant: "",
  qty: 1,
  priority: 2,
  note: "",
};

export const ALLOCATION_STRATEGIES = ["PRIORITY_FIFO", "FIFO", "LIFO"] as const;
export type AllocationStrategy = (typeof ALLOCATION_STRATEGIES)[number];

// Admin-facing copy — label + what it actually does.
export const STRATEGY_INFO: Record<
  AllocationStrategy,
  { label: string; desc: string }
> = {
  PRIORITY_FIFO: {
    label: "Priority first, then oldest",
    desc: "Serve high-priority requests first; within the same priority, allocate the oldest stock. Best default for most dealerships.",
  },
  FIFO: {
    label: "Oldest stock first (FIFO)",
    desc: "Ignore priority — simply clear the longest-sitting vehicles first, oldest request first.",
  },
  LIFO: {
    label: "Newest stock first (LIFO)",
    desc: "Allocate the most recently received vehicles first. Rare — use only when newest units should move first.",
  },
};

// The tie-break dimensions, in a configurable chain order.
export const RULE_DIMENSIONS = ["REGION", "TIER", "VARIANT", "COLOR"] as const;
export type RuleDimension = (typeof RULE_DIMENSIONS)[number];
export const RULE_DIMENSION_LABELS: Record<RuleDimension, string> = {
  REGION: "Region",
  TIER: "Dealer tier",
  VARIANT: "Variant",
  COLOR: "Color",
};

export const DEALER_TIERS = ["PLATINUM", "GOLD", "SILVER", "STANDARD"] as const;
export type DealerTier = (typeof DEALER_TIERS)[number];
export const DEALER_TIER_LABELS: Record<DealerTier, string> = {
  PLATINUM: "Platinum",
  GOLD: "Gold",
  SILVER: "Silver",
  STANDARD: "Standard",
};

export const allocationRuleFormSchema = z.object({
  strategy: z.enum(ALLOCATION_STRATEGIES),
  matchVariant: z.boolean(),
  allowPartial: z.boolean(),
  bufferStock: z.number().int().min(0),
  maxPerDealer: z.number().int().min(1).optional().nullable(),
  maxAgeDays: z.number().int().min(0).optional().nullable(),
  // Ordered priority chains. Each is an ordered list; earlier = higher priority.
  rulePriority: z.array(z.enum(RULE_DIMENSIONS)),
  colorPriority: z.array(z.string()),
  tierPriority: z.array(z.enum(DEALER_TIERS)),
  regionPriority: z.array(z.string()), // region ids
  variantPriority: z.array(z.string()),
});
export type AllocationRuleFormValues = z.infer<typeof allocationRuleFormSchema>;

// ---- read models ----

export type AllocationRequestRow = {
  id: string;
  name: string;
  dealerId: string;
  dealer: string;
  dealerType: "DEALER" | "DISTRIBUTOR";
  model: string;
  variant: string | null;
  qty: number;
  qtyAllocated: number;
  priority: number;
  status: AllocationStatus;
  note: string | null;
  sentToProduction: boolean;
  createdAt: string;
};

export type AllocationRule = {
  strategy: AllocationStrategy;
  matchVariant: boolean;
  allowPartial: boolean;
  bufferStock: number;
  maxPerDealer: number | null;
  maxAgeDays: number | null;
  rulePriority: RuleDimension[];
  colorPriority: string[];
  tierPriority: DealerTier[];
  regionPriority: string[]; // region ids
  variantPriority: string[];
  // Resolved option lists for the editor (names for region ids, known values).
  regionOptions: { id: string; name: string }[];
  variantOptions: string[]; // variants seen on current stock
  colorOptions: string[]; // colours seen on current stock
};

export type PlanVehicle = {
  id: string;
  vin: string;
  model: string;
  variant: string | null;
  daysInStock: number;
};

export type AllocationPlanLine = {
  requestId: string;
  requestName: string;
  dealer: string;
  model: string;
  variant: string | null;
  need: number;
  vehicles: PlanVehicle[];
};

export type AllocationPlan = {
  lines: AllocationPlanLine[];
  totalVehicles: number;
  unmatched: {
    requestName: string;
    dealer: string;
    model: string;
    variant: string | null;
    short: number;
  }[];
};

export type AllocationActivityItem = {
  id: string;
  vehicleId: string;
  vin: string;
  model: string;
  dealer: string | null;
  byUser: string | null;
  at: string;
};
