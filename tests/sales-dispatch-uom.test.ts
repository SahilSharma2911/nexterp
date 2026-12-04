import { describe, it, expect, beforeEach } from "vitest";
import {
  createDeliveryNote,
  submitDeliveryNote,
  cancelDeliveryNote,
  getDeliveryNote,
} from "@/lib/services/delivery-note";
import { prisma } from "@/lib/prisma";
import { resetDb, makeWarehouse, stockIn } from "./helpers";

async function boxItem(code: string) {
  const item = await prisma.item.create({
    data: { itemCode: code, itemName: "Widget", stockUom: "Nos", valuationRate: 10 },
  });
  await prisma.itemUom.create({
    data: { itemId: item.id, uom: "Box", conversionFactor: 12, isSale: true },
  });
  return item;
}

describe("sales-dispatch UOM conversion (F4)", () => {
  beforeEach(resetDb);

  it("dispatches a line in Box but posts stock in base units", async () => {
    const wh = await makeWarehouse("DN-UOM");
    const customer = await prisma.customer.create({
      data: { customerName: "UOM-Cust", approvalStatus: "APPROVED" },
    });
    const item = await boxItem("DNU-1");
    await stockIn(item.id, wh.id, 100, 10); // 100 base units on hand

    const { id } = await createDeliveryNote({
      customerId: customer.id,
      warehouseId: wh.id,
      salesOrderId: null,
      transporter: null,
      vehicleNo: null,
      driverName: null,
      destination: null,
      items: [{ itemId: item.id, qty: 2, uom: "Box", rate: 1200 }],
    });
    await submitDeliveryNote(id);

    // The customer-facing note keeps the entered units.
    const dn = await getDeliveryNote(id);
    expect(dn!.items[0].qty).toBe(2);
    expect(dn!.items[0].uom).toBe("Box");

    // Stock moved out in base units: 2 × 12 = 24, leaving 76.
    const bin = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: item.id, warehouseId: wh.id } },
    });
    expect(bin!.actualQty).toBe(76);
  });

  it("cancelling restores the converted base quantity", async () => {
    const wh = await makeWarehouse("DN-UOM2");
    const customer = await prisma.customer.create({
      data: { customerName: "UOM-Cust2", approvalStatus: "APPROVED" },
    });
    const item = await boxItem("DNU-2");
    await stockIn(item.id, wh.id, 100, 10);

    const { id } = await createDeliveryNote({
      customerId: customer.id,
      warehouseId: wh.id,
      salesOrderId: null,
      transporter: null,
      vehicleNo: null,
      driverName: null,
      destination: null,
      items: [{ itemId: item.id, qty: 3, uom: "Box", rate: 1200 }],
    });
    await submitDeliveryNote(id);
    await cancelDeliveryNote(id);

    const bin = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: item.id, warehouseId: wh.id } },
    });
    expect(bin!.actualQty).toBe(100); // 36 out, 36 back
  });

  it("a line in the stock UOM is unaffected", async () => {
    const wh = await makeWarehouse("DN-UOM3");
    const customer = await prisma.customer.create({
      data: { customerName: "UOM-Cust3", approvalStatus: "APPROVED" },
    });
    const item = await boxItem("DNU-3");
    await stockIn(item.id, wh.id, 100, 10);

    const { id } = await createDeliveryNote({
      customerId: customer.id,
      warehouseId: wh.id,
      salesOrderId: null,
      transporter: null,
      vehicleNo: null,
      driverName: null,
      destination: null,
      items: [{ itemId: item.id, qty: 5, uom: "Nos", rate: 10 }],
    });
    await submitDeliveryNote(id);

    const bin = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: item.id, warehouseId: wh.id } },
    });
    expect(bin!.actualQty).toBe(95);
  });
});
