import { z } from "zod";

// ---- enums (mirror the Prisma enums) ----

export const PDI_STATUSES = [
  "SCHEDULED",
  "IN_PROGRESS",
  "PASSED",
  "FAILED",
  "SIGNED_OFF",
  "CANCELLED",
] as const;
export type PdiStatus = (typeof PDI_STATUSES)[number];

export const PDI_STATUS_LABELS: Record<PdiStatus, string> = {
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "In Progress",
  PASSED: "Passed",
  FAILED: "Failed",
  SIGNED_OFF: "Signed Off",
  CANCELLED: "Cancelled",
};

export const PDI_ITEM_STATUSES = ["PENDING", "PASS", "FAIL", "NA"] as const;
export type PdiItemStatus = (typeof PDI_ITEM_STATUSES)[number];

export const PDI_ITEM_STATUS_LABELS: Record<PdiItemStatus, string> = {
  PENDING: "Pending",
  PASS: "Pass",
  FAIL: "Fail",
  NA: "N/A",
};

export const DEFECT_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type DefectSeverity = (typeof DEFECT_SEVERITIES)[number];

export const DEFECT_SEVERITY_LABELS: Record<DefectSeverity, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CRITICAL: "Critical",
};

export const DEFECT_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED"] as const;
export type DefectStatus = (typeof DEFECT_STATUSES)[number];

export const DEFECT_STATUS_LABELS: Record<DefectStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  RESOLVED: "Resolved",
};

export const SIGNOFF_ROLES = [
  "TECHNICIAN",
  "SERVICE_ADVISOR",
  "QUALITY_MANAGER",
  "DEALER_MANAGER",
] as const;
export type SignoffRole = (typeof SIGNOFF_ROLES)[number];

export const SIGNOFF_ROLE_LABELS: Record<SignoffRole, string> = {
  TECHNICIAN: "Service Technician",
  SERVICE_ADVISOR: "Service Advisor",
  QUALITY_MANAGER: "Quality Manager",
  DEALER_MANAGER: "Dealer Manager",
};

// ---- the standard PDI checklist template (v1) ----
// Grouped by category; a new PDI is seeded from this.
export const PDI_TEMPLATE: { category: string; items: string[] }[] = [
  {
    category: "Exterior & Body",
    items: [
      "Bodywork & paint finish",
      "Panel alignment & gaps",
      "Lights & indicators",
      "Mirrors & glass",
      "Tyres & wheel condition",
      "Number plate & fittings",
    ],
  },
  {
    category: "Battery & Electrical",
    items: [
      "Battery State of Health",
      "Charger & charging cable",
      "Motor & controller",
      "Instrument console / display",
      "Horn & switchgear",
      "Wiring & connectors",
    ],
  },
  {
    category: "Mechanical & Safety",
    items: [
      "Front & rear brakes",
      "Suspension",
      "Steering / handlebar",
      "Side & centre stand",
      "Locks & security",
    ],
  },
  {
    category: "Interior & Comfort",
    items: ["Seat & upholstery", "Storage & latches", "Controls & switches"],
  },
  {
    category: "Road Test",
    items: [
      "Acceleration & pickup",
      "Braking performance",
      "Range / charge verification",
      "Noise, vibration & handling",
    ],
  },
  {
    category: "Documents & Handover",
    items: [
      "RC / invoice present",
      "Keys handed over (x2)",
      "Owner's manual",
      "Warranty card",
      "Toolkit & accessories",
    ],
  },
];

// ---- mutation schemas ----

export const createPdiSchema = z.object({
  vehicleId: z.string().min(1, "Select a vehicle"),
  inspector: z.string().trim().optional(),
  location: z.string().trim().optional(),
  scheduledAt: z.string().optional().nullable(),
});
export type CreatePdiValues = z.infer<typeof createPdiSchema>;

export const pdiDetailsSchema = z.object({
  inspector: z.string().trim().optional().nullable(),
  location: z.string().trim().optional().nullable(),
  odometer: z.number().min(0).optional().nullable(),
  scheduledAt: z.string().optional().nullable(),
  remarks: z.string().trim().optional().nullable(),
});
export type PdiDetailsValues = z.infer<typeof pdiDetailsSchema>;

export const updateItemSchema = z.object({
  status: z.enum(PDI_ITEM_STATUSES),
  note: z.string().trim().optional().nullable(),
});
export type UpdateItemValues = z.infer<typeof updateItemSchema>;

export const addPhotoSchema = z.object({
  url: z.string().min(1, "Upload a photo first"),
  caption: z.string().trim().optional(),
});
export type AddPhotoValues = z.infer<typeof addPhotoSchema>;

export const defectSchema = z.object({
  title: z.string().trim().min(1, "Describe the defect"),
  description: z.string().trim().optional().nullable(),
  severity: z.enum(DEFECT_SEVERITIES).default("MEDIUM"),
  assignee: z.string().trim().optional().nullable(),
});
export type DefectValues = z.input<typeof defectSchema>;

export const updateDefectSchema = z.object({
  status: z.enum(DEFECT_STATUSES),
});
export type UpdateDefectValues = z.infer<typeof updateDefectSchema>;

export const setSignoffSchema = z.object({
  role: z.enum(SIGNOFF_ROLES),
  signed: z.boolean(),
  name: z.string().trim().optional().nullable(),
});
export type SetSignoffValues = z.infer<typeof setSignoffSchema>;

// ---- read models ----

export type PdiListItem = {
  id: string;
  name: string;
  vehicleId: string;
  vin: string;
  model: string;
  variant: string | null;
  imageUrl: string | null;
  status: PdiStatus;
  inspector: string | null;
  progress: number; // 0..100
  passCount: number;
  failCount: number;
  itemCount: number;
  openDefects: number;
  scheduledAt: string | null;
  createdAt: string;
};

export type PdiChecklistRow = {
  id: string;
  category: string;
  label: string;
  status: PdiItemStatus;
  note: string | null;
  sortOrder: number;
};

export type PdiPhotoRow = {
  id: string;
  url: string;
  caption: string | null;
  createdAt: string;
};

export type PdiDefectRow = {
  id: string;
  title: string;
  description: string | null;
  severity: DefectSeverity;
  status: DefectStatus;
  assignee: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

export type PdiSignoffRow = {
  id: string;
  role: SignoffRole;
  name: string | null;
  signed: boolean;
  signedBy: string | null;
  signedAt: string | null;
};

export type PdiActivityRow = {
  id: string;
  message: string;
  byUser: string | null;
  at: string;
};

export type PdiVehicle = {
  id: string;
  vin: string;
  model: string;
  variant: string | null;
  color: string | null;
  imageUrl: string | null;
  status: string;
  dealerName: string | null;
  batterySerial: string | null;
  motorSerial: string | null;
};

export type PdiDetail = {
  id: string;
  name: string;
  status: PdiStatus;
  inspector: string | null;
  location: string | null;
  odometer: number | null;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  remarks: string | null;
  createdAt: string;
  vehicle: PdiVehicle;
  // aggregate KPIs
  progress: number;
  itemCount: number;
  passCount: number;
  failCount: number;
  pendingCount: number;
  openDefects: number;
  signedCount: number;
  signoffTotal: number;
  items: PdiChecklistRow[];
  photos: PdiPhotoRow[];
  defects: PdiDefectRow[];
  signoffs: PdiSignoffRow[];
  activity: PdiActivityRow[];
};

export type PdiAnalytics = {
  total: number;
  inProgress: number;
  scheduled: number;
  signedOff: number;
  failed: number;
  avgProgress: number;
  openDefects: number;
};

export type PdiTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
