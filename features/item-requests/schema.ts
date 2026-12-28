import { z } from "zod";
import type { Channel, Priority, Usage } from "./logic";

export type ItemRequestChannel = Channel;
export type ItemRequestPriority = Priority;
export type ItemRequestUsage = Usage;
export type ItemRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "PARTIALLY_APPROVED"
  | "REJECTED"
  | "FULFILLED"
  | "CANCELLED";

export const CHANNELS = [
  "MANUFACTURING",
  "DEALER",
  "DISTRIBUTOR",
  "INDEPENDENT_CUSTOMER",
  "INTERNAL",
] as const;
export const CHANNEL_LABELS: Record<ItemRequestChannel, string> = {
  MANUFACTURING: "Manufacturing",
  DEALER: "Dealer",
  DISTRIBUTOR: "Distributor",
  INDEPENDENT_CUSTOMER: "Independent customer",
  INTERNAL: "Internal use",
};

export const USAGES = ["FOR_SALE", "WARRANTY_SERVICE", "REJECT"] as const;
export const USAGE_LABELS: Record<ItemRequestUsage, string> = {
  FOR_SALE: "For sale — customer pays",
  WARRANTY_SERVICE: "Warranty service — no charge",
  REJECT: "Reject — scrap / write-off",
};
// Short chip labels for tables / badges.
export const USAGE_SHORT: Record<ItemRequestUsage, string> = {
  FOR_SALE: "For sale",
  WARRANTY_SERVICE: "Warranty",
  REJECT: "Reject",
};

export const PRIORITIES = ["URGENT", "HIGH", "NORMAL", "LOW"] as const;
export const PRIORITY_LABELS: Record<ItemRequestPriority, string> = {
  URGENT: "Urgent",
  HIGH: "High",
  NORMAL: "Normal",
  LOW: "Low",
};

export const STATUS_LABELS: Record<ItemRequestStatus, string> = {
  PENDING: "Pending approval",
  APPROVED: "Approved · reserved",
  PARTIALLY_APPROVED: "Partly approved",
  REJECTED: "Rejected",
  FULFILLED: "Fulfilled",
  CANCELLED: "Cancelled",
};

export const itemRequestFormSchema = z
  .object({
    channel: z.enum(CHANNELS),
    priority: z.enum(PRIORITIES),
    requiredBy: z.string().optional().nullable(),
    sourceWarehouseId: z.string().min(1, "Select the warehouse to supply from"),
    targetWarehouseId: z.string().optional().nullable(),
    dealerId: z.string().optional().nullable(),
    customerId: z.string().optional().nullable(),
    referenceNo: z.string().trim().optional(),
    usage: z.enum(USAGES).optional().nullable(),
    warrantyClaimId: z.string().optional().nullable(),
    purpose: z.string().trim().optional(),
    remarks: z.string().trim().optional(),
    lines: z
      .array(
        z.object({
          itemId: z.string().min(1, "Select an item"),
          qty: z.number().positive("Qty must be > 0"),
        }),
      )
      .min(1, "Add at least one item"),
  })
  .superRefine((v, ctx) => {
    if ((v.channel === "DEALER" || v.channel === "DISTRIBUTOR") && !v.dealerId)
      ctx.addIssue({ code: "custom", message: "Select the dealer / distributor", path: ["dealerId"] });
    // One line per item — the qty of a repeated item belongs on its first line.
    const seen = new Set<string>();
    v.lines.forEach((l, i) => {
      if (!l.itemId) return;
      if (seen.has(l.itemId))
        ctx.addIssue({
          code: "custom",
          message: "This item is already on the request — change its qty instead",
          path: ["lines", i, "itemId"],
        });
      seen.add(l.itemId);
    });
  });

export type ItemRequestFormValues = z.infer<typeof itemRequestFormSchema>;

export const emptyItemRequest: ItemRequestFormValues = {
  channel: "DEALER",
  priority: "NORMAL",
  requiredBy: "",
  sourceWarehouseId: "",
  targetWarehouseId: "",
  dealerId: "",
  customerId: "",
  referenceNo: "",
  usage: null,
  warrantyClaimId: null,
  purpose: "",
  remarks: "",
  lines: [{ itemId: "", qty: 1 }],
};

export const itemRequestDecisionSchema = z.object({
  lines: z
    .array(z.object({ lineId: z.string(), qty: z.number().min(0) }))
    .optional(),
  note: z.string().trim().optional(),
});
export type ItemRequestDecision = z.infer<typeof itemRequestDecisionSchema>;

export type ItemRequestLine = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  requestedQty: number;
  approvedQty: number;
  fulfilledQty: number;
  available: number; // live, in the source warehouse
  reserved: boolean;
};

export type ItemRequest = {
  id: string;
  name: string;
  channel: ItemRequestChannel;
  status: ItemRequestStatus;
  priority: ItemRequestPriority;
  requiredBy: string | null;
  sourceWarehouseId: string;
  sourceWarehouse: string;
  targetWarehouseId: string | null;
  targetWarehouse: string | null;
  dealerId: string | null;
  customerId: string | null;
  party: string | null;
  referenceNo: string | null;
  usage: ItemRequestUsage | null;
  warrantyClaimId: string | null;
  purpose: string | null;
  remarks: string | null;
  requestedBy: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  rejectionReason: string | null;
  approvalNote: string | null;
  fulfilledAt: string | null;
  fulfilmentEntryNo: string | null;
  receivedAt: string | null;
  receiptNote: string | null;
  createdAt: string;
  lines: ItemRequestLine[];
};

export type ItemRequestListItem = {
  id: string;
  name: string;
  channel: ItemRequestChannel;
  status: ItemRequestStatus;
  priority: ItemRequestPriority;
  usage: ItemRequestUsage | null;
  requiredBy: string | null;
  party: string | null;
  sourceWarehouse: string;
  lineCount: number;
  requestedQty: number;
  approvedQty: number;
  purpose: string | null;
  receivedAt: string | null;
  createdAt: string;
};

export type ItemRequestAnalytics = {
  pending: number;
  urgentPending: number;
  awaitingFulfilment: number;
  shortageQty: number; // approved short of requested
  byChannel: {
    channel: ItemRequestChannel;
    requests: number;
    requested: number;
    allotted: number;
    fulfilled: number;
  }[];
};
