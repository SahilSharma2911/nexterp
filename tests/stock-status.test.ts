import { describe, it, expect, beforeEach } from "vitest";
import {
  holdStock,
  releaseStock,
  getItemHolds,
} from "@/lib/services/stock-status";
import { availableQty, createReservation } from "@/lib/services/reservations";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

describe("stock status holds (P1-1)", () => {
  beforeEach(resetDb);

  it("holding reduces available but not on-hand", async () => {
    const item = await makeItem("H-1", 100);
    const wh = await makeWarehouse("H-WH");
    await stockIn(item.id, wh.id, 20, 100);

    await holdStock({ itemId: item.id, warehouseId: wh.id, status: "BLOCKED", qty: 5 });
    const a = await availableQty(item.id, wh.id);
    expect(a.onHand).toBe(20);
    expect(a.held).toBe(5);
    expect(a.available).toBe(15);

    const holds = await getItemHolds(item.id);
    expect(holds).toHaveLength(1);
    expect(holds[0].status).toBe("BLOCKED");
    expect(holds[0].qty).toBe(5);
  });

  it("can't hold more than is available", async () => {
    const item = await makeItem("H-2", 100);
    const wh = await makeWarehouse("H-WH2");
    await stockIn(item.id, wh.id, 10, 100);
    await expect(
      holdStock({ itemId: item.id, warehouseId: wh.id, status: "DAMAGED", qty: 11 }),
    ).rejects.toThrow(/available to hold/i);
  });

  it("held stock can't be reserved", async () => {
    const item = await makeItem("H-3", 100);
    const wh = await makeWarehouse("H-WH3");
    await stockIn(item.id, wh.id, 10, 100);
    await holdStock({ itemId: item.id, warehouseId: wh.id, status: "QUALITY_INSPECTION", qty: 8 });
    // only 2 available → reserving 5 must fail
    await expect(
      createReservation({ itemId: item.id, warehouseId: wh.id, qty: 5 }),
    ).rejects.toThrow(/available to reserve/i);
    // reserving 2 succeeds
    const r = await createReservation({ itemId: item.id, warehouseId: wh.id, qty: 2 });
    expect(r.qty).toBe(2);
  });

  it("releasing a hold restores availability", async () => {
    const item = await makeItem("H-4", 100);
    const wh = await makeWarehouse("H-WH4");
    await stockIn(item.id, wh.id, 10, 100);
    await holdStock({ itemId: item.id, warehouseId: wh.id, status: "BLOCKED", qty: 6 });
    expect((await availableQty(item.id, wh.id)).available).toBe(4);

    await releaseStock({ itemId: item.id, warehouseId: wh.id, status: "BLOCKED", qty: 6 });
    const a = await availableQty(item.id, wh.id);
    expect(a.held).toBe(0);
    expect(a.available).toBe(10);
    expect(await getItemHolds(item.id)).toHaveLength(0);
  });

  it("can't release more than is held in a status", async () => {
    const item = await makeItem("H-5", 100);
    const wh = await makeWarehouse("H-WH5");
    await stockIn(item.id, wh.id, 10, 100);
    await holdStock({ itemId: item.id, warehouseId: wh.id, status: "SCRAP", qty: 3 });
    await expect(
      releaseStock({ itemId: item.id, warehouseId: wh.id, status: "SCRAP", qty: 5 }),
    ).rejects.toThrow(/held/i);
  });

  it("holds of different statuses accumulate", async () => {
    const item = await makeItem("H-6", 100);
    const wh = await makeWarehouse("H-WH6");
    await stockIn(item.id, wh.id, 10, 100);
    await holdStock({ itemId: item.id, warehouseId: wh.id, status: "BLOCKED", qty: 2 });
    await holdStock({ itemId: item.id, warehouseId: wh.id, status: "DAMAGED", qty: 3 });
    const a = await availableQty(item.id, wh.id);
    expect(a.held).toBe(5);
    expect(a.available).toBe(5);
    expect((await getItemHolds(item.id)).length).toBe(2);
  });
});
