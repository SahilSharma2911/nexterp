// CRM support-ticket rules (pure — no DB). A ticket is raised against a
// customer — before the sale, during booking / delivery, after delivery or at
// service — optionally about a booking, vehicle or job card. It gets two SLAs
// from its priority (first response + resolution) and moves
//   OPEN → IN_PROGRESS → RESOLVED → CLOSED   (REOPENED if the fix didn't hold)
// with WAITING_CUSTOMER / WAITING_INTERNAL in between, which pause the clock.
// (Stored as CrmComplaint; "complaint" names are kept for compatibility.)

// ── Ticket type & stage ─────────────────────────────────────────────────────
export const TICKET_TYPES = ["COMPLAINT", "QUERY", "REQUEST"] as const;
export const TICKET_TYPE_LABELS: Record<string, string> = {
  COMPLAINT: "Complaint", QUERY: "Query", REQUEST: "Request",
};

export const TICKET_STAGES = ["PRE_SALE", "BOOKING", "DELIVERY", "POST_DELIVERY", "SERVICE"] as const;
export type TicketStage = (typeof TICKET_STAGES)[number];
export const TICKET_STAGE_LABELS: Record<string, string> = {
  PRE_SALE: "Before purchase",
  BOOKING: "After booking",
  DELIVERY: "At delivery",
  POST_DELIVERY: "After delivery",
  SERVICE: "Service visit",
};

// ── Categories (offered per stage; every code stays valid on any ticket) ────
export const COMPLAINT_CATEGORY_LABELS: Record<string, string> = {
  PRODUCT_INFO: "Product / price information",
  TEST_DRIVE: "Test drive",
  BOOKING_PAYMENT: "Booking & payment",
  FINANCE: "Finance / loan",
  DOCUMENTS: "Documents, KYC & RTO",
  DELIVERY_DELAY: "Delivery delay",
  PDI_DEFECT: "Vehicle condition at delivery",
  ACCESSORIES: "Accessories",
  PRODUCT: "Vehicle / product",
  BATTERY: "Battery & range",
  CHARGING: "Charging",
  SOFTWARE: "App & software",
  WARRANTY: "Warranty",
  SERVICE: "Service & repair",
  SPARES: "Spare parts",
  DELIVERY: "Delivery",
  DEALER: "Dealer behaviour",
  BILLING: "Billing & payment",
  OTHER: "Other",
};
export const COMPLAINT_CATEGORIES = Object.keys(COMPLAINT_CATEGORY_LABELS) as [string, ...string[]];

export const STAGE_CATEGORIES: Record<TicketStage, string[]> = {
  PRE_SALE: ["PRODUCT_INFO", "TEST_DRIVE", "DEALER", "OTHER"],
  BOOKING: ["BOOKING_PAYMENT", "FINANCE", "DOCUMENTS", "DELIVERY_DELAY", "DEALER", "OTHER"],
  DELIVERY: ["PDI_DEFECT", "DOCUMENTS", "ACCESSORIES", "DELIVERY_DELAY", "BILLING", "DEALER", "OTHER"],
  POST_DELIVERY: ["PRODUCT", "BATTERY", "CHARGING", "SOFTWARE", "WARRANTY", "DOCUMENTS", "BILLING", "DEALER", "OTHER"],
  SERVICE: ["SERVICE", "SPARES", "WARRANTY", "BILLING", "DEALER", "OTHER"],
};

/**
 * Which stage a new ticket belongs to, from what it is about (most specific
 * first): a job card → service; a booking → its delivery state; otherwise the
 * customer's furthest point in the journey.
 */
export function deriveStage(x: {
  hasJobCard?: boolean;
  booking?: { status: string; readyForHandover?: boolean } | null;
  vehicleDelivered?: boolean;
  customerHasDelivery?: boolean;
  customerHasBooking?: boolean;
}): TicketStage {
  if (x.hasJobCard) return "SERVICE";
  if (x.booking) {
    if (x.booking.status === "COMPLETED") return "POST_DELIVERY";
    return x.booking.readyForHandover ? "DELIVERY" : "BOOKING";
  }
  if (x.vehicleDelivered || x.customerHasDelivery) return "POST_DELIVERY";
  if (x.customerHasBooking) return "BOOKING";
  return "PRE_SALE";
}

