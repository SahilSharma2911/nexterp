import { z } from "zod";

// A monthly target central sets for one of Seeka's own sales managers.
// A blank metric = no goal for it; all blank = no target for the month.
const count = z.number().int("Use a whole number").min(0, "Can't be negative").max(1_000_000).nullable();

export const managerTargetSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM"),
  leads: count,
  bookings: count,
  deliveries: count,
  bookingValue: z.number().min(0, "Can't be negative").max(1e13).nullable(),
});
export type ManagerTargetValues = z.infer<typeof managerTargetSchema>;

export type ManagerMetric = "leads" | "bookings" | "deliveries" | "bookingValue";
export type ManagerNumbers = Record<ManagerMetric, number>;
export type ManagerTargetNumbers = Record<ManagerMetric, number | null>;
export type ManagerTargetStatus = "ACHIEVED" | "ON_TRACK" | "BEHIND" | "MISSED" | "NO_TARGET";

/** A manager's month: central's target vs what their dealers did. */
export type ManagerProgress = {
  period: string;
  target: ManagerTargetNumbers | null;
  actual: ManagerNumbers;
  metrics: { key: ManagerMetric; actual: number; target: number; pct: number }[];
  /** Average completion of the metrics that have a goal (each capped at 100%). */
  pct: number | null;
  status: ManagerTargetStatus;
  setBy: string | null;
  updatedAt: string | null;
};

export type ManagerActivityType = "ASSIGNMENT" | "TARGET" | "ACTIVITY" | "FOLLOW_UP" | "STATUS" | "OTHER";
export const MANAGER_ACTIVITY_TYPES: ManagerActivityType[] = ["ASSIGNMENT", "TARGET", "ACTIVITY", "FOLLOW_UP", "STATUS", "OTHER"];
export type ManagerActivityItem = {
  id: string;
  type: ManagerActivityType;
  title: string;
  detail: string | null;
  href: string | null;
  at: string;
};

export const METRIC_LABELS: Record<ManagerMetric, string> = {
  leads: "Leads", bookings: "Bookings", deliveries: "Deliveries", bookingValue: "Booking value",
};
