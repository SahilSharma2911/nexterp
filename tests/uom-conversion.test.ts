import { describe, it, expect, beforeEach } from "vitest";
import { stockFactor } from "@/lib/services/uom";
import {
  createPurchaseReceipt,
  submitPurchaseReceipt,
} from "@/lib/services/purchase-receipt";
import { prisma } from "@/lib/prisma";
import { resetDb, makeWarehouse } from "./helpers";

const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

async function boxItem(code: string) {
  const item = await prisma.item.create({
    data: { itemCode: code, itemName: "Widget", stockUom: "Nos" },
  });
  await prisma.itemUom.create({
    data: { itemId: item.id, uom: "Box", conversionFactor: 12, isPurchase: true },
  });
  return item;
}

describe("UOM conversion (P1-6)", () => {
  beforeEach(resetDb);

  it("stockFactor resolves alternate units and defaults to 1", async () => {
    const item = await boxItem("UOM-1");
    expect(await stockFactor(item.id, "Box")).toBe(12);
    expect(await stockFactor(item.id, "Nos")).toBe(1); // stock UOM
    expect(await stockFactor(item.id, "Pallet")).toBe(1); // no conversion
    expect(await stockFactor(item.id, null)).toBe(1);
  });

  it("a receipt in Box posts stock in base units at the right value", async () => {
    const wh = await makeWarehouse("UOM-WH");
    const sup = await prisma.supplier.create({
      data: { supplierName: "UOM-Sup", approvalStatus: "APPROVED" },
    });
    const item = await boxItem("UOM-2");

    const { id } = await createPurchaseReceipt({
      supplierId: sup.id,
      warehouseId: wh.id,
      purchaseOrderId: null,
      items: [{ itemId: item.id, uom: "Box", qty: 2, rate: 120 }],
    });
    await submitPurchaseReceipt(id);

    const bin = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: item.id, warehouseId: wh.id } },
    });
    expect(bin!.actualQty).toBe(24); // 2 boxes × 12
    expect(Number(bin!.stockValue)).toBe(240); // 2 × 120
    expect(round6(Number(bin!.valuationRate))).toBe(10); // 240 / 24
  });

  it("a receipt in the stock UOM is unaffected", async () => {
    const wh = await makeWarehouse("UOM-WH2");
    const sup = await prisma.supplier.create({
      data: { supplierName: "UOM-Sup2", approvalStatus: "APPROVED" },
    });
    const item = await boxItem("UOM-3");

    const { id } = await createPurchaseReceipt({
      supplierId: sup.id,
      warehouseId: wh.id,
      purchaseOrderId: null,
      items: [{ itemId: item.id, uom: "Nos", qty: 5, rate: 10 }],
    });
    await submitPurchaseReceipt(id);

    const bin = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: item.id, warehouseId: wh.id } },
    });
    expect(bin!.actualQty).toBe(5);
    expect(Number(bin!.stockValue)).toBe(50);
  });
});
