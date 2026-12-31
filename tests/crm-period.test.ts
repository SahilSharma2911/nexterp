import { describe, expect, it } from "vitest";
import { periodElapsed, periodEndMonth, periodRange, previousPeriod, targetMonths } from "@/lib/crm-period";

// Date / month / year filters as India-time windows.

describe("periodRange", () => {
  it("a day, a month and a year start at IST midnight", () => {
    expect(periodRange("2027-01-05")).toEqual({ from: new Date("2027-01-04T18:30:00.000Z"), to: new Date("2027-01-05T18:30:00.000Z") });
    expect(periodRange("2027-02")).toEqual({ from: new Date("2027-01-31T18:30:00.000Z"), to: new Date("2027-02-28T18:30:00.000Z") });
    expect(periodRange("2027")).toEqual({ from: new Date("2026-12-31T18:30:00.000Z"), to: new Date("2027-12-31T18:30:00.000Z") });
  });

  it("December rolls into the next year; nonsense is ignored", () => {
    expect(periodRange("2026-12")?.to).toEqual(new Date("2026-12-31T18:30:00.000Z"));
    expect(periodRange("2026-12-31")?.to).toEqual(new Date("2026-12-31T18:30:00.000Z"));
    expect(periodRange("")).toBeNull();
    expect(periodRange("2026-13")).toBeNull();
    expect(periodRange("last-week")).toBeNull();
  });

  it("targets: a month is itself, a year is its 12 months, a day has none", () => {
    expect(targetMonths("2027-03")).toEqual(["2027-03"]);
    expect(targetMonths("2027")).toHaveLength(12);
    expect(targetMonths("2027")[11]).toBe("2027-12");
    expect(targetMonths("2027-03-09")).toEqual([]);
  });

  it("previous period and pace work for days, months and years", () => {
    expect(previousPeriod("2027-01-01")).toBe("2026-12-31");
    expect(previousPeriod("2027-01")).toBe("2026-12");
    expect(previousPeriod("2027")).toBe("2026");
    expect(periodEndMonth("2027")).toBe("2027-12");
    expect(periodEndMonth("2027-04-10")).toBe("2027-04");
    expect(periodElapsed("2027", new Date("2027-07-02T12:00:00+05:30"))).toBeCloseTo(0.5, 1);
    expect(periodElapsed("2020-05")).toBe(1);
    expect(periodElapsed("2999-05")).toBe(0);
  });
});
