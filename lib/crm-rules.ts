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
  // History the score-based routing reads (absent = no history yet → a neutral score).
  /** Leads → bookings over the last 90 days, 0–1; null = too few leads to judge. */
  conversion?: number | null;
  /** Average hours to accept a routed lead over the last 90 days; null = no history. */
  avgAcceptHours?: number | null;
  /** Leads of THIS PIN routed to the dealer in the last 7 days. */
  recentPinLeads?: number;
  /** When the dealer was last routed a lead (any PIN) — the tie-break. */
  lastLeadAt?: Date | null;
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

// ── Score-based routing ────────────────────────────────────────────────────
// When several dealers serve a PIN, each eligible dealer is scored out of 100
// and the highest wins — instead of the primary dealer taking every lead.

export type RoutingWeights = { capacity: number; conversion: number; speed: number; fairShare: number; primary: number };
export const DEFAULT_ROUTING_WEIGHTS: RoutingWeights = { capacity: 30, conversion: 25, speed: 20, fairShare: 15, primary: 10 };
export const DEFAULT_FAIR_CAP_PCT = 60;
/** Conversion at or above this rate earns the full conversion points. */
const FULL_CONVERSION = 0.3;
/** Capacity assumed for a dealer with no lead capacity set. */
const OPEN_CAPACITY = 50;
/** Below this many leads of a PIN in the window, the fair-share cap doesn't apply. */
const FAIR_CAP_MIN_LEADS = 5;

export type ScoredDealer = {
  candidate: RoutingCandidate;
  score: number;
  parts: { capacity: number; conversion: number; speed: number; fairShare: number; primary: number };
  /** Already had more than the cap's share of this PIN's recent leads. */
  overCap: boolean;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Every eligible dealer with its score, best first (the first one gets the lead). */
export function scoreDealers(
  candidates: RoutingCandidate[],
  opts: { model?: string | null; exclude?: string[]; weights?: RoutingWeights; fairCapPct?: number } = {},
): ScoredDealer[] {
  const w = opts.weights ?? DEFAULT_ROUTING_WEIGHTS;
  const eligible = candidates.filter(
    (c) =>
      !(opts.exclude ?? []).includes(c.dealerId) &&
      isAuthorizedFor(c, opts.model) &&
      (c.leadCapacity == null || c.openLeads < c.leadCapacity),
  );
  const recent = (c: RoutingCandidate) => c.recentPinLeads ?? 0;
  const mostRecent = Math.max(0, ...eligible.map(recent));
  const pinTotal = eligible.reduce((t, c) => t + recent(c), 0);
  const capPct = opts.fairCapPct ?? DEFAULT_FAIR_CAP_PCT;

  const scored = eligible.map((c): ScoredDealer => {
    const room = 1 - Math.min(c.openLeads / (c.leadCapacity || OPEN_CAPACITY), 1);
    // No history → half marks, so a new dealer is neither favoured nor shut out.
    const conv = c.conversion == null ? 0.5 : Math.min(c.conversion / FULL_CONVERSION, 1);
    const speed = c.avgAcceptHours == null ? 0.5 : Math.max(0, 1 - c.avgAcceptHours / ACCEPTANCE_SLA_HOURS);
    const fair = mostRecent ? 1 - recent(c) / mostRecent : 1;
    const parts = {
      capacity: round1(w.capacity * room),
      conversion: round1(w.conversion * conv),
      speed: round1(w.speed * speed),
      fairShare: round1(w.fairShare * fair),
      primary: c.isPrimary ? w.primary : 0,
    };
    const score = Math.round(parts.capacity + parts.conversion + parts.speed + parts.fairShare + parts.primary);
    const overCap = pinTotal >= FAIR_CAP_MIN_LEADS && (recent(c) / pinTotal) * 100 > capPct;
    return { candidate: c, score, parts, overCap };
  });
  const waited = (c: RoutingCandidate) => c.lastLeadAt?.getTime() ?? 0;
  return scored.sort(
    (a, b) =>
      // A dealer over its fair share only gets the lead when no one else can take it.
      Number(a.overCap) - Number(b.overCap) ||
      b.score - a.score ||
      b.candidate.routingPriority - a.candidate.routingPriority ||
      waited(a.candidate) - waited(b.candidate),
  );
}

/** Why the lead went where it did — kept on the assignment, readable by dealers. */
export function routingReason(ranked: ScoredDealer[]): string {
  const [win, ...rest] = ranked;
  if (!win) return "";
  const p = win.parts;
  const others = rest.slice(0, 3).map((r) => `${r.candidate.dealer} ${r.score}${r.overCap ? " (over fair share)" : ""}`);
  return `Scored ${win.score}/100 — capacity ${p.capacity}, conversion ${p.conversion}, speed ${p.speed}, fair share ${p.fairShare}, primary ${p.primary}` +
    (others.length ? `; next: ${others.join(", ")}` : "; only eligible dealer");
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