export const COMPLAINT_CHANNELS = ["CALL", "WALK_IN", "WHATSAPP", "EMAIL", "WEBSITE", "OTHER"] as const;
export const COMPLAINT_CHANNEL_LABELS: Record<string, string> = {
  CALL: "Phone call", WALK_IN: "Walk-in", WHATSAPP: "WhatsApp", EMAIL: "Email", WEBSITE: "Website / app", OTHER: "Other",
};
export const COMPLAINT_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const COMPLAINT_PRIORITY_LABELS: Record<string, string> = {
  LOW: "Low", MEDIUM: "Medium", HIGH: "High", CRITICAL: "Critical",
};
export const COMPLAINT_STATUSES = [
  "OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "WAITING_INTERNAL", "RESOLVED", "CLOSED", "REOPENED",
] as const;
export const COMPLAINT_STATUS_LABELS: Record<string, string> = {
  OPEN: "Open", IN_PROGRESS: "In progress", WAITING_CUSTOMER: "Waiting on customer",
  WAITING_INTERNAL: "Waiting on parts / OEM", RESOLVED: "Resolved", CLOSED: "Closed", REOPENED: "Reopened",
};

// ── SLAs ────────────────────────────────────────────────────────────────────
/** Hours to resolve, by priority. */
export const SLA_HOURS: Record<string, number> = { CRITICAL: 24, HIGH: 48, MEDIUM: 72, LOW: 120 };
/** Hours to first respond (pick up / reply), by priority. */
export const FIRST_RESPONSE_HOURS: Record<string, number> = { CRITICAL: 2, HIGH: 4, MEDIUM: 8, LOW: 24 };

export function slaDue(priority: string, from: Date = new Date()): Date {
  return new Date(from.getTime() + (SLA_HOURS[priority] ?? SLA_HOURS.MEDIUM) * 3600_000);
}
export function firstResponseDue(priority: string, from: Date = new Date()): Date {
  return new Date(from.getTime() + (FIRST_RESPONSE_HOURS[priority] ?? FIRST_RESPONSE_HOURS.MEDIUM) * 3600_000);
}

const WAITING = new Set(["WAITING_CUSTOMER", "WAITING_INTERNAL"]);
export const isWaiting = (status: string) => WAITING.has(status);

const LIVE = new Set(["OPEN", "IN_PROGRESS", "REOPENED", "WAITING_CUSTOMER", "WAITING_INTERNAL"]);
export const isLive = (status: string) => LIVE.has(status);

/** Past its resolution SLA — never while waiting (the clock is paused). */
export function isOverdue(c: { status: string; dueAt: Date | string | null }, now: Date = new Date()): boolean {
  return isLive(c.status) && !isWaiting(c.status) && !!c.dueAt && new Date(c.dueAt).getTime() < now.getTime();
}

/** No one has picked it up within the first-response SLA. */
export function isFirstResponseOverdue(
  c: { status: string; firstResponseAt: Date | string | null; firstResponseDueAt: Date | string | null },
  now: Date = new Date(),
): boolean {
  return isLive(c.status) && !c.firstResponseAt && !!c.firstResponseDueAt && new Date(c.firstResponseDueAt).getTime() < now.getTime();
}

/** Resolution due date once a paused ticket resumes: pushed out by the time spent waiting. */
export function resumeDue(dueAt: Date | null, pausedAt: Date | null, now: Date = new Date()): Date | null {
  if (!dueAt || !pausedAt) return dueAt;
  return new Date(dueAt.getTime() + Math.max(0, now.getTime() - pausedAt.getTime()));
}

// ── Status flow ─────────────────────────────────────────────────────────────
const FLOW: Record<string, string[]> = {
  OPEN: ["IN_PROGRESS", "WAITING_CUSTOMER", "WAITING_INTERNAL", "RESOLVED"],
  IN_PROGRESS: ["WAITING_CUSTOMER", "WAITING_INTERNAL", "RESOLVED"],
  WAITING_CUSTOMER: ["IN_PROGRESS", "WAITING_INTERNAL", "RESOLVED"],
  WAITING_INTERNAL: ["IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED"],
  REOPENED: ["IN_PROGRESS", "WAITING_CUSTOMER", "WAITING_INTERNAL", "RESOLVED"],
  RESOLVED: ["CLOSED", "REOPENED"],
  CLOSED: ["REOPENED"],
};

