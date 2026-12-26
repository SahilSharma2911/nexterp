import { z } from "zod";

export const registerSchema = z.object({
  vehicleId: z.string().min(1, "Pick a vehicle"),
  planId: z.string().min(1, "Pick a plan"),
  deliveryDate: z.string().min(1, "Delivery date is required"),
  invoiceNo: z.string().trim().optional().nullable(),
  invoiceDate: z.string().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});
export type RegisterValues = z.infer<typeof registerSchema>;

export const extendSchema = z.object({
  warrantyId: z.string().min(1),
  addedMonths: z.number().int().min(0),
  addedKm: z.number().int().min(0).optional().nullable(),
  reason: z.string().trim().optional().nullable(),
});
export type ExtendValues = z.infer<typeof extendSchema>;

export const transferSchema = z.object({
  registrationId: z.string().min(1),
  toCustomer: z.string().trim().min(1, "New owner is required"),
  note: z.string().trim().optional().nullable(),
});
export type TransferValues = z.infer<typeof transferSchema>;

export type WarrantyRegistrationRow = {
  id: string;
  certNo: string;
  vehicleId: string;
  vin: string;
  model: string;
  customerName: string | null;
  dealer: string | null;
  planName: string | null;
  deliveryDate: string;
  status: string;
  coverageCount: number;
};

export type RegCoverage = {
  id: string;
  component: string;
  startDate: string;
  months: number;
  kmLimit: number | null;
  soHThreshold: number | null;
  status: string;
  expiryDate: string;
  extendedMonths: number;
  extendedKm: number;
  transferable: boolean;
  claimablePct: number;
};

export type WarrantyRegistrationDetail = {
  id: string;
  certNo: string;
  status: string;
  deliveryDate: string;
  invoiceNo: string | null;
  invoiceDate: string | null;
  customerName: string | null;
  dealer: string | null;
  dealerCity: string | null;
  planName: string | null;
  planCode: string | null;
  notes: string | null;
  createdAt: string;
  vehicle: {
    id: string;
    vin: string;
    model: string;
    variant: string | null;
    color: string | null;
    status: string;
    deliveredAt: string | null;
    batterySoH: number | null;
    customerName: string | null;
    motorSerial: string | null;
    batterySerial: string | null;
    controllerSerial: string | null;
  };
  coverages: RegCoverage[];
  transfers: {
    id: string;
    fromCustomer: string | null;
    toCustomer: string;
    transferredAt: string;
    note: string | null;
  }[];
};
