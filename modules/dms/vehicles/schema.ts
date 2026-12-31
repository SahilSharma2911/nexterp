import { z } from "zod";

export const VEHICLE_STATUSES = [
  "IN_STOCK",
  "ALLOCATED",
  "IN_TRANSIT",
  "AT_DISTRIBUTOR",
  "AT_DEALER",
  "PDI_DONE",
  "DELIVERED",
  "IN_SERVICE",
] as const;

export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, string> = {
  IN_STOCK: "At Warehouse",
  ALLOCATED: "Allocated",
  IN_TRANSIT: "In Transit",
  AT_DISTRIBUTOR: "At Distributor",
  AT_DEALER: "At Dealer",
  PDI_DONE: "PDI Passed",
  DELIVERED: "Delivered",
  IN_SERVICE: "In Service",
};

// One colour per lifecycle stage, shared by every vehicle chart.
export const VEHICLE_STATUS_COLORS: Record<VehicleStatus, string> = {
  IN_STOCK: "#10b981",
  ALLOCATED: "#f59e0b",
  IN_TRANSIT: "#f97316",
  AT_DISTRIBUTOR: "#14b8a6",
  AT_DEALER: "#8b5cf6",
  PDI_DONE: "#06b6d4",
  DELIVERED: "#2563eb",
  IN_SERVICE: "#ec4899",
};

export const vehicleSpecSchema = z.object({
  label: z.string().trim(),
  value: z.string().trim(),
});

export const REGISTRATION_STATUSES = ["NOT_STARTED", "APPLIED", "REGISTERED"] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];
export const REGISTRATION_STATUS_LABELS: Record<RegistrationStatus, string> = {
  NOT_STARTED: "Not registered",
  APPLIED: "Applied to RTO",
  REGISTERED: "Registered",
};

export const vehicleFormSchema = z.object({
  vin: z.string().trim().min(1, "VIN is required"),
  chassisNo: z.string().trim().optional().nullable(),
  keyNo: z.string().trim().optional().nullable(),
  itemId: z.string().optional().nullable(), // catalog Item (model) link
  model: z.string().trim().min(1, "Model is required"),
  variant: z.string().trim().optional(),
  color: z.string().trim().optional(),
  motorSerial: z.string().trim().optional(),
  controllerSerial: z.string().trim().optional(),
  inverterSerial: z.string().trim().optional(),
  batterySerial: z.string().trim().optional(),
  bmsSerial: z.string().trim().optional(),
  chargerSerial: z.string().trim().optional(),
  batterySoH: z
    .number()
    .min(0, "0–100")
    .max(100, "0–100")
    .optional()
    .nullable(),
  status: z.enum(VEHICLE_STATUSES),
  mfgDate: z.string().optional().nullable(),
  purchaseRate: z.number().min(0, "Must be ≥ 0"),
  sellingRate: z.number().min(0, "Must be ≥ 0"),
  warehouseId: z.string().optional().nullable(),
  dealerId: z.string().optional().nullable(),
  imageUrl: z.string().optional().nullable(),
  // RTO registration (meaningful only for RTO-required models).
  registrationNo: z.string().trim().optional().nullable(),
  registrationStatus: z.enum(REGISTRATION_STATUSES),
  rtoOffice: z.string().trim().optional().nullable(),
  registeredAt: z.string().optional().nullable(),
  // Insurance.
  insurer: z.string().trim().optional().nullable(),
  insurancePolicyNo: z.string().trim().optional().nullable(),
  insuranceValidTill: z.string().optional().nullable(),
  remarks: z.string().trim().optional(),
  specifications: z.array(vehicleSpecSchema),
});

export type VehicleFormValues = z.infer<typeof vehicleFormSchema>;
export type VehicleSpec = { label: string; value: string };

export const emptyVehicle: VehicleFormValues = {
  vin: "",
  chassisNo: "",
  keyNo: "",
  itemId: "",
  model: "",
  variant: "",
  color: "",
  motorSerial: "",
  controllerSerial: "",
  inverterSerial: "",
  batterySerial: "",
  bmsSerial: "",
  chargerSerial: "",
  batterySoH: null,
  status: "IN_STOCK",
  mfgDate: "",
  purchaseRate: 0,
  sellingRate: 0,
  warehouseId: "",
  dealerId: "",
  imageUrl: null,
  registrationNo: "",
  registrationStatus: "NOT_STARTED",
  rtoOffice: "",
  registeredAt: "",
  insurer: "",
  insurancePolicyNo: "",
  insuranceValidTill: "",
  remarks: "",
  specifications: [],
};

