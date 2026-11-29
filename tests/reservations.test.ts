import { describe, it, expect, beforeEach } from "vitest";
import {
  createReservation,
  releaseReservation,
  fulfillReservation,
  availableQty,
  listReservations,
} from "@/lib/services/reservations";
import {
  createStockEntry,
  submitStockEntry,
} from "@/lib/services/stock-entry";
import { prisma } from "@/lib/prisma";
import { resetDb, makeWarehouse, makeItem, stockIn } from "./helpers";

async function setup(onHand = 100) {
  const wh = await makeWarehouse("Depot");
  const item = await makeItem("PART-1", 50);
  if (onHand > 0) await stockIn(item.id, wh.id, onHand, 50);
  return { wh, item };
}

describe("stock reservations", () => {
  beforeEach(resetDb);

  it("reserves available stock and reduces availability (not on-hand)", async () => {
    const { wh, item } = await setup(100);
    const r = await createReservation({
      itemId: item.id,
      warehouseId: wh.id,
      qty: 30,
      referenceType: "Work Order",
      referenceNo: "WO-1",
    });
    expect(r.status).toBe("ACTIVE");
    const a = await availableQty(item.id, wh.id);
    expect(a.onHand).toBe(100);
    expect(a.reserved).toBe(30);
    expect(a.available).toBe(70);
  });

  it("rejects reserving more than available", async () => {
    const { wh, item } = await setup(10);
    await createReservation({ itemId: item.id, warehouseId: wh.id, qty: 8 });
    await expect(
      createReservation({ itemId: item.id, warehouseId: wh.id, qty: 5 }),
    ).rejects.toThrow(/available/i);
  });

  it("releasing a reservation restores availability", async () => {
    const { wh, item } = await setup(100);
    const r = await createReservation({
      itemId: item.id,
      warehouseId: wh.id,
      qty: 40,
    });
    await releaseReservation(r.id);
    const a = await availableQty(item.id, wh.id);
    expect(a.reserved).toBe(0);
    expect(a.available).toBe(100);
  });

  it("can't close an already-closed reservation", async () => {
    const { wh, item } = await setup(100);
    const r = await createReservation({
      itemId: item.id,
      warehouseId: wh.id,
      qty: 10,
    });
    await fulfillReservation(r.id);
    await expect(releaseReservation(r.id)).rejects.toThrow(/already closed/i);
  });

  it("blocks a manual Stock Entry issue that would eat into reserved stock", async () => {
    const { wh, item } = await setup(10);
    await createReservation({ itemId: item.id, warehouseId: wh.id, qty: 8 });

    // Available is 2; issuing 5 must be blocked.
    const se = await createStockEntry({
      purpose: "MATERIAL_ISSUE",
      fromWarehouseId: wh.id,
      toWarehouseId: null,
      remarks: "",
      items: [
        { itemId: item.id, qty: 5, basicRate: 50, isFinishedItem: false, note: "" },
      ],
    });
    await expect(submitStockEntry(se.id)).rejects.toThrow(/available/i);

    // Issuing within available (2) is fine.
    const ok = await createStockEntry({
      purpose: "MATERIAL_ISSUE",
      fromWarehouseId: wh.id,
      toWarehouseId: null,
      remarks: "",
      items: [
        { itemId: item.id, qty: 2, basicRate: 50, isFinishedItem: false, note: "" },
      ],
    });
    await submitStockEntry(ok.id); // within available — must not throw
    const a = await availableQty(item.id, wh.id);
    expect(a.onHand).toBe(8); // 10 − 2 issued
    expect(a.reserved).toBe(8);
    expect(a.available).toBe(0);
  });

  it("auto-releases reserved holds when stock is issued (keeps Available ≥ 0)", async () => {
    const { wh, item } = await setup(10);
    await createReservation({ itemId: item.id, warehouseId: wh.id, qty: 8 });
    // Simulate an automated issue (bypasses the manual block) of 5 units.
    await stockIn(item.id, wh.id, -5, 50);
    const a = await availableQty(item.id, wh.id);
    expect(a.onHand).toBe(5);
    // the 8-unit hold is trimmed to what's still backed by stock (5)
    expect(a.reserved).toBe(5);
    expect(a.available).toBe(0); // never negative
  });

  it("lists reservations with item + warehouse names and status filter", async () => {
    const { wh, item } = await setup(100);
    await createReservation({ itemId: item.id, warehouseId: wh.id, qty: 5 });
    const all = await listReservations(
      { page: 1, limit: 20, search: "", sort: "" },
      {},
    );
    expect(all.total).toBe(1);
    expect(all.rows[0].itemCode).toBe("PART-1");
    expect(all.rows[0].warehouseName).toBe("Depot");
    const active = await listReservations(
      { page: 1, limit: 20, search: "", sort: "" },
      { status: "ACTIVE" },
    );
    expect(active.total).toBe(1);
  });
});
