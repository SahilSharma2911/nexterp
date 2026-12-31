import { describe, expect, it } from "vitest";
import { bucketer, fillSeries, previousWindow } from "@/lib/crm-series";

// Trend buckets for the CRM analytics charts (IST days / weeks / months).

const IST = (iso: string) => new Date(`${iso}+05:30`);

describe("CRM analytics — trend buckets", () => {
  it("buckets by IST day for short windows, counting a late-evening lead on its own day", () => {
    const b = bucketer(IST("2026-12-01T00:00:00"), IST("2026-12-08T00:00:00"));
    expect(b.unit).toBe("day");
    expect(b.keys.map((k) => k.key)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"]);
    const rows = fillSeries(b, {
      leads: [IST("2026-12-01T23:30:00"), IST("2026-12-02T00:10:00"), IST("2026-12-02T09:00:00"), IST("2026-11-30T12:00:00")],
      bookings: [IST("2026-12-07T18:00:00")],
    });
    expect(rows[0]).toMatchObject({ key: "2026-12-01", leads: 1, bookings: 0 });
    expect(rows[1]).toMatchObject({ key: "2026-12-02", leads: 2 });
    expect(rows.at(-1)).toMatchObject({ bookings: 1 });
    expect(rows.reduce((a, r) => a + r.leads, 0)).toBe(3); // the one before the window is dropped
  });

  it("switches to weeks, then months, as the window grows", () => {
    const weeks = bucketer(IST("2026-09-01T00:00:00"), IST("2026-12-01T00:00:00"));
    expect(weeks.unit).toBe("week");
    expect(weeks.keys).toHaveLength(13); // 91 days
    const months = bucketer(IST("2026-01-01T00:00:00"), IST("2026-12-15T00:00:00"));
    expect(months.unit).toBe("month");
    expect(months.keys.map((k) => k.key)).toEqual(Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`));
  });

  it("the previous window has the same length and ends where this one starts", () => {
    const start = IST("2026-12-11T00:00:00");
    const p = previousWindow(start, IST("2026-12-21T00:00:00"));
    expect(p).toEqual({ gte: IST("2026-12-01T00:00:00"), lt: start });
  });
});
