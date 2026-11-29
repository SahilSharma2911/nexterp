import { z } from "zod";

export const RESERVATION_REFERENCE_TYPES = [
  "Work Order",
  "Sales Order",
  "Manual",
] as const;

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
