import { describe, it, expect, beforeEach } from "vitest";
import {
  getDealerStock,
  getDealerStockSummary,
} from "@/lib/services/dealer-stock";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, stockIn } from "./helpers";

describe("dealer stock visibility", () => {
  beforeEach(resetDb);

  it("shows stock in dealer warehouses and rolls up per dealer", async () => {
    const dealer = await prisma.dealer.create({
      data: { code: "DLR-1", name: "Pune Motors" },
    });
    const dealerWh = await prisma.warehouse.create({
      data: {
        warehouseName: "Pune Store",
        warehouseKind: "Dealer",
        dealerId: dealer.id,
      },
    });
    const central = await prisma.warehouse.create({
      data: { warehouseName: "Central", warehouseKind: "Central" },
    });
    const part = await makeItem("PART-1", 100);

    await stockIn(part.id, dealerWh.id, 8, 100); // dealer stock
    await stockIn(part.id, central.id, 50, 100); // central — excluded

    const lines = await getDealerStock();
    expect(lines).toHaveLength(1);
    expect(lines[0].dealerName).toBe("Pune Motors");
    expect(lines[0].warehouse).toBe("Pune Store");
    expect(lines[0].qty).toBe(8);

    const summary = await getDealerStockSummary();
    expect(summary).toHaveLength(1);
    expect(summary[0].dealerCode).toBe("DLR-1");
    expect(summary[0].warehouses).toBe(1);
    expect(summary[0].items).toBe(1);
    expect(summary[0].totalQty).toBe(8);
    expect(summary[0].stockValue).toBe(800);
  });

  it("filters stock lines to a single dealer", async () => {
    const d1 = await prisma.dealer.create({ data: { code: "D1", name: "One" } });
    const d2 = await prisma.dealer.create({ data: { code: "D2", name: "Two" } });
    const w1 = await prisma.warehouse.create({
      data: { warehouseName: "W1", warehouseKind: "Dealer", dealerId: d1.id },
    });
    const w2 = await prisma.warehouse.create({
      data: { warehouseName: "W2", warehouseKind: "Dealer", dealerId: d2.id },
    });
    const item = await makeItem("P-1", 10);
    await stockIn(item.id, w1.id, 5, 10);
    await stockIn(item.id, w2.id, 7, 10);

    expect(await getDealerStock()).toHaveLength(2);
    const onlyD1 = await getDealerStock(d1.id);
    expect(onlyD1).toHaveLength(1);
    expect(onlyD1[0].dealerName).toBe("One");
  });

  it("returns nothing when no dealer warehouses hold stock", async () => {
    const central = await prisma.warehouse.create({
      data: { warehouseName: "Central", warehouseKind: "Central" },
    });
    const item = await makeItem("P-2", 10);
    await stockIn(item.id, central.id, 10, 10);
    expect(await getDealerStock()).toHaveLength(0);
    expect(await getDealerStockSummary()).toHaveLength(0);
  });
});
