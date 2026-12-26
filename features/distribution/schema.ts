import { z } from "zod";

// Types are erased at build (`import type`), so pulling them from the server
// services doesn't bundle Prisma into the client.
export type {
  DealerAllocationRow,
  DealerDistributionOverview,
  DealerOverviewRecent,
} from "@/lib/services/dealer-stock";
export type {
  DealerReturnRow,
  DealerReturnDetail,
} from "@/lib/services/dealer-returns";

// Mirrors the server lists (kept client-side so the form never imports a
// server module). A dealer return can be excess/unused or wrong-item (good
// stock goes back to the home warehouse) or damaged/replacement (written off,
// and optionally replaced with a fresh unit).
export const RETURN_REASONS = [
  "Excess / unused",
  "Damaged / defective",
  "Wrong item",
  "Replacement needed",
] as const;

export const WRITE_OFF_REASONS: readonly string[] = [
  "Damaged / defective",
  "Replacement needed",
];

export const isWriteOffReason = (reason: string) =>
  WRITE_OFF_REASONS.includes(reason.trim());

export const dealerReturnFormSchema = z.object({
  dealerWarehouseId: z.string().min(1, "Pick a dealer store"),
  reason: z.string().min(1, "Pick a reason"),
  remarks: z.string().optional().nullable(),
  lines: z
    .array(
      z.object({
        itemId: z.string().min(1, "Pick an item"),
        qty: z.number().positive("Qty must be greater than 0"),
      }),
    )
    .min(1, "Add at least one item"),
});

export type DealerReturnFormValues = z.infer<typeof dealerReturnFormSchema>;
