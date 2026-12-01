import { describe, it, expect, beforeEach } from "vitest";
import { getItemStock } from "@/lib/services/items";
import { createReservation } from "@/lib/services/reservations";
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
