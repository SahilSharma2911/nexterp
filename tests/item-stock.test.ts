import { describe, it, expect, beforeEach } from "vitest";
import { getItemStock, getItemReservations } from "@/lib/services/items";
import { getWarehouseReservations } from "@/lib/services/locations";
import {
  createReservation,
  releaseReservation,
} from "@/lib/services/reservations";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

describe("item stock positions", () => {
  beforeEach(resetDb);

  it("lists per-warehouse on-hand, reserved and available", async () => {
    const item = await makeItem("IS-1", 10);
    const a = await makeWarehouse("A");
    const b = await makeWarehouse("B");
    await stockIn(item.id, a.id, 20, 10);
    await stockIn(item.id, b.id, 5, 10);
    await createReservation({ itemId: item.id, warehouseId: a.id, qty: 8 });

    const rows = await getItemStock(item.id);
    const byWh = Object.fromEntries(rows.map((r) => [r.warehouse, r]));
    expect(byWh["A"].onHand).toBe(20);
    expect(byWh["A"].reserved).toBe(8);
    expect(byWh["A"].available).toBe(12);
    expect(byWh["B"].reserved).toBe(0);
    expect(byWh["B"].available).toBe(5);
  });

  it("lists active holds and drops them once released", async () => {
    const item = await makeItem("IS-H", 10);
    const a = await makeWarehouse("H-A");
    await stockIn(item.id, a.id, 20, 10);
    const r = await createReservation({
      itemId: item.id,
      warehouseId: a.id,
      qty: 4,
      referenceType: "Manual",
    });
    let holds = await getItemReservations(item.id);
    expect(holds).toHaveLength(1);
    expect(holds[0].qty).toBe(4);
    expect(holds[0].referenceType).toBe("Manual");

    await releaseReservation(r.id);
    holds = await getItemReservations(item.id);
    expect(holds).toHaveLength(0);
    // releasing frees availability again
    const rows = await getItemStock(item.id);
    expect(rows[0].available).toBe(20);
  });

  it("lists a warehouse's active holds with item info", async () => {
    const item = await makeItem("WH-HOLD", 10);
    const a = await makeWarehouse("WHH-A");
    await stockIn(item.id, a.id, 15, 10);
    await createReservation({
      itemId: item.id,
      warehouseId: a.id,
      qty: 6,
      referenceType: "Manual",
    });
    const holds = await getWarehouseReservations(a.id);
    expect(holds).toHaveLength(1);
    expect(holds[0].itemCode).toBe("WH-HOLD");
    expect(holds[0].qty).toBe(6);
  });

  it("omits warehouses with no position", async () => {
    const item = await makeItem("IS-2", 10);
    const a = await makeWarehouse("WH-A");
    await makeWarehouse("WH-empty");
    await stockIn(item.id, a.id, 3, 10);
    const rows = await getItemStock(item.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].warehouse).toBe("WH-A");
  });
});
