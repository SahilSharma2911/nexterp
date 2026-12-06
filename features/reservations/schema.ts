import { z } from "zod";

// What the stock is held for (stored in StockReservation.referenceType). The
// same item can be reserved for three channels: manufacturing (work orders),
// dealers / distributors, and independent customers.
export const RESERVATION_REFERENCE_TYPES = [
  "Work Order",
  "Dealer Request",
  "Sales Order",
  "Independent Customer",
  "Manual",
] as const;

export const RESERVATION_PURPOSE_LABELS: Record<string, string> = {
  "Work Order": "Manufacturing — work order",
  "Dealer Request": "Dealer / distributor",
  "Sales Order": "Sales order",
  "Independent Customer": "Independent customer",
  Manual: "Manual hold",
};

export const reservationPurposeLabel = (t: string | null | undefined) =>
  RESERVATION_PURPOSE_LABELS[t?.trim() || "Manual"] ?? t ?? "Manual hold";

export const RESERVATION_STATUSES = ["ACTIVE", "RELEASED", "FULFILLED"] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];
export const RESERVATION_STATUS_LABELS: Record<ReservationStatus, string> = {
  ACTIVE: "Active",
  RELEASED: "Released",
  FULFILLED: "Fulfilled",
};

export const reservationFormSchema = z.object({
  itemId: z.string().min(1, "Select an item"),
  warehouseId: z.string().min(1, "Select a warehouse"),
  qty: z.number().positive("Qty must be > 0"),
  referenceType: z.string().trim().optional(),
  referenceNo: z.string().trim().optional(),
  remarks: z.string().trim().optional(),
});

export type ReservationFormValues = z.infer<typeof reservationFormSchema>;

export const emptyReservation: ReservationFormValues = {
  itemId: "",
  warehouseId: "",
  qty: 1,
  referenceType: "Manual",
  referenceNo: "",
  remarks: "",
};

export type Reservation = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  warehouseId: string;
  warehouseName: string;
  qty: number;
  status: ReservationStatus;
  referenceType: string | null;
  referenceNo: string | null;
  remarks: string | null;
  createdAt: string;
};

export type ReservationsTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
