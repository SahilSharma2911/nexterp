import { z } from "zod";

// The 5 stock-trade purposes (the manager's "all in allocation"). Client-safe
// (no server imports) so both the form and the service can share these.
export const TRADE_PURPOSES = [
  "ALLOCATE_DEALER",
  "SELL_DEALER",
  "SELL_CUSTOMER",
  "WARRANTY_ISSUE",
  "DEALER_RETURN",
] as const;
export type TradePurpose = (typeof TRADE_PURPOSES)[number];

// What each purpose asks for, and a one-line description for the tiles.
export const PURPOSE_META: Record<
  TradePurpose,
  { label: string; blurb: string; party: "dealer" | "customer"; charged: boolean; icon: string }
> = {
  ALLOCATE_DEALER: {
    label: "Allocate to dealer",
    blurb: "Transfer stock into a dealer's warehouse — no charge.",
    party: "dealer", charged: false, icon: "share",
  },
  SELL_DEALER: {
    label: "Sell to dealer",
    blurb: "Transfer to a dealer and charge them (rate captured).",
    party: "dealer", charged: true, icon: "cart",
  },
  SELL_CUSTOMER: {
    label: "Sell to customer",
    blurb: "Direct sale to a walk-in customer — delivery note + invoice.",
    party: "customer", charged: true, icon: "cart",
  },
  WARRANTY_ISSUE: {
    label: "Warranty issue",
    blurb: "Issue a part free under warranty service.",
    party: "customer", charged: false, icon: "shield",
  },
  DEALER_RETURN: {
    label: "Dealer return",
    blurb: "Bring stock back from a dealer's warehouse.",
    party: "dealer", charged: false, icon: "undo",
  },
};

export const allocationTradeSchema = z.object({
  purpose: z.enum(TRADE_PURPOSES),
  dealerWarehouseId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  warrantyClaimId: z.string().optional().nullable(),
  reference: z.string().trim().optional().nullable(),
  remarks: z.string().trim().optional().nullable(),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1, "Select an item"),
        qty: z.number().positive("Qty must be > 0"),
        rate: z.number().optional().nullable(),
      }),
    )
    .min(1, "Add at least one item"),
});

export type AllocationTradeValues = z.infer<typeof allocationTradeSchema>;