export type Vehicle = {
  id: string;
  vin: string;
  chassisNo: string | null;
  keyNo: string | null;
  itemId: string | null;
  itemName: string | null; // catalog model name, when linked
  model: string;
  variant: string | null;
  color: string | null;
  motorSerial: string | null;
  controllerSerial: string | null;
  inverterSerial: string | null;
  batterySerial: string | null;
  bmsSerial: string | null;
  chargerSerial: string | null;
  batterySoH: number | null;
  status: VehicleStatus;
  mfgDate: string | null;
  purchaseRate: number;
  sellingRate: number;
  warehouseId: string | null;
  warehouse: string | null;
  dealerId: string | null;
  dealer: string | null;
  // Consignment reference — set when the unit was allocated as part of a batch
  // (shared across every unit allocated together), so the list can group them.
  allocationBatch: string | null;
  imageUrl: string | null;
  registrationNo: string | null;
  registrationStatus: RegistrationStatus;
  rtoOffice: string | null;
  registeredAt: string | null;
  insurer: string | null;
  insurancePolicyNo: string | null;
  insuranceValidTill: string | null;
  // Dispatch / logistics — captured when the unit shipped to a dealer/distributor.
  transporter: string | null;
  dispatchVehicleNo: string | null;
  dispatchDocketNo: string | null;
  ewayBillNo: string | null;
  dispatchDate: string | null;
  expectedArrival: string | null;
  documents: string[]; // uploaded document URLs
  rtoRequired: boolean; // from the linked catalog item (model-level)
  warrantyPlanId: string | null; // intended warranty plan attached to this unit
  warrantyPlanName: string | null;
  warrantyRegistered?: boolean; // active WarrantyRegistration exists (detail only)
  warrantyCovered?: boolean; // any active component coverage exists (detail only)
  remarks: string | null;
  specifications?: VehicleSpec[]; // populated on the detail view only
};

export type VehicleOption = {
  id: string;
  vin: string;
  model: string;
  // Present only on the warranty-scoped list.
  status?: string;
  customerName?: string | null;
};

export type VehicleRelated = {
  jobCards: {
    id: string;
    name: string;
    status: string;
    serviceDate: string;
    total: number;
  }[];
  warranties: {
    id: string;
    component: string;
    status: string;
    expiryDate: string;
    active: boolean;
  }[];
  // The attached plan's coverage, shown before delivery (no registration yet).
  plannedCoverages: {
    component: string;
    months: number;
    kmLimit: number | null;
  }[];
  subsidyClaims: {
    id: string;
    name: string;
    scheme: string;
    status: string;
    claimAmount: number;
  }[];
};

export type VehiclesTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};

export type VehicleActivity = {
  id: string;
  vehicleId: string;
  vin: string;
  model: string;
  imageUrl: string | null;
  stage: VehicleStatus;
  note: string | null;
  byUser: string | null;
  at: string;
};

// One in-stock unit in the FIFO (oldest-first) allocation queue.
export type FifoVehicle = {
  id: string;
  vin: string;
  model: string;
  variant: string | null;
  warehouse: string | null;
  daysInStock: number;
};

export type VehicleAnalytics = {
  total: number;
  inStock: number;
  inPipeline: number; // allocated → PDI (on the way to a customer)
  delivered: number;
  inventoryValue: number; // cost of unsold units
  deliveredValue: number; // sale value of delivered units
  avgSoH: number | null;
  byStage: { name: string; value: number }[];
  deliveriesByMonth: { name: string; value: number }[];
  recentActivity: VehicleActivity[];
  // FIFO / stock-aging
  oldestDays: number; // age of the oldest in-stock unit
  avgAgeDays: number; // average age of in-stock units
  agingThreshold: number; // "aging" cut-off in days
  agingCount: number; // in-stock units older than the threshold
  fifoQueue: FifoVehicle[]; // in-stock units, oldest first
};
