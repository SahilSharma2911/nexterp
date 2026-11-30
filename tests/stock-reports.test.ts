import { describe, it, expect, beforeEach } from "vitest";
import {
  getLowStockAlerts,
  getStockAgeing,
  bucketForAge,
} from "@/lib/services/stock-reports";
import { getStockBalance } from "@/actions/reports";
import { postStockLedger } from "@/lib/stock-ledger";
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

  it("ageing anchors on the oldest UNCONSUMED layer (FIFO), not last receipt", async () => {
    const wh = await makeWarehouse("Depot");
    const item = await itemWithReorder("FIFO-1", 0);
    const old = new Date("2024-01-01");
    const recent = new Date("2026-11-01");
    await prisma.$transaction(async (tx) => {
      await postStockLedger(tx, { itemId: item.id, warehouseId: wh.id, actualQty: 10, incomingRate: 10, voucherType: "Opening", voucherNo: "R1", postingAt: old });
      await postStockLedger(tx, { itemId: item.id, warehouseId: wh.id, actualQty: 10, incomingRate: 10, voucherType: "Opening", voucherNo: "R2", postingAt: recent });
      await postStockLedger(tx, { itemId: item.id, warehouseId: wh.id, actualQty: -10, voucherType: "Issue", voucherNo: "I1", postingAt: recent });
    });
    const now = new Date("2026-11-30");
    const rows = await getStockAgeing(now);
    expect(rows).toHaveLength(1);
    expect(rows[0].qty).toBe(10);
    // oldest layer consumed FIFO -> age reflects the RECENT receipt, not 2024
    expect(rows[0].ageDays).toBeLessThan(60);
    expect(rows[0].bucket).toBe("0–30");
  });

  it("ageing ignores zero-balance bins", async () => {
    const wh = await makeWarehouse("Depot");
    const it = await itemWithReorder("AGE-2", 0);
    await stockIn(it.id, wh.id, 10, 10);
    await stockIn(it.id, wh.id, -10, 10); // net zero
    const rows = await getStockAgeing();
    expect(rows).toHaveLength(0);
  });

  it("stock balance folds in FIFO ageing (bucket + ageDays)", async () => {
    const wh = await makeWarehouse("Depot");
    const fresh = await itemWithReorder("BAL-1", 0);
    const empty = await itemWithReorder("BAL-2", 0);
    await stockIn(fresh.id, wh.id, 20, 10); // on hand, posted "now"
    await stockIn(empty.id, wh.id, 5, 10);
    await stockIn(empty.id, wh.id, -5, 10); // nets to zero -> no age

    const rows = await getStockBalance();
    const b1 = rows.find((r) => r.itemCode === "BAL-1")!;
    expect(b1.actualQty).toBe(20);
    expect(b1.ageDays).not.toBeNull();
    expect(b1.bucket).toBe("0–30");

    const b2 = rows.find((r) => r.itemCode === "BAL-2")!;
    expect(b2.actualQty).toBe(0);
    expect(b2.bucket).toBeNull(); // nothing on hand to age
    expect(b2.ageDays).toBeNull();
  });
});
