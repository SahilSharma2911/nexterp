// Dealer target progress (pure — no DB). Central sets a monthly target per
// dealer (leads, test drives, bookings, deliveries); this says how far along
// the dealer is and whether that's on pace for the month.

import { periodElapsed } from "@/lib/crm-period";

export type TargetNumbers = { leads: number; testDrives: number; bookings: number; deliveries: number };
export type TargetStatus = "ACHIEVED" | "ON_TRACK" | "BEHIND" | "MISSED" | "NO_TARGET";

export const TARGET_STATUS_LABELS: Record<TargetStatus, string> = {
  ACHIEVED: "Achieved", ON_TRACK: "On track", BEHIND: "Behind", MISSED: "Missed", NO_TARGET: "No target",
};

const METRICS: (keyof TargetNumbers)[] = ["leads", "testDrives", "bookings", "deliveries"];

/** Share of the period (a month, or a day / year) gone by: 1 once it's over, 0 before it starts. */
export function monthElapsed(period: string, now: Date = new Date()): number {
  return periodElapsed(period, now);
}

export function targetProgress(
  actual: TargetNumbers,
  target: TargetNumbers | null,
  period: string,
  now: Date = new Date(),
): { status: TargetStatus; pct: number | null; metrics: { key: keyof TargetNumbers; actual: number; target: number; pct: number }[] } {
  const metrics = target
    ? METRICS.filter((k) => target[k] > 0).map((k) => ({
        key: k, actual: actual[k], target: target[k], pct: Math.round((actual[k] / target[k]) * 100),
      }))
    : [];
  if (!metrics.length) return { status: "NO_TARGET", pct: null, metrics };
  // Overall = average of each metric's completion, each capped at 100%.
  const pct = Math.round(metrics.reduce((a, m) => a + Math.min(m.pct, 100), 0) / metrics.length);
  const elapsed = monthElapsed(period, now);
  const status: TargetStatus =
    metrics.every((m) => m.actual >= m.target) ? "ACHIEVED"
      : elapsed >= 1 ? "MISSED"
        : pct >= Math.round(elapsed * 100) ? "ON_TRACK"
          : "BEHIND";
  return { status, pct, metrics };
}
