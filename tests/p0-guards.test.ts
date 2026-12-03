import { describe, it, expect, beforeEach } from "vitest";
import {
  createPurchaseOrder,
  submitPurchaseOrder,
  approvePurchaseOrder,
  cancelPurchaseOrder,
} from "@/lib/services/purchase-order";
import {
  createPurchaseReceipt,
  submitPurchaseReceipt,
} from "@/lib/services/purchase-receipt";
import {
  createSalesOrder,
  submitSalesOrder,
  approveSalesOrder,
} from "@/lib/services/sales-order";
import {
  createDeliveryNote,
  submitDeliveryNote,
} from "@/lib/services/delivery-note";
import { createSupplier, approveSupplier } from "@/lib/services/suppliers";
import { emptySupplier } from "@/features/suppliers/schema";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

function approvedSupplier(name: string) {
  return prisma.supplier.create({
    data: { supplierName: name, approvalStatus: "APPROVED" },
  });
}
function approvedCustomer(name: string) {
  return prisma.customer.create({
    data: { customerName: name, approvalStatus: "APPROVED", creditLimit: null },
  });
}

describe("P0 integrity guards", () => {
  beforeEach(resetDb);

  // ---- P0-5: party / item status validation ----
  it("refuses a PO against a non-approved supplier", async () => {
    const wh = await makeWarehouse("G5-WH");
    const item = await makeItem("G5-IT", 100);
    const draft = await prisma.supplier.create({
      data: { supplierName: "Draft Supplier" }, // approvalStatus defaults to DRAFT
    });
    await expect(
      createPurchaseOrder({
        supplierId: draft.id,
        warehouseId: wh.id,
        items: [{ itemId: item.id, qty: 5, rate: 10 }],
      }),
    ).rejects.toThrow(/not approved|on hold/i);
  });

  it("refuses an SO against a non-approved customer", async () => {
    const wh = await makeWarehouse("G5-WHS");
    const item = await makeItem("G5-ITS", 100);
    const draft = await prisma.customer.create({
      data: { customerName: "Draft Customer" },
    });
    await expect(
      createSalesOrder({
        customerId: draft.id,
        warehouseId: wh.id,
        items: [{ itemId: item.id, qty: 1, rate: 10 }],
      }),
    ).rejects.toThrow(/not approved|on hold/i);
  });

  it("refuses a PO containing a disabled item", async () => {
    const wh = await makeWarehouse("G5-DWH");
    const sup = await approvedSupplier("Sup-Disabled");
    const item = await prisma.item.create({
      data: { itemCode: "G5-DIS", itemName: "Disabled", disabled: true },
    });
    await expect(
      createPurchaseOrder({
        supplierId: sup.id,
        warehouseId: wh.id,
        items: [{ itemId: item.id, qty: 1, rate: 10 }],
      }),
    ).rejects.toThrow(/draft|inactive|disabled/i);
  });

  // ---- P0-6: maker-checker ----
  it("blocks a PO approval by its own creator", async () => {
    const wh = await makeWarehouse("G6-WH");
    const sup = await approvedSupplier("Sup-MC");
    const item = await makeItem("G6-IT", 100);
    const { id } = await createPurchaseOrder(
      {
        supplierId: sup.id,
        warehouseId: wh.id,
        items: [{ itemId: item.id, qty: 2, rate: 10 }],
      },
      "alice@seeka.test",
    );
    await submitPurchaseOrder(id);
    await expect(approvePurchaseOrder(id, "alice@seeka.test")).rejects.toThrow(
      /separation of duties/i,
    );
    // a different approver succeeds
    await approvePurchaseOrder(id, "bob@seeka.test");
    const po = await prisma.purchaseOrder.findUnique({ where: { id } });
    expect(po!.approvalStatus).toBe("APPROVED");
  });

  it("blocks a supplier approval by its own creator", async () => {
    const s = await createSupplier(
      { ...emptySupplier, supplierName: "Maker Co" },
      "alice@seeka.test",
    );
    await expect(approveSupplier(s.id, "alice@seeka.test")).rejects.toThrow(
      /separation of duties/i,
    );
    await approveSupplier(s.id, "bob@seeka.test");
    const row = await prisma.supplier.findUnique({ where: { id: s.id } });
    expect(row!.approvalStatus).toBe("APPROVED");
  });

  // ---- P0-3: purchase receipt guards ----
  async function approvedPo(suffix: string, qty: number) {
    const wh = await makeWarehouse(`PR-${suffix}`);
    const sup = await approvedSupplier(`Sup-${suffix}`);
    const item = await makeItem(`PR-IT-${suffix}`, 100);
    const { id } = await createPurchaseOrder(
      {
        supplierId: sup.id,
        warehouseId: wh.id,
        items: [{ itemId: item.id, qty, rate: 10 }],
      },
      "maker@seeka.test",
    );
    await submitPurchaseOrder(id);
    await approvePurchaseOrder(id, "checker@seeka.test");
    return { poId: id, wh, sup, item };
  }

  it("won't post a receipt against a cancelled PO", async () => {
    const { wh, sup, item } = await approvedPo("CANC", 10);
    // cancel the (un-received) PO
    const poId = (await prisma.purchaseOrder.findFirst({
      where: { supplierId: sup.id },
    }))!.id;
    await cancelPurchaseOrder(poId);
    const { id: prId } = await createPurchaseReceipt({
      supplierId: sup.id,
      warehouseId: wh.id,
      purchaseOrderId: poId,
      items: [{ itemId: item.id, qty: 5, rate: 10, orderedQty: 10 }],
    });
    await expect(submitPurchaseReceipt(prId)).rejects.toThrow(/cancelled/i);
  });

  it("caps received qty at the open PO qty (no over-receipt)", async () => {
    const { poId, wh, sup, item } = await approvedPo("OVER", 10);
    const { id: prId } = await createPurchaseReceipt({
      supplierId: sup.id,
      warehouseId: wh.id,
      purchaseOrderId: poId,
      items: [{ itemId: item.id, qty: 12, rate: 10, orderedQty: 10 }],
    });
    await expect(submitPurchaseReceipt(prId)).rejects.toThrow(/over-receipt/i);
  });

  it("hard-fails a serial-tracked receipt with no serials", async () => {
    const wh = await makeWarehouse("PR-SER");
    const sup = await approvedSupplier("Sup-SER");
    const item = await prisma.item.create({
      data: { itemCode: "PR-SER-IT", itemName: "Serial Part", hasSerialNo: true },
    });
    const { id } = await createPurchaseReceipt({
      supplierId: sup.id,
      warehouseId: wh.id,
      purchaseOrderId: null,
      items: [{ itemId: item.id, qty: 2, rate: 10 }], // no serials
    });
    await expect(submitPurchaseReceipt(id)).rejects.toThrow(/serial-tracked/i);
  });

  // ---- P0-4: delivery over-dispatch + exact VIN ----
  it("blocks dispatching more than the sales order's open qty", async () => {
    const wh = await makeWarehouse("DN-OVER");
    const cust = await approvedCustomer("Cust-Over");
    const item = await makeItem("DN-OV-IT", 100);
    await stockIn(item.id, wh.id, 20, 100);
    const { id: soId } = await createSalesOrder({
      customerId: cust.id,
      warehouseId: wh.id,
      items: [{ itemId: item.id, qty: 5, rate: 150 }],
    });
    await submitSalesOrder(soId);
    await approveSalesOrder(soId, { approver: "mgr@seeka.test" });

    const { id: dnId } = await createDeliveryNote({
      customerId: cust.id,
      warehouseId: wh.id,
      salesOrderId: soId,
      items: [{ itemId: item.id, qty: 6, rate: 150 }], // > 5 remaining
    });
    await expect(submitDeliveryNote(dnId)).rejects.toThrow(/over-dispatch/i);
  });

  it("dispatches the exact VIN and rejects a VIN that isn't in stock", async () => {
    const wh = await makeWarehouse("DN-VIN");
    const cust = await approvedCustomer("Cust-Vin");
    const item = await prisma.item.create({
      data: { itemCode: "DN-VIN-IT", itemName: "EV", hasSerialNo: true },
    });
    await stockIn(item.id, wh.id, 2, 1000);
    await prisma.serialNo.createMany({
      data: [
        { itemId: item.id, serialNo: "VIN-A", warehouseId: wh.id, status: "IN_STOCK" },
        { itemId: item.id, serialNo: "VIN-B", warehouseId: wh.id, status: "IN_STOCK" },
      ],
    });

    // wrong VIN → rejected
    const bad = await createDeliveryNote({
      customerId: cust.id,
      warehouseId: wh.id,
      salesOrderId: null,
      items: [{ itemId: item.id, qty: 1, rate: 2000, vin: "VIN-NOPE" }],
    });
    await expect(submitDeliveryNote(bad.id)).rejects.toThrow(/not in stock/i);

    // exact VIN → that unit is delivered, the other stays in stock
    const good = await createDeliveryNote({
      customerId: cust.id,
      warehouseId: wh.id,
      salesOrderId: null,
      items: [{ itemId: item.id, qty: 1, rate: 2000, vin: "VIN-A" }],
    });
    await submitDeliveryNote(good.id);
    const a = await prisma.serialNo.findFirst({
      where: { itemId: item.id, serialNo: "VIN-A" },
    });
    const b = await prisma.serialNo.findFirst({
      where: { itemId: item.id, serialNo: "VIN-B" },
    });
    expect(a!.status).toBe("DELIVERED");
    expect(b!.status).toBe("IN_STOCK");
  });

  // ---- P0-2: concurrent/retried submit can't double-post ----
  it("refuses to submit an already-submitted receipt", async () => {
    const wh = await makeWarehouse("PR-DUP");
    const sup = await approvedSupplier("Sup-Dup");
    const item = await makeItem("PR-DUP-IT", 100);
    const { id } = await createPurchaseReceipt({
      supplierId: sup.id,
      warehouseId: wh.id,
      purchaseOrderId: null,
      items: [{ itemId: item.id, qty: 5, rate: 10 }],
    });
    await submitPurchaseReceipt(id);
    await expect(submitPurchaseReceipt(id)).rejects.toThrow(/already|draft/i);
  });
});
