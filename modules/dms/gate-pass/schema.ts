import { z } from "zod";
import { phoneField } from "@/lib/validators";
import type { PdiItemStatus } from "@/modules/dms/pdi/schema";

// A gate-pass condition check reuses the PDI item status: PASS = OK,
// FAIL = damaged, NA = not applicable, PENDING = not checked yet.
export type ConditionStatus = PdiItemStatus;

export const CONDITION_STATUS_LABELS: Record<ConditionStatus, string> = {
  PENDING: "Pending",
  PASS: "OK",
  FAIL: "Damaged",
  NA: "N/A",
};

export const GATE_PASS_STATUSES = [
  "IN_TRANSIT",
  "ARRIVED",
  "CANCELLED",
] as const;
export type GatePassStatus = (typeof GATE_PASS_STATUSES)[number];

export const GATE_PASS_STATUS_LABELS: Record<GatePassStatus, string> = {
  IN_TRANSIT: "In Transit",
  ARRIVED: "Arrived",
  CANCELLED: "Cancelled",
};

export const GATE_PASS_PHASES = ["DISPATCH", "ARRIVAL"] as const;
export type GatePassPhase = (typeof GATE_PASS_PHASES)[number];

// Condition checklist, run at dispatch and re-run on arrival.
export const GATE_PASS_CHECKLIST = [
  "Bodywork & paint — no new damage",
  "Lights & indicators",
  "Mirrors & glass",
  "Tyres & wheels",
  "Charge level / battery secured",
  "Accessories & toolkit present",
  "Documents in vehicle",
] as const;

// ---- mutation schemas ----

export const gatePassDetailsSchema = z.object({
  transporter: z.string().trim().optional().nullable(),
  vehicleNo: z.string().trim().optional().nullable(),
  driverName: z.string().trim().optional().nullable(),
  driverPhone: phoneField.nullable(),
  origin: z.string().trim().optional().nullable(),
  destination: z.string().trim().optional().nullable(),
  eta: z.string().optional().nullable(),
  remarks: z.string().trim().optional().nullable(),
});
export type GatePassDetailsValues = z.infer<typeof gatePassDetailsSchema>;

export const updateGpItemSchema = z.object({
  status: z.enum(["PENDING", "PASS", "FAIL", "NA"]),
  note: z.string().trim().optional().nullable(),
});
export type UpdateGpItemValues = z.infer<typeof updateGpItemSchema>;

export const addGpPhotoSchema = z.object({
  phase: z.enum(GATE_PASS_PHASES),
  url: z.string().min(1, "Upload a photo first"),
  caption: z.string().trim().optional(),
});
export type AddGpPhotoValues = z.infer<typeof addGpPhotoSchema>;

export const arriveSchema = z.object({
  receivedBy: z.string().trim().optional().nullable(),
  note: z.string().trim().optional().nullable(),
});
export type ArriveValues = z.infer<typeof arriveSchema>;

// ---- read models ----

export type GatePassItemRow = {
  id: string;
  phase: GatePassPhase;
  label: string;
  status: ConditionStatus;
  note: string | null;
  sortOrder: number;
};

export type GatePassPhotoRow = {
  id: string;
  phase: GatePassPhase;
  url: string;
  caption: string | null;
  createdAt: string;
};

export type GatePassActivityRow = {
  id: string;
  message: string;
  byUser: string | null;
  at: string;
};

export type GatePassRead = {
  id: string;
  name: string;
  status: GatePassStatus;
  transporter: string | null;
  vehicleNo: string | null;
  driverName: string | null;
  driverPhone: string | null;
  origin: string | null;
  destination: string | null;
  eta: string | null;
  dispatchedAt: string | null;
  arrivedAt: string | null;
  receivedBy: string | null;
  remarks: string | null;
  createdAt: string;
  dispatchItems: GatePassItemRow[];
  arrivalItems: GatePassItemRow[];
  dispatchPhotos: GatePassPhotoRow[];
  arrivalPhotos: GatePassPhotoRow[];
  events: GatePassActivityRow[];
  // KPIs
  dispatchChecked: number;
  dispatchTotal: number;
  arrivalChecked: number;
  arrivalTotal: number;
  damageCount: number;
};
