import { describe, it, expect, beforeEach } from "vitest";
import {
  bulkImportItems,
  exportItemsCsv,
  createItem,
  getItemById,
  listItems,
} from "@/lib/services/items";
import { emptyItem } from "@/features/items/schema";
import { prisma } from "@/lib/prisma";
import { resetDb, makeWarehouse } from "./helpers";

describe("item import / export + classification + default warehouse", () => {
  beforeEach(resetDb);

  it("creates new items and updates existing ones by item code", async () => {
    const res1 = await bulkImportItems([
      { itemCode: "BATTERY-48V", itemName: "48V Battery", classification: "Spare Part", valuationRate: 25000 },
      { itemCode: "TYRE-90", itemName: "Tyre 90/90", classification: "Spare Part" },
    ]);
    expect(res1.created).toBe(2);
    expect(res1.updated).toBe(0);
    expect(res1.errors).toHaveLength(0);

    // re-import one with a changed name -> update, not duplicate
    const res2 = await bulkImportItems([
      { itemCode: "BATTERY-48V", itemName: "48V Battery Pack", valuationRate: 26000 },
    ]);
    expect(res2.created).toBe(0);
    expect(res2.updated).toBe(1);
    const all = await listItems({ page: 1, limit: 50, search: "", sort: "" });
    expect(all.total).toBe(2);
    const batt = await prisma.item.findUnique({ where: { itemCode: "BATTERY-48V" } });
    expect(batt?.itemName).toBe("48V Battery Pack");
    expect(Number(batt?.valuationRate)).toBe(26000);
  });

  it("rejects an unknown classification but keeps the batch going", async () => {
    const res = await bulkImportItems([
      { itemCode: "OK-1", itemName: "Good", classification: "Component" },
      { itemCode: "BAD-1", itemName: "Bad", classification: "Nonsense" },
    ]);
    expect(res.created).toBe(1);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]).toMatch(/unknown classification/i);
  });

  it("defaults booleans and UOM sensibly", async () => {
    await bulkImportItems([{ itemCode: "X-1", itemName: "X" }]);
    const x = await prisma.item.findUnique({ where: { itemCode: "X-1" } });
    expect(x?.isStockItem).toBe(true);
    expect(x?.hasBatchNo).toBe(false);
    expect(x?.stockUom).toBe("Nos");
  });

  it("exports a CSV with a header and one row per item", async () => {
    await bulkImportItems([
      { itemCode: "A-1", itemName: "Alpha", classification: "Accessory" },
      { itemCode: "B-1", itemName: "Beta" },
    ]);
    const csv = await exportItemsCsv();
    const lines = csv.trim().split("\n");
    expect(lines[0]).toContain("item_code");
    expect(lines).toHaveLength(3); // header + 2
    expect(csv).toContain("A-1");
    expect(csv).toContain("Accessory");
  });

  it("stores and resolves a default warehouse on an item", async () => {
    const wh = await makeWarehouse("Central EV Warehouse");
    const item = await createItem({
      ...emptyItem,
      itemCode: "DW-1",
      itemName: "Default WH item",
      defaultWarehouseId: wh.id,
    });
    const fetched = await getItemById(item.id);
    expect(fetched?.defaultWarehouseId).toBe(wh.id);
    expect(fetched?.defaultWarehouseName).toBe("Central EV Warehouse");
  });
});