/** Statuses a ticket can move to next (for the UI). */
export const nextStatuses = (from: string) => FLOW[from] ?? [];

/** Why a status change is not allowed (null = allowed). */
export function complaintStatusError(
  from: string,
  to: string,
  v: { resolution?: string | null; reason?: string | null; waitingOn?: string | null; rating?: number | null; canClose: boolean },
): string | null {
  if (!(COMPLAINT_STATUSES as readonly string[]).includes(to)) return "Pick a valid ticket status.";
  if (from === to) return null;
  if (!FLOW[from]?.includes(to))
    return `A ${COMPLAINT_STATUS_LABELS[from].toLowerCase()} ticket can't move to ${COMPLAINT_STATUS_LABELS[to].toLowerCase()}.`;
  if (isWaiting(to) && !v.waitingOn?.trim()) return "Say what the ticket is waiting for.";
  if (to === "RESOLVED" && !v.resolution?.trim()) return "Describe how the ticket was resolved.";
  if (to === "CLOSED" && !v.canClose) return "Only a dealer owner / manager or the central team can close a ticket.";
  if (to === "CLOSED" && v.rating != null && !(Number.isInteger(v.rating) && v.rating >= 1 && v.rating <= 5))
    return "Customer rating must be 1 to 5.";
  if (to === "REOPENED" && !v.reason?.trim()) return "Give a reason for reopening the ticket.";
  return null;
}

// ── Customer-facing topics (public support form) ────────────────────────────
// Customers pick a plain-language topic; it maps to a stage + category. A null
// stage means "work it out from the customer's journey".
export const CUSTOMER_TOPICS = [
  { key: "PRODUCT_INFO", label: "A question before buying", stage: "PRE_SALE", category: "PRODUCT_INFO", type: "QUERY" },
  { key: "BOOKING_PAYMENT", label: "My booking or payment", stage: "BOOKING", category: "BOOKING_PAYMENT", type: "COMPLAINT" },
  { key: "FINANCE", label: "Loan / finance", stage: "BOOKING", category: "FINANCE", type: "COMPLAINT" },
  { key: "DOCUMENTS", label: "Documents, RC or registration", stage: null, category: "DOCUMENTS", type: "REQUEST" },
  { key: "DELIVERY", label: "Delivery date or handover", stage: "DELIVERY", category: "DELIVERY_DELAY", type: "COMPLAINT" },
  { key: "VEHICLE", label: "A problem with my vehicle", stage: "POST_DELIVERY", category: "PRODUCT", type: "COMPLAINT" },
  { key: "BATTERY", label: "Battery or range", stage: "POST_DELIVERY", category: "BATTERY", type: "COMPLAINT" },
  { key: "CHARGING", label: "Charging or charger", stage: "POST_DELIVERY", category: "CHARGING", type: "COMPLAINT" },
  { key: "APP", label: "App or software", stage: "POST_DELIVERY", category: "SOFTWARE", type: "COMPLAINT" },
  { key: "SERVICE", label: "Service or repair visit", stage: "SERVICE", category: "SERVICE", type: "COMPLAINT" },
  { key: "DEALER", label: "Dealer or staff experience", stage: null, category: "DEALER", type: "COMPLAINT" },
  { key: "OTHER", label: "Something else", stage: null, category: "OTHER", type: "QUERY" },
] as const;
export type CustomerTopicKey = (typeof CUSTOMER_TOPICS)[number]["key"];
export const CUSTOMER_TOPIC_KEYS = CUSTOMER_TOPICS.map((t) => t.key) as [CustomerTopicKey, ...CustomerTopicKey[]];

/** What a customer sees for each status on the track-your-ticket page. */
export const CUSTOMER_STATUS_LABELS: Record<string, string> = {
  OPEN: "Received", IN_PROGRESS: "Our team is working on it", REOPENED: "Reopened — we're on it again",
  WAITING_CUSTOMER: "We need something from you", WAITING_INTERNAL: "Waiting for parts / manufacturer",
  RESOLVED: "Resolved", CLOSED: "Closed",
};
