import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { dealerPerformance } from "@/lib/services/crm-performance";
import { resetDb } from "./helpers";
import { network } from "./crm-fixtures";

// Dealer Performance for a day, a month or a year: targets are set per month,
// so a year adds its months up and a single day has no target.

describe("Dealer Performance by date, month or year", () => {
  beforeEach(resetDb);

  it("a year sums its monthly targets, a month is its own, a day has none", async () => {
    const net = await network();
    await prisma.dealerTarget.createMany({
      data: [
        { dealerId: net.dealerA.id, period: "2099-01", leads: 10, testDrives: 4, bookings: 2, deliveries: 1 },
        { dealerId: net.dealerA.id, period: "2099-02", leads: 20, testDrives: 6, bookings: 3, deliveries: 2 },
      ],
    });
    const row = async (period: string) => (await dealerPerformance(net.s.central, period)).dealers.find((d) => d.dealerId === net.dealerA.id)!;

    expect((await row("2099")).target).toEqual({ leads: 30, testDrives: 10, bookings: 5, deliveries: 3 });
    expect((await row("2099-02")).target).toEqual({ leads: 20, testDrives: 6, bookings: 3, deliveries: 2 });
    const day = await row("2099-02-14");
    expect(day.target).toBeNull();
    expect(day.progress.status).toBe("NO_TARGET");
    await expect(dealerPerformance(net.s.central, "next-month")).rejects.toMatchObject({ status: 422 });
  });
});
