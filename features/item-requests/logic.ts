// Pure rules for Item Request approval — no DB, unit-tested.

export type Channel =
  | "MANUFACTURING"
  | "DEALER"
  | "DISTRIBUTOR"
  | "INDEPENDENT_CUSTOMER"
  | "INTERNAL";
export type Priority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

// Bifurcation (MoM #11): why the stock is going out, which decides how it's
// booked on fulfilment. Null = "as per channel" (the pre-bifurcation behaviour).
export type Usage = "FOR_SALE" | "WARRANTY_SERVICE" | "REJECT";

export const PRIORITY_RANK: Record<Priority, number> = {
  LOW: 0,
  NORMAL: 1,
  HIGH: 2,
  URGENT: 3,
};

// Reservation "Reserved for" value each channel's holds are filed under, so
// reservation reports split stock by manufacturing / dealer / independent.
export const CHANNEL_RESERVATION_TYPE: Record<Channel, string> = {
  MANUFACTURING: "Work Order",
  DEALER: "Dealer Request",
  DISTRIBUTOR: "Dealer Request",
  INDEPENDENT_CUSTOMER: "Independent Customer",
  INTERNAL: "Manual",
};

export type ApprovalLineInput = {
  id: string;
  requestedQty: number;
  available: number;
  /** Qty the approver chose; undefined → as much as available. */
  approveQty?: number;
};

// Decide the approved qty per line: never more than requested or available.
export function planApproval(lines: ApprovalLineInput[]) {
  const out = lines.map((l) => {
    const want = l.approveQty ?? l.requestedQty;
    const approvedQty = Math.max(0, Math.min(want, l.requestedQty, l.available));
    return {
      id: l.id,
      approvedQty,
      shortage: Math.max(0, l.requestedQty - approvedQty),
    };
  });
  const totalApproved = out.reduce((s, l) => s + l.approvedQty, 0);
  return {
    lines: out,
    totalApproved,
    full: out.every((l) => l.shortage <= 1e-9),
  };
}
