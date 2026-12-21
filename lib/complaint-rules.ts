// CRM complaint rules (pure — no DB). A complaint is raised against a customer
// (optionally a vehicle / booking), gets an SLA from its priority, and moves
// OPEN → IN_PROGRESS → RESOLVED → CLOSED, with REOPENED if the fix didn't hold.

export const COMPLAINT_CATEGORIES = [
  "PRODUCT", "BATTERY", "CHARGING", "SERVICE", "DELIVERY", "DEALER", "BILLING", "OTHER",
] as const;
export const COMPLAINT_CATEGORY_LABELS: Record<string, string> = {
  PRODUCT: "Vehicle / product", BATTERY: "Battery & range", CHARGING: "Charging", SERVICE: "Service & repair",
  DELIVERY: "Delivery", DEALER: "Dealer behaviour", BILLING: "Billing & payment", OTHER: "Other",
};
export const COMPLAINT_CHANNELS = ["CALL", "WALK_IN", "WHATSAPP", "EMAIL", "OTHER"] as const;
export const COMPLAINT_CHANNEL_LABELS: Record<string, string> = {
  CALL: "Phone call", WALK_IN: "Walk-in", WHATSAPP: "WhatsApp", EMAIL: "Email", OTHER: "Other",
};
export const COMPLAINT_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const COMPLAINT_PRIORITY_LABELS: Record<string, string> = {
  LOW: "Low", MEDIUM: "Medium", HIGH: "High", CRITICAL: "Critical",
};
export const COMPLAINT_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED", "REOPENED"] as const;
export const COMPLAINT_STATUS_LABELS: Record<string, string> = {
  OPEN: "Open", IN_PROGRESS: "In progress", RESOLVED: "Resolved", CLOSED: "Closed", REOPENED: "Reopened",
};

/** Hours to resolve, by priority. */
export const SLA_HOURS: Record<string, number> = { CRITICAL: 24, HIGH: 48, MEDIUM: 72, LOW: 120 };

export function slaDue(priority: string, from: Date = new Date()): Date {
  return new Date(from.getTime() + (SLA_HOURS[priority] ?? SLA_HOURS.MEDIUM) * 3600_000);
}

const LIVE = new Set(["OPEN", "IN_PROGRESS", "REOPENED"]);
export const isLive = (status: string) => LIVE.has(status);

export function isOverdue(c: { status: string; dueAt: Date | string | null }, now: Date = new Date()): boolean {
  return isLive(c.status) && !!c.dueAt && new Date(c.dueAt).getTime() < now.getTime();
}

const FLOW: Record<string, string[]> = {
  OPEN: ["IN_PROGRESS", "RESOLVED"],
  IN_PROGRESS: ["RESOLVED"],
  REOPENED: ["IN_PROGRESS", "RESOLVED"],
  RESOLVED: ["CLOSED", "REOPENED"],
  CLOSED: ["REOPENED"],
};

/** Why a status change is not allowed (null = allowed). */
export function complaintStatusError(
  from: string,
  to: string,
  v: { resolution?: string | null; reason?: string | null; canClose: boolean },
): string | null {
  if (!(COMPLAINT_STATUSES as readonly string[]).includes(to)) return "Pick a valid complaint status.";
  if (from === to) return null;
  if (!FLOW[from]?.includes(to))
    return `A ${COMPLAINT_STATUS_LABELS[from].toLowerCase()} complaint can't move to ${COMPLAINT_STATUS_LABELS[to].toLowerCase()}.`;
  if (to === "RESOLVED" && !v.resolution?.trim()) return "Describe how the complaint was resolved.";
  if (to === "CLOSED" && !v.canClose) return "Only a dealer owner / manager or the central team can close a complaint.";
  if (to === "REOPENED" && !v.reason?.trim()) return "Give a reason for reopening the complaint.";
  return null;
}
