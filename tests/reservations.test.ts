import { describe, it, expect, beforeEach } from "vitest";
import {
  createReservation,
  releaseReservation,
  fulfillReservation,
  availableQty,
  listReservations,
} from "@/lib/services/reservations";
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
