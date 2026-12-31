import { z } from "zod";

// The stock-trade purposes (the manager's "all in allocation"). Client-safe
// (no server imports) so both the form and the service can share these.
// A dealer is an external party, so stock going to one is always a priced sale
// (no free "allocate to dealer" — only internal team transfers are free).
export const TRADE_PURPOSES = [
  "SELL_DEALER",
  "SELL_CUSTOMER",
  "WARRANTY_ISSUE",
  "DEALER_RETURN",
] as const;
export type TradePurpose = (typeof TRADE_PURPOSES)[number];

// Purpose labels that mark a request as a staff-initiated allocation/sale to a
// dealer/distributor (vs a request the dealer raised). Stored on ItemRequest.purpose
// as PURPOSE_META[p].label. Includes legacy labels so old data still classifies.
// Used to (a) show these on the Allocations tab and (b) keep them out of the
// generic Requests inbox — keep this the single source of truth for both.
export const ALLOCATION_PURPOSE_LABELS = [
  "Sell to dealer / distributor", // current (SELL_DEALER)
  "Sell to dealer", // legacy
  "Allocate to dealer", // legacy (removed free-allocate purpose)
];

// What each purpose asks for, and a one-line description for the tiles.
export const PURPOSE_META: Record<
  TradePurpose,
  { label: string; blurb: string; party: "dealer" | "customer"; charged: boolean; icon: string }
> = {
  SELL_DEALER: {
    label: "Sell to dealer / distributor",
    blurb: "Transfer stock to a dealer or distributor and charge them — rate captured, invoice raised.",
    party: "dealer", charged: true, icon: "cart",
  },
  SELL_CUSTOMER: {
    label: "Sell to customer",
    blurb: "Direct sale to a walk-in customer — delivery note + invoice.",
    party: "customer", charged: true, icon: "cart",
  },
  WARRANTY_ISSUE: {
    label: "Warranty issue",
    blurb: "Send a free replacement part to the dealer handling a warranty claim — approved, dispatched, then the dealer confirms receipt.",
    party: "dealer", charged: false, icon: "shield",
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
