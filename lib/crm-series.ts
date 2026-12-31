// Time buckets for CRM analytics trend charts and "vs previous period" deltas.
// Every bucket is in IST so a lead captured at 11 pm lands on the right day.

const IST = 5.5 * 3600_000;
const DAY = 86400_000;

export type SeriesUnit = "day" | "week" | "month";
export type Bucketer = {
  unit: SeriesUnit;
  /** Buckets oldest first. */
  keys: { key: string; label: string }[];
  /** The bucket a date falls in, or null when it is before the window. */
  keyOf: (d: Date) => string | null;
};

const ist = (d: Date) => new Date(d.getTime() + IST);
const dayKey = (d: Date) => ist(d).toISOString().slice(0, 10);
const monthKey = (d: Date) => ist(d).toISOString().slice(0, 7);
const dayLabel = (d: Date) => ist(d).toLocaleString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const monthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
};

/**
 * Buckets for [start, end): by day up to ~6 weeks, by week up to ~6 months,
 * otherwise by month — so a trend line never has too few or too many points.
 */
export function bucketer(start: Date, end: Date): Bucketer {
  const span = Math.max(end.getTime() - start.getTime(), DAY);
  // Only a lower bound: the queries already cap the window, and a date past the
  // last bucket gets a key that isn't listed, so fillSeries drops it.
  const inside = (d: Date) => d >= start;
  if (span <= 45 * DAY) {
    const keys: Bucketer["keys"] = [];
    const seen = new Set<string>();
    // Step half a day so no day is skipped, and always end on the day `end` falls in.
    const ts: number[] = [];
    for (let t = start.getTime(); t < end.getTime(); t += DAY / 2) ts.push(t);
    ts.push(end.getTime() - 1);
    for (const t of ts) {
      const d = new Date(t);
      const k = dayKey(d);
      if (!seen.has(k)) { seen.add(k); keys.push({ key: k, label: dayLabel(d) }); }
    }
    return { unit: "day", keys, keyOf: (d) => (inside(d) ? dayKey(d) : null) };
  }
  if (span <= 190 * DAY) {
    const n = Math.ceil(span / (7 * DAY));
    const keys = Array.from({ length: n }, (_, i) => ({ key: `w${i}`, label: dayLabel(new Date(start.getTime() + i * 7 * DAY)) }));
    return { unit: "week", keys, keyOf: (d) => (inside(d) ? `w${Math.floor((d.getTime() - start.getTime()) / (7 * DAY))}` : null) };
  }
  const keys: Bucketer["keys"] = [];
  const [y0, m0] = monthKey(start).split("-").map(Number);
  const last = monthKey(new Date(end.getTime() - 1));
  for (let i = 0; i < 240; i++) {
    const k = new Date(Date.UTC(y0, m0 - 1 + i, 1)).toISOString().slice(0, 7);
    keys.push({ key: k, label: monthLabel(k) });
    if (k === last) break;
  }
  return { unit: "month", keys, keyOf: (d) => (inside(d) ? monthKey(d) : null) };
}

/** Count dates per bucket, for each named series. */
export function fillSeries<K extends string>(b: Bucketer, series: Record<K, Date[]>) {
  const counts = new Map<string, Record<string, number>>();
  for (const [name, dates] of Object.entries(series) as [K, Date[]][])
    for (const d of dates) {
      const k = b.keyOf(d);
      if (!k) continue;
      const row = counts.get(k) ?? {};
      row[name] = (row[name] ?? 0) + 1;
      counts.set(k, row);
    }
  const names = Object.keys(series) as K[];
  return b.keys.map(({ key, label }) => {
    const row = counts.get(key) ?? {};
    return { key, label, ...(Object.fromEntries(names.map((n) => [n, row[n] ?? 0])) as Record<K, number>) };
  });
}

/** The window of the same length just before [start, end). */
export const previousWindow = (start: Date, end: Date) => ({ gte: new Date(start.getTime() - (end.getTime() - start.getTime())), lt: start });
