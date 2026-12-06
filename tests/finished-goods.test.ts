import { describe, it, expect, beforeEach } from "vitest";
import { getFinishedGoods } from "@/lib/services/finished-goods";
import { createBom, submitBomForApproval, approveBom } from "@/lib/services/bom";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

describe("finished goods catalog", () => {
  beforeEach(resetDb);

  it("lists BOM-produced products with per-warehouse available stock", async () => {
    const wh1 = await makeWarehouse("AKLUJ");
    const wh2 = await makeWarehouse("PUNE");
    const fg = await makeItem("SCOOTER-X", 0);
    const comp = await makeItem("COMP-FG", 100);
    const { id } = await createBom({
      itemId: fg.id,
      quantity: 1,
      remarks: "",
      items: [{ itemId: comp.id, qty: 1, rate: 100 }],
    });
    await submitBomForApproval(id);
    await approveBom(id);

    // finished stock in two warehouses
    await stockIn(fg.id, wh1.id, 10, 500);
    await stockIn(fg.id, wh2.id, 4, 500);

    const rows = await getFinishedGoods();
    const row = rows.find((r) => r.itemId === fg.id)!;
    expect(row).toBeTruthy();
    expect(row.totalAvailable).toBe(14);
    expect(row.warehouses).toHaveLength(2);
    expect(row.warehouses[0].name).toBe("AKLUJ"); // most stock first
    expect(row.warehouses[0].available).toBe(10);
  });

  it("includes items flagged FINISHED_GOOD even without a BOM, and nets reservations", async () => {
    const wh = await makeWarehouse("WH-FG");
    const fg = await makeItem("ACCESSORY-FG", 0);
    await prisma.item.update({
      where: { id: fg.id },
      data: { operationalType: "FINISHED_GOOD" },
    });
    await stockIn(fg.id, wh.id, 8, 100);
    // reserve 3
    await prisma.bin.update({
      where: { itemId_warehouseId: { itemId: fg.id, warehouseId: wh.id } },
      data: { reservedQty: 3 },
    });

    const rows = await getFinishedGoods();
    const row = rows.find((r) => r.itemId === fg.id)!;
    expect(row.totalAvailable).toBe(5); // 8 − 3 reserved
  });
});
