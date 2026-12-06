import { z } from "zod";
import { phoneField } from "@/lib/validators";

export const HANDOVER_STATUSES = ["PENDING", "COMPLETED", "CANCELLED"] as const;
export type HandoverStatus = (typeof HANDOVER_STATUSES)[number];

export const HANDOVER_STATUS_LABELS: Record<HandoverStatus, string> = {
  PENDING: "Pending",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const PAYMENT_STATUSES = ["PENDING", "PARTIAL", "PAID"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: "Payment pending",
  PARTIAL: "Part paid",
  PAID: "Paid in full",
};

// The handover checklist, grouped by category; a new handover is seeded from it.
export const HANDOVER_TEMPLATE: { category: string; items: string[] }[] = [
  {
    category: "Documents",
    items: [
      "RC / registration",
      "Tax invoice",
      "Insurance policy",
      "Warranty card",
      "PDI report shared",
    ],
  },
  {
    category: "Keys & accessories",
    items: [
      "Keys handed over (x2)",
      "Charger & cable",
      "Toolkit",
      "Fitted accessories installed",
    ],
  },
  {
    category: "Final checks",
    items: [
      "Vehicle cleaned & detailed",
      "Charge ≥ 80%",
      "Customer walkthrough done",
      "Number plate fitted",
    ],
  },
];

// ---- mutation schemas ----

export const createHandoverSchema = z.object({
  customerId: z.string().optional().nullable(),
  customerName: z.string().trim().optional().nullable(),
  customerPhone: phoneField.nullable(),
});
export type CreateHandoverValues = z.infer<typeof createHandoverSchema>;

export const handoverDetailsSchema = z.object({
  customerId: z.string().optional().nullable(),
  customerName: z.string().trim().optional().nullable(),
  customerPhone: phoneField.nullable(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  paymentMode: z.string().trim().optional().nullable(),
  amountReceived: z.number().min(0).optional().nullable(),
  remarks: z.string().trim().optional().nullable(),
});
export type HandoverDetailsValues = z.infer<typeof handoverDetailsSchema>;

export const updateHandoverItemSchema = z.object({
  done: z.boolean(),
  note: z.string().trim().optional().nullable(),
});
export type UpdateHandoverItemValues = z.infer<typeof updateHandoverItemSchema>;

export const addHandoverPhotoSchema = z.object({
  url: z.string().min(1, "Upload a photo first"),
  caption: z.string().trim().optional(),
});
export type AddHandoverPhotoValues = z.infer<typeof addHandoverPhotoSchema>;

export const signHandoverSchema = z.object({
  customerSignedName: z.string().trim().min(1, "Enter the customer's name"),
  staffSignedBy: z.string().trim().optional().nullable(),
});
export type SignHandoverValues = z.infer<typeof signHandoverSchema>;

// ---- read models ----

export type HandoverChecklistRow = {
  id: string;
  category: string;
  label: string;
  done: boolean;
  note: string | null;
  sortOrder: number;
};

export type HandoverPhotoRow = {
  id: string;
  url: string;
  caption: string | null;
  createdAt: string;
};

export type HandoverActivityRow = {
  id: string;
  message: string;
  byUser: string | null;
  at: string;
};

export type HandoverAccessoryRow = {
  id: string;
  itemCode: string;
  itemName: string;
  qty: number;
  rate: number;
  amount: number;
};

export type HandoverRead = {
  id: string;
  name: string;
  status: HandoverStatus;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  paymentStatus: PaymentStatus;
  paymentMode: string | null;
  amountReceived: number;
  customerSigned: boolean;
  customerSignedName: string | null;
  customerSignedAt: string | null;
  staffSignedBy: string | null;
  completedAt: string | null;
  remarks: string | null;
  createdAt: string;
  // vehicle commercial context
  vehicleStatus: string;
  sellingRate: number;
  accessoriesTotal: number;
  accessories: HandoverAccessoryRow[];
  // KPIs
  itemsDone: number;
  itemsTotal: number;
  progress: number;
  items: HandoverChecklistRow[];
  photos: HandoverPhotoRow[];
  events: HandoverActivityRow[];
};
