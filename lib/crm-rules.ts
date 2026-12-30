// CRM business rules — pure, no DB, unit-tested (tests/crm-rules.test.ts).

// ── Lead pipeline ───────────────────────────────────────────────────────────
// Order of the forward journey; LOST / ON_HOLD sit outside it.
const LEAD_RANK: Record<string, number> = {
  NEW: 0,
  ASSIGNED: 1,
  ACCEPTED: 2,
  CONTACT_PENDING: 3,
  CONTACTED: 4,
  INTERESTED: 5,
  TEST_DRIVE_SCHEDULED: 6,
  TEST_DRIVE_COMPLETED: 7,
  QUOTATION_SHARED: 8,
  NEGOTIATION: 9,
  BOOKING_INITIATED: 10,
  CONVERTED: 11,
};

/** Statuses only the system sets (routing, acceptance, delivery). */
const SYSTEM_LEAD_STATUSES = new Set(["NEW", "ASSIGNED", "ACCEPTED", "CONVERTED"]);

/** Can a user manually move a lead from `from` to `to`? Returns an error or null. */
export function leadStatusError(from: string, to: string): string | null {
  if (from === to) return null;
  if (from === "CONVERTED") return "A converted lead can't change status.";
  if (SYSTEM_LEAD_STATUSES.has(to))
    return to === "CONVERTED"
      ? "A lead converts automatically when its booking is delivered."
      : "That status is set by routing / dealer acceptance.";
  if (from === "LOST" && to !== "CONTACT_PENDING" && to !== "ON_HOLD")
    return "Re-open a lost lead to Contact pending or On hold first.";
  return null;
}

/**
 * Move a lead forward because something happened (test drive, quotation,
 * booking). Never moves it backwards and never touches a converted / lost lead.
 * Returns the new status, or null for "leave it".
 */
export function advanceLead(current: string, target: string): string | null {
  if (current === "CONVERTED" || current === "LOST") return null;
  const c = LEAD_RANK[current] ?? -1; // ON_HOLD resumes forward
  const t = LEAD_RANK[target];
  if (t === undefined || t <= c) return null;
  return target;
}

// ── Quotations ──────────────────────────────────────────────────────────────
export const QUOTE_FLOW: Record<string, string[]> = {
  DRAFT: ["PENDING_APPROVAL", "SHARED", "EXPIRED"],
  PENDING_APPROVAL: ["APPROVED", "REJECTED"],
  APPROVED: ["SHARED", "EXPIRED"],
  SHARED: ["ACCEPTED", "REJECTED", "EXPIRED", "REVISED"],
  ACCEPTED: ["REVISED"],
  REJECTED: [],
  EXPIRED: [],
  REVISED: [],
};

export function quoteStatusError(
  from: string,
  to: string,
  ctx: { needsApproval: boolean; canApprove: boolean },
): string | null {
  if (from === to) return null;
  if (!(QUOTE_FLOW[from] ?? []).includes(to))
    return `A ${from.toLowerCase().replace(/_/g, " ")} quotation can't be set to ${to.toLowerCase().replace(/_/g, " ")}.`;
  if (from === "DRAFT" && to === "SHARED" && ctx.needsApproval)
    return "The discount is above the allowed limit — send it for approval first.";
  if (from === "PENDING_APPROVAL" && !ctx.canApprove)
    return "Only a dealer owner / manager or the central team can approve discounts.";
  return null;
}

/** Quotations a booking may be raised from. */
export const BOOKABLE_QUOTE = new Set(["APPROVED", "SHARED", "ACCEPTED"]);

export function quoteTotals(v: {
  basePrice: number;
  discount: number;
  additionalCharges: number;
  maxDiscount: number | null; // null = no price-master limit known
}) {
  const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  if (v.discount > v.basePrice) throw new Error("Discount can't exceed the base price");
  return {
    total: round2(v.basePrice - v.discount + v.additionalCharges),
    needsApproval: v.maxDiscount !== null ? v.discount > v.maxDiscount + 1e-9 : v.discount > 0,
  };
}

// ── Bookings ────────────────────────────────────────────────────────────────
export const BOOKING_FLOW: Record<string, string[]> = {
  DRAFT: ["INITIATED", "CANCELLED"],
  INITIATED: ["PENDING_PAYMENT", "CONFIRMED", "ON_HOLD", "CANCELLED"],
  PENDING_PAYMENT: ["CONFIRMED", "ON_HOLD", "CANCELLED"],
  CONFIRMED: ["UNDER_PROCESSING", "ON_HOLD", "CANCELLED"],
  UNDER_PROCESSING: ["ON_HOLD", "CANCELLED"],
  ON_HOLD: ["INITIATED", "PENDING_PAYMENT", "CONFIRMED", "UNDER_PROCESSING", "CANCELLED"],
  CANCELLED: [],
  COMPLETED: [],
};
export const OPEN_BOOKING = new Set(["DRAFT", "INITIATED", "PENDING_PAYMENT", "CONFIRMED", "UNDER_PROCESSING", "ON_HOLD"]);

