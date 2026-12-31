// A picked period — "YYYY-MM-DD" (a day), "YYYY-MM" (a month) or "YYYY" (a
// year) — as an India-time [from, to) window. Pure; used by the CRM filters.
// Targets are set per month, so a year's target is its months added up and a
// single day has none.

const IST_MS = 5.5 * 3600_000;
const istStart = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d) - IST_MS);
const pad = (n: number) => String(n).padStart(2, "0");

export type PeriodKind = "day" | "month" | "year";

function parts(period: string | null | undefined) {
  const p = period ? /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(period.trim()) : null;
  if (!p) return null;
  const y = Number(p[1]);
  const m = p[2] ? Number(p[2]) - 1 : null;
  const d = p[3] ? Number(p[3]) : null;
  if ((m !== null && (m < 0 || m > 11)) || (d !== null && (d < 1 || d > 31))) return null;
  return { y, m, d };
}

export function periodKind(period: string | null | undefined): PeriodKind | null {
  const p = parts(period);
  return !p ? null : p.d !== null ? "day" : p.m !== null ? "month" : "year";
}

export function periodRange(period: string | null | undefined): { from: Date; to: Date } | null {
  const p = parts(period);
  if (!p) return null;
  if (p.m !== null && p.d !== null) return { from: istStart(p.y, p.m, p.d), to: istStart(p.y, p.m, p.d + 1) };
  if (p.m !== null) return { from: istStart(p.y, p.m, 1), to: istStart(p.y, p.m + 1, 1) };
  return { from: istStart(p.y, 0, 1), to: istStart(p.y + 1, 0, 1) };
}

/** The months whose targets make up this period's target ([] for a single day). */
export function targetMonths(period: string): string[] {
  const p = parts(period);
  if (!p || p.d !== null) return [];
  if (p.m !== null) return [`${p.y}-${pad(p.m + 1)}`];
  return Array.from({ length: 12 }, (_, i) => `${p.y}-${pad(i + 1)}`);
}

/** The same-sized period just before: the day before, the month before, the year before. */
export function previousPeriod(period: string): string {
  const p = parts(period);
  if (!p) return period;
  if (p.m !== null && p.d !== null) {
    const t = new Date(Date.UTC(p.y, p.m, p.d - 1));
    return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
  }
  if (p.m !== null) {
    const t = new Date(Date.UTC(p.y, p.m - 1, 1));
    return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`;
  }
  return String(p.y - 1);
}

/** The month a period sits in (a year → its last month) — where month-by-month trends end. */
export function periodEndMonth(period: string): string {
  const p = parts(period);
  if (!p) return period;
  return `${p.y}-${pad((p.m ?? 11) + 1)}`;
}

/** Share of the period gone by: 1 once it's over, 0 before it starts. */
export function periodElapsed(period: string, now: Date = new Date()): number {
  const r = periodRange(period);
  if (!r) return 1;
  const t = now.getTime();
  if (t >= r.to.getTime()) return 1;
  if (t <= r.from.getTime()) return 0;
  return (t - r.from.getTime()) / (r.to.getTime() - r.from.getTime());
}

/** The last N days up to now — the default window when no period is picked. */
export const lastDays = (days: number) => ({ from: new Date(Date.now() - days * 86400_000), to: new Date(Date.now() + 60_000) });
