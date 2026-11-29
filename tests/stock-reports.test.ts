import { describe, it, expect, beforeEach } from "vitest";
import {
  getLowStockAlerts,
  getStockAgeing,
  bucketForAge,
} from "@/lib/services/stock-reports";
import { prisma } from "@/lib/prisma";
import { resetDb, makeWarehouse, stockIn } from "./helpers";

async function itemWithReorder(code: string, reorder: number) {
  return prisma.item.create({
    data: { itemCode: code, itemName: `Item ${code}`, reorderLevel: reorder, valuationRate: 10 },
  });
}

describe("stock reports", () => {
  beforeEach(resetDb);

  it("bucketForAge maps days to buckets", () => {
    expect(bucketForAge(0)).toBe("0–30");
    expect(bucketForAge(30)).toBe("0–30");
    expect(bucketForAge(31)).toBe("31–90");
    expect(bucketForAge(90)).toBe("31–90");
    expect(bucketForAge(120)).toBe("91–180");
    expect(bucketForAge(400)).toBe("180+");
  });

  it("low-stock lists only items below reorder level, with shortfall", async () => {
    const wh = await makeWarehouse("Depot");
    const low = await itemWithReorder("LOW-1", 10);
    const ok = await itemWithReorder("OK-1", 10);
    await stockIn(low.id, wh.id, 3, 10); // 3 < 10 -> low
    await stockIn(ok.id, wh.id, 25, 10); // 25 >= 10 -> fine

    const rows = await getLowStockAlerts();
    expect(rows).toHaveLength(1);
    expect(rows[0].itemCode).toBe("LOW-1");
    expect(rows[0].onHand).toBe(3);
    expect(rows[0].shortfall).toBe(7);
  });

  it("items with no reorder level never appear", async () => {
    await itemWithReorder("NR-1", 0);
    expect(await getLowStockAlerts()).toHaveLength(0);
  });

  it("ageing buckets on-hand stock by days since last receipt", async () => {
    const wh = await makeWarehouse("Depot");
    const it = await itemWithReorder("AGE-1", 0);
    await stockIn(it.id, wh.id, 50, 10); // posted "now"

    // evaluate 200 days in the future -> the lot is now 180+ days old
    const future = new Date(Date.now() + 200 * 86_400_000);
    const rows = await getStockAgeing(future);
    expect(rows).toHaveLength(1);
    expect(rows[0].itemCode).toBe("AGE-1");
    expect(rows[0].qty).toBe(50);
    expect(rows[0].ageDays).toBeGreaterThanOrEqual(180);
    expect(rows[0].bucket).toBe("180+");
  });

  it("ageing ignores zero-balance bins", async () => {
    const wh = await makeWarehouse("Depot");
    const it = await itemWithReorder("AGE-2", 0);
    await stockIn(it.id, wh.id, 10, 10);
    await stockIn(it.id, wh.id, -10, 10); // net zero
    const rows = await getStockAgeing();
    expect(rows).toHaveLength(0);
  });
});
