// Pure calculations behind the Lead Routing and Test Drive dashboards.

export type AssignmentLike = { leadId: string; type: string; toDealerId: string | null; at: Date; response: string | null; respondedAt: Date | null };
export type LeadLike = { id: string; createdAt: Date; dealerId: string | null };

/** How each lead reached its current owner: AUTO, MANUAL (incl. reassigned) or UNASSIGNED. */
export function routingMode(lead: LeadLike, history: AssignmentLike[]): "AUTO" | "MANUAL" | "UNASSIGNED" {
  if (!lead.dealerId) return "UNASSIGNED";
  const last = [...history].filter((a) => a.toDealerId).sort((a, b) => b.at.getTime() - a.at.getTime())[0];
  return last?.type === "AUTO" ? "AUTO" : "MANUAL";
}

/** Minutes from lead capture to its first assignment to a dealer (null = never assigned). */
export function minutesToAssign(lead: LeadLike, history: AssignmentLike[]): number | null {
  const first = history.filter((a) => a.toDealerId).sort((a, b) => a.at.getTime() - b.at.getTime())[0];
  return first ? Math.max(0, (first.at.getTime() - lead.createdAt.getTime()) / 60_000) : null;
}

export function average(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

/** "02:35" for 155 minutes; "1d 04:10" past a day. */
export function fmtDuration(minutes: number | null): string {
  if (minutes == null) return "—";
  if (minutes < 1) return "Under 1 min";
  const m = Math.round(minutes);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = String(m % 60).padStart(2, "0");
  return d ? `${d}d ${String(h).padStart(2, "0")}:${mm}` : `${String(h).padStart(2, "0")}:${mm}`;
}

export type DriveLike = {
  status: string; satisfaction: number | null; scheduledAt: Date;
  leadTemperature: string | null; leadBookingAt: Date | null;
};

/**
 * Test-drive funnel: scheduled → completed → interested (rated 4–5 or the lead
 * is hot / warm) → booked (the lead booked after the drive).
 */
export function testDriveFunnel(drives: DriveLike[]) {
  const live = drives.filter((d) => d.status !== "CANCELLED");
  const completed = live.filter((d) => d.status === "COMPLETED");
  const interested = completed.filter(
    (d) => (d.satisfaction ?? 0) >= 4 || d.leadTemperature === "HOT" || d.leadTemperature === "WARM" || !!d.leadBookingAt,
  );
  const booked = completed.filter((d) => d.leadBookingAt && d.leadBookingAt.getTime() >= d.scheduledAt.getTime() - 86400_000);
  const pct = (n: number) => (live.length ? Math.round((n / live.length) * 1000) / 10 : 0);
  return {
    scheduled: live.length,
    completed: completed.length,
    interested: interested.length,
    booked: booked.length,
    completedPct: pct(completed.length),
    interestedPct: pct(interested.length),
    bookedPct: pct(booked.length),
    noShow: live.filter((d) => d.status === "NO_SHOW").length,
    conversionRate: completed.length ? Math.round((booked.length / completed.length) * 1000) / 10 : 0,
  };
}
