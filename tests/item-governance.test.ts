import { describe, it, expect, beforeEach } from "vitest";
import { createPurchaseOrder } from "@/lib/services/purchase-order";
import { createSalesOrder } from "@/lib/services/sales-order";
import { createBom } from "@/lib/services/bom";
import { updateItem } from "@/lib/services/items";
import { emptyItem } from "@/features/items/schema";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

function approvedSupplier(name: string) {
  return prisma.supplier.create({
    data: { supplierName: name, approvalStatus: "APPROVED" },
  });
}
function approvedCustomer(name: string) {
  return prisma.customer.create({
    data: { customerName: name, approvalStatus: "APPROVED" },
  });
}

describe("item governance (P1-5)", () => {
  beforeEach(resetDb);

  it("blocks a draft item on a purchase order", async () => {
    const wh = await makeWarehouse("G-WH1");
    const sup = await approvedSupplier("G-Sup1");
    const item = await prisma.item.create({
      data: { itemCode: "G-DRAFT", itemName: "Draft", lifecycleStatus: "DRAFT" },
    });
    await expect(
      createPurchaseOrder({
        supplierId: sup.id,
        warehouseId: wh.id,
        items: [{ itemId: item.id, qty: 1, rate: 10 }],
      }),
    ).rejects.toThrow(/draft|inactive/i);
  });

  it("blocks a non-purchasable item on a purchase order", async () => {
    const wh = await makeWarehouse("G-WH2");
    const sup = await approvedSupplier("G-Sup2");
    const item = await prisma.item.create({
      data: { itemCode: "G-NOBUY", itemName: "No buy", canPurchase: false },
    });
    await expect(
      createPurchaseOrder({
        supplierId: sup.id,
        warehouseId: wh.id,
        items: [{ itemId: item.id, qty: 1, rate: 10 }],
      }),
    ).rejects.toThrow(/purchase/i);
  });

  it("blocks a non-sellable item on a sales order", async () => {
    const wh = await makeWarehouse("G-WH3");
    const cust = await approvedCustomer("G-Cust3");
    const item = await prisma.item.create({
      data: { itemCode: "G-NOSELL", itemName: "No sell", canSell: false },
    });
    await expect(
      createSalesOrder({
        customerId: cust.id,
        warehouseId: wh.id,
        items: [{ itemId: item.id, qty: 1, rate: 10 }],
      }),
    ).rejects.toThrow(/sell/i);
  });

  it("rejects a component not flagged as a BOM component", async () => {
    const fg = await makeItem("G-FG", 0);
    const comp = await prisma.item.create({
      data: {
        itemCode: "G-NOCOMP",
        itemName: "Not a component",
        canBeBomComponent: false,
      },
    });
    await expect(
      createBom({
        itemId: fg.id,
        quantity: 1,
        remarks: "",
        items: [{ itemId: comp.id, qty: 1, rate: 10 }],
      }),
    ).rejects.toThrow(/BOM component/i);
  });

  it("rejects a finished item not flagged as a BOM output", async () => {
    const fg = await prisma.item.create({
      data: { itemCode: "G-NOOUT", itemName: "No output", canBeBomOutput: false },
    });
    const comp = await makeItem("G-COMP2", 10);
    await expect(
      createBom({
        itemId: fg.id,
        quantity: 1,
        remarks: "",
        items: [{ itemId: comp.id, qty: 1, rate: 10 }],
      }),
    ).rejects.toThrow(/BOM output/i);
  });

  it("freezes stock UOM once the item has posted transactions", async () => {
    const wh = await makeWarehouse("G-WH4");
    const item = await makeItem("G-FROZEN", 10);
    await stockIn(item.id, wh.id, 5, 10); // posts a stock ledger entry
    await expect(
      updateItem(item.id, {
        ...emptyItem,
        itemCode: "G-FROZEN",
        itemName: "Frozen",
        stockUom: "Kg", // was "Nos"
      }),
    ).rejects.toThrow(/posted stock/i);
  });
});
