import { z } from "zod";

export const DELIVERY_STATUSES = [
  "NOT_DISPATCHED",
  "DISPATCHED",
  "IN_TRANSIT",
  "DELIVERED",
  "EXCEPTION",
] as const;

export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  NOT_DISPATCHED: "Not Dispatched",
  DISPATCHED: "Dispatched",
  IN_TRANSIT: "In Transit",
  DELIVERED: "Delivered",
  EXCEPTION: "Exception",
};

export const dnItemSchema = z.object({
  itemId: z.string().min(1, "Select an item"),
  qty: z.number().positive("Qty must be > 0"),
  uom: z.string().trim().optional().nullable(),
  rate: z.number().min(0, "Rate must be ≥ 0"),
  vin: z.string().trim().optional().nullable(),
  motorSerial: z.string().trim().optional().nullable(),
  batterySerial: z.string().trim().optional().nullable(),
});

export const deliveryNoteFormSchema = z.object({
  customerId: z.string().min(1, "Select a customer"),
  warehouseId: z.string().min(1, "Select a warehouse"),
  salesOrderId: z.string().optional().nullable(),
  transporter: z.string().trim().optional().nullable(),
  vehicleNo: z.string().trim().optional().nullable(),
  driverName: z.string().trim().optional().nullable(),
  destination: z.string().trim().optional().nullable(),
  remarks: z.string().trim().optional(),
  items: z.array(dnItemSchema).min(1, "Add at least one item"),
});

export type DeliveryNoteFormValues = z.infer<typeof deliveryNoteFormSchema>;

export const emptyDnItem = {
  itemId: "",
  qty: 1,
  uom: null,
  rate: 0,
  vin: null,
  motorSerial: null,
  batterySerial: null,
};

export const emptyDeliveryNote: DeliveryNoteFormValues = {
  customerId: "",
  warehouseId: "",
  salesOrderId: null,
  transporter: null,
  vehicleNo: null,
  driverName: null,
  destination: null,
  remarks: "",
  items: [{ ...emptyDnItem }],
};

// ---- dispatch + lifecycle inputs ----

export const dispatchSchema = z.object({
  transporter: z.string().trim().optional().nullable(),
  vehicleNo: z.string().trim().optional().nullable(),
  driverName: z.string().trim().optional().nullable(),
  destination: z.string().trim().optional().nullable(),
});
export type DispatchValues = z.infer<typeof dispatchSchema>;

export type DeliveryNoteListItem = {
  id: string;
  name: string;
  customer: string;
  warehouse: string;
  status: string;
  deliveryStatus: DeliveryStatus;
  totalQty: number;
  totalAmount: number;
  itemCount: number;
  postingAt: string;
};

export type DeliveryNoteItemRow = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  qty: number;
  rate: number;
  amount: number;
  valuationRate: number;
  vin: string | null;
  motorSerial: string | null;
  batterySerial: string | null;
};

export type DeliveryNoteDetail = {
  id: string;
  name: string;
  customerId: string;
  warehouseId: string;
  customer: string;
  warehouse: string;
  salesOrderId: string | null;
  status: string;
  deliveryStatus: DeliveryStatus;
  postingAt: string;
  transporter: string | null;
  vehicleNo: string | null;
  driverName: string | null;
  destination: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  receivedBy: string | null;
  exceptionNote: string | null;
  remarks: string | null;
  totalQty: number;
  totalAmount: number;
  totalCogs: number;
  items: DeliveryNoteItemRow[];
};

export type DeliveryNotesTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
