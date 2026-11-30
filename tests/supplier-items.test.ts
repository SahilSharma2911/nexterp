import { describe, it, expect, beforeEach } from "vitest";
import { createSupplier } from "@/lib/services/suppliers";
import {
  listSupplierItems,
  addSupplierItem,
  updateSupplierItem,
  removeSupplierItem,
  getSupplierPerformance,
} from "@/lib/services/supplier-items";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse } from "./helpers";

const supplierBase = {
  supplierGroup: "",
  category: "Battery",
  gstin: "",
  pan: "",
  contactPerson: "",
  phone: "",
  email: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  country: "",
  postalCode: "",
  paymentTerms: "",
  creditDays: null,
  creditLimit: null,
  minOrderQty: null,
  deliveryTerms: "",
  disabled: false,
};

describe("supplier item mapping + performance (P2)", () => {
  beforeEach(resetDb);

  it("maps items with sku/lead/price, updates, blocks dupes, removes", async () => {
    const s = await createSupplier({ supplierName: "Map", ...supplierBase });
    const it = await makeItem("CELL-1", 100);

    await addSupplierItem(s.id, {
      itemId: it.id,
      supplierSku: "ACME-CELL",
      leadTimeDays: 7,
      purchasePrice: 95,
      preferred: true,
    });
    let rows = await listSupplierItems(s.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].supplierSku).toBe("ACME-CELL");
    expect(rows[0].leadTimeDays).toBe(7);
    expect(rows[0].purchasePrice).toBe(95);
    expect(rows[0].preferred).toBe(true);

    await expect(
      addSupplierItem(s.id, { itemId: it.id }),
    ).rejects.toThrow(/already mapped/i);

    await updateSupplierItem(rows[0].id, { itemId: it.id, purchasePrice: 90 });
    rows = await listSupplierItems(s.id);
    expect(rows[0].purchasePrice).toBe(90);

    await removeSupplierItem(rows[0].id);
    expect(await listSupplierItems(s.id)).toHaveLength(0);
  });

  it("computes purchase value + on-time/delayed from POs & receipts", async () => {
    const s = await createSupplier({ supplierName: "Perf", ...supplierBase });
    const wh = await makeWarehouse("Depot");
    const due = new Date("2026-01-10");

    const po1 = await prisma.purchaseOrder.create({
      data: {
        name: "PO-PERF-1",
        supplierId: s.id,
        warehouseId: wh.id,
        status: "TO_FULFILL",
        totalAmount: 1000,
        requiredBy: due,
      },
    });
    const po2 = await prisma.purchaseOrder.create({
      data: {
        name: "PO-PERF-2",
        supplierId: s.id,
        warehouseId: wh.id,
        status: "COMPLETED",
        totalAmount: 500,
        requiredBy: due,
      },
    });
    // on-time receipt (before due) + late receipt (after due)
    await prisma.purchaseReceipt.create({
      data: {
        name: "PR-PERF-1",
        supplierId: s.id,
        warehouseId: wh.id,
        status: "SUBMITTED",
        postingAt: new Date("2026-01-08"),
        purchaseOrderId: po1.id,
      },
    });
    await prisma.purchaseReceipt.create({
      data: {
        name: "PR-PERF-2",
        supplierId: s.id,
        warehouseId: wh.id,
        status: "SUBMITTED",
        postingAt: new Date("2026-01-15"),
        purchaseOrderId: po2.id,
      },
    });

    const p = await getSupplierPerformance(s.id);
    expect(p.totalOrders).toBe(2);
    expect(p.openOrders).toBe(1);
    expect(p.purchaseValue).toBe(1500);
    expect(p.receiptCount).toBe(2);
    expect(p.onTime).toBe(1);
    expect(p.delayed).toBe(1);
    expect(p.onTimePct).toBe(50);
    expect(p.avgDelayDays).toBe(5); // Jan 15 − Jan 10
    expect(p.rejectionRate).toBeNull();
  });

  it("empty performance is well-formed", async () => {
    const s = await createSupplier({ supplierName: "Empty", ...supplierBase });
    const p = await getSupplierPerformance(s.id);
    expect(p.totalOrders).toBe(0);
    expect(p.purchaseValue).toBe(0);
    expect(p.onTimePct).toBeNull();
    expect(p.lastOrderAt).toBeNull();
  });
});
