// Purpose tiles for raising a request — the mirror of the Allocate & Sell
// purposes, phrased from the "someone is asking" side. Each maps to the
// ItemRequest channel + usage underneath, so the backend is unchanged.
export const REQUEST_PURPOSES = [
  "DEALER_ORDER",
  "CUSTOMER_SALE",
  "WARRANTY_REQUEST",
  "PRODUCTION",
] as const;
export type RequestPurpose = (typeof REQUEST_PURPOSES)[number];

export const REQUEST_PURPOSE_META: Record<
  RequestPurpose,
  {
    label: string;
    blurb: string;
    party: "dealer" | "customer" | "none";
    channel: "DEALER" | "INDEPENDENT_CUSTOMER" | "MANUFACTURING";
    usage: "FOR_SALE" | "WARRANTY_SERVICE" | null;
  }
> = {
  DEALER_ORDER: {
    label: "Dealer order",
    blurb: "A dealer / distributor is requesting stock to restock.",
    party: "dealer",
    channel: "DEALER",
    usage: null,
  },
  CUSTOMER_SALE: {
    label: "Customer sale",
    blurb: "Stock requested for a walk-in customer sale.",
    party: "customer",
    channel: "INDEPENDENT_CUSTOMER",
    usage: "FOR_SALE",
  },
  WARRANTY_REQUEST: {
    label: "Warranty service",
    blurb: "Parts requested free under warranty.",
    party: "customer",
    channel: "INDEPENDENT_CUSTOMER",
    usage: "WARRANTY_SERVICE",
  },
  PRODUCTION: {
    label: "For production",
    blurb: "Materials requested for a work order / manufacturing.",
    party: "none",
    channel: "MANUFACTURING",
    usage: null,
  },
};