export function bookingStatusError(from: string, to: string): string | null {
  if (from === to) return null;
  if (to === "COMPLETED")
    return "A booking completes automatically when the vehicle is delivered.";
  if (!(BOOKING_FLOW[from] ?? []).includes(to))
    return `A ${from.toLowerCase().replace(/_/g, " ")} booking can't be set to ${to.toLowerCase().replace(/_/g, " ")}.`;
  return null;
}

// ── Test drives ─────────────────────────────────────────────────────────────
export const TD_FLOW: Record<string, string[]> = {
  REQUESTED: ["SCHEDULED", "CONFIRMED", "CANCELLED"],
  SCHEDULED: ["CONFIRMED", "COMPLETED", "CANCELLED", "RESCHEDULED", "NO_SHOW"],
  CONFIRMED: ["COMPLETED", "CANCELLED", "RESCHEDULED", "NO_SHOW"],
  RESCHEDULED: ["CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: ["RESCHEDULED"],
};

export function testDriveStatusError(
  from: string,
  to: string,
  v: { feedback?: string | null; satisfaction?: number | null; newTime?: string | null },
): string | null {
  if (from === to) return null;
  if (!(TD_FLOW[from] ?? []).includes(to))
    return `A ${from.toLowerCase().replace(/_/g, " ")} test drive can't be set to ${to.toLowerCase().replace(/_/g, " ")}.`;
  if (to === "COMPLETED" && (!v.feedback?.trim() || !v.satisfaction))
    return "Record the customer's feedback and satisfaction to complete the test drive.";
  if (to === "RESCHEDULED" && !v.newTime) return "Pick the new date and time.";
  return null;
}

export const TEST_DRIVE_SLOT_MIN = 60;

/** Do two [start, end) slots overlap? */
export function slotsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart < bEnd && bStart < aEnd;
}

// ── Customers ───────────────────────────────────────────────────────────────
/** One canonical form per Indian mobile: "+91 98765-43210" → "9876543210". */
export function normalizeMobile(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length > 10 && (digits.startsWith("91") || digits.startsWith("0")))
    return digits.slice(-10);
  return digits;
}

// ── Routing ─────────────────────────────────────────────────────────────────
export type RoutingCandidate = {
  dealerId: string;
  dealer: string;
  isPrimary: boolean;
  routingPriority: number;
  openLeads: number;
  leadCapacity: number | null;
  authorizedModels: string | null; // comma list; empty = all models
};

export function isAuthorizedFor(c: RoutingCandidate, model: string | null | undefined) {
  const list = (c.authorizedModels ?? "")
    .split(",")
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean);
  if (!list.length || !model?.trim()) return true;
  const m = model.trim().toLowerCase();
  return list.some((a) => m.includes(a) || a.includes(m));
}

/**
 * Pick the dealer for a lead (PRD §9.4): only dealers authorised for the model
 * and with spare capacity; prefer the customer's existing dealer, then the
 * PIN's primary dealer, then higher routing priority, then the lightest load.
 */
export function pickDealer(
  candidates: RoutingCandidate[],
  opts: { model?: string | null; existingDealerId?: string | null; exclude?: string[] } = {},
): RoutingCandidate | null {
  const eligible = candidates.filter(
    (c) =>
      !(opts.exclude ?? []).includes(c.dealerId) &&
      isAuthorizedFor(c, opts.model) &&
      (c.leadCapacity == null || c.openLeads < c.leadCapacity),
  );
  if (!eligible.length) return null;
  const existing = eligible.find((c) => c.dealerId === opts.existingDealerId);
  if (existing) return existing;
  const load = (c: RoutingCandidate) => (c.leadCapacity ? c.openLeads / c.leadCapacity : c.openLeads / 1000);
  return [...eligible].sort(
    (a, b) =>
      Number(b.isPrimary) - Number(a.isPrimary) ||
      b.routingPriority - a.routingPriority ||
      load(a) - load(b),
  )[0];
}

/** Hours a dealer has to accept a routed lead before it times out. */
export const ACCEPTANCE_SLA_HOURS = 24;

// ── Fulfilment ──────────────────────────────────────────────────────────────
/** PDI outcome as the CRM shows it: only a signed-off / passed PDI counts. */
export function pdiState(status: string | null | undefined): "done" | "blocked" | "pending" | "na" {
  if (!status) return "na";
  if (status === "SIGNED_OFF" || status === "PASSED") return "done";
  if (status === "FAILED") return "blocked";
  if (status === "CANCELLED") return "na";
  return "pending";
}

/**
 * Contact details a customer must have before a booking (they carry through
 * to delivery and warranty registration). Returns the missing ones, by label.
 */
export function missingCustomerDetails(c: { name?: string | null; mobile?: string | null; email?: string | null; pinCode?: string | null }): string[] {
  const missing: string[] = [];
  if (!c.name?.trim()) missing.push("name");
  if (normalizeMobile(c.mobile ?? "").length < 10) missing.push("mobile number");
  if (!c.email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())) missing.push("email");
  if (!/^\d{6}$/.test(c.pinCode?.trim() ?? "")) missing.push("PIN code");
  return missing;
}
