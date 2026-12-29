import { z } from "zod";
import { phoneField, emailField, pincodeField } from "@/lib/validators";
import type { VehicleStatus } from "@/modules/dms/vehicles/schema";
import type { AllocationStatus } from "@/modules/dms/allocation/schema";

export const PARTY_TYPES = ["DEALER", "DISTRIBUTOR"] as const;
export type PartyType = (typeof PARTY_TYPES)[number];
export const PARTY_TYPE_LABELS: Record<PartyType, string> = {
  DEALER: "Dealer",
  DISTRIBUTOR: "Distributor",
};

export const dealerFormSchema = z.object({
  code: z.string().trim().min(1, "Dealer code is required"),
  partyType: z.enum(PARTY_TYPES),
  // A dealer may sit under a distributor; blank = independent. Ignored for a
  // distributor (a distributor has no parent).
  parentDistributorId: z.string().uuid().optional().nullable().or(z.literal("")),
  name: z.string().trim().min(1, "Name is required"),
  logoUrl: z.string().optional().nullable(),
  bannerUrl: z.string().optional().nullable(),
  legalName: z.string().trim().optional(),
  contactPerson: z.string().trim().optional(),
  phone: phoneField,
  email: emailField,
  gstin: z.string().trim().optional(),
  addressLine1: z.string().trim().optional(),
  addressLine2: z.string().trim().optional(),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  country: z.string().trim().optional(),
  postalCode: pincodeField,
  disabled: z.boolean(),
  // CRM lead routing (PRD §9.1)
  regionId: z.string().uuid().optional().nullable().or(z.literal("")),
  leadCapacity: z.string().trim().regex(/^\d*$/, "Whole number").optional(),
  authorizedModels: z.string().trim().optional(),
  routingPriority: z.string().trim().regex(/^-?\d*$/, "Whole number").optional(),
  // Grade used by the FIFO allocation tie-break.
  tier: z.enum(["PLATINUM", "GOLD", "SILVER", "STANDARD"]),
});

export type DealerFormValues = z.infer<typeof dealerFormSchema>;

export const emptyDealer: DealerFormValues = {
  code: "",
  partyType: "DEALER",
  parentDistributorId: "",
  name: "",
  logoUrl: null,
  bannerUrl: null,
  legalName: "",
  contactPerson: "",
  phone: "",
  email: "",
  gstin: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  country: "",
  postalCode: "",
  disabled: false,
  regionId: "",
  leadCapacity: "",
  authorizedModels: "",
  routingPriority: "0",
  tier: "STANDARD",
};

export type Dealer = {
  id: string;
  code: string;
  partyType: PartyType;
  parentDistributorId: string | null;
  parentDistributorName: string | null;
  name: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  legalName: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  disabled: boolean;
  regionId: string | null;
  leadCapacity: number | null;
  authorizedModels: string | null;
  routingPriority: number;
  tier: string;
  vehicleCount: number;
  loginEmail?: string | null; // portal login attached to this dealer (if any)
  loginId?: string | null;
};

export type DealerOption = {
  id: string;
  code: string;
  name: string;
  partyType: PartyType;
  parentDistributorName: string | null; // set for a dealer under a distributor
  warehouseId: string | null; // the dealer's own warehouse (for allocation)
};

// How a party sits in the network — shown in brackets on allocation pickers.
export function dealerNetworkLabel(o: {
  partyType: PartyType;
  parentDistributorName: string | null;
}): string {
  if (o.partyType === "DISTRIBUTOR") return "Distributor";
  if (o.parentDistributorName) return `under ${o.parentDistributorName}`;
  return "Independent";
}

export type DealersTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};

export type DealerVehicleRow = {
  id: string;
  vin: string;
  model: string;
  variant: string | null;
  status: VehicleStatus;
  sellingRate: number;
  deliveredAt: string | null;
  imageUrl: string | null;
  /** Who bought it (from the CRM booking linked to this vehicle). */
  customer: { id: string; name: string; mobile: string } | null;
};

export type DealerDemandRow = {
  id: string;
  name: string; // ALLOC-2026-00001
  model: string;
  variant: string | null;
  qty: number;
  qtyAllocated: number;
  status: AllocationStatus;
  priority: number;
  createdAt: string;
};

export type DealerChildRow = {
  id: string;
  code: string;
  name: string;
  disabled: boolean;
};

export type DealerDetail = Dealer & {
  createdAt: string;
  // Dealers under this distributor (empty for a plain dealer).
  childDealers: DealerChildRow[];
  assigned: number;
  pipeline: number;
  delivered: number;
  deliveredValue: number;
  openDemand: number;
  byStatus: { name: string; value: number }[];
  deliveriesByMonth: { name: string; value: number }[];
  demand: DealerDemandRow[];
  recentVehicles: DealerVehicleRow[];
};

export type DealerLeaderRow = {
  id: string;
  code: string;
  name: string;
  city: string | null;
  state: string | null;
  assigned: number; // vehicles linked to the dealer
  delivered: number; // vehicles delivered to buyers
  pipeline: number; // allocated / in-transit / at dealer, not yet delivered
  deliveredValue: number; // ₹ sold through this dealer
  openDemand: number; // outstanding allocation qty (pending/partial)
};

export type DealerAnalytics = {
  total: number;
  active: number;
  vehiclesAssigned: number;
  delivered: number;
  deliveredValue: number;
  pipeline: number;
  openDemand: number;
  byDealer: { name: string; value: number }[]; // top dealers by vehicle count
  byRegion: { name: string; value: number }[]; // dealers by state
  topByValue: { name: string; value: number }[]; // top dealers by ₹ delivered
  deliveriesByMonth: { name: string; value: number }[];
  leaderboard: DealerLeaderRow[];
  locations: DealerLocation[]; // active dealers, for the network map
};

export type DealerLocation = {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  vehicles: number;
};
