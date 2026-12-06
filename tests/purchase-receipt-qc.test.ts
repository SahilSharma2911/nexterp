import { describe, it, expect, beforeEach } from "vitest";
import {
  createPurchaseReceipt,
  submitPurchaseReceipt,
  getPurchaseReceipt,
  returnPurchaseReceiptItems,
  getReceiptOverview,
  getReceiptBreakdowns,
  getPurchaseReceiptForPrint,
} from "@/lib/services/purchase-receipt";
import { getSupplierPerformance } from "@/lib/services/supplier-items";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse, binQty } from "./helpers";

async function setup(suffix: string) {
  const main = await makeWarehouse(`MAIN-${suffix}`);
  const quar = await makeWarehouse(`QUAR-${suffix}`);
  const supplier = await prisma.supplier.create({
    data: { supplierName: `Sup-${suffix}`, approvalStatus: "APPROVED" },
  });
  const item = await makeItem(`RCV-${suffix}`, 100);
  return { main, quar, supplier, item };
}

describe("purchase receipt QC (P4)", () => {
  beforeEach(resetDb);

  it("posts accepted to main wh and quarantine to quarantine wh; rejected unstocked", async () => {
    const { main, quar, supplier, item } = await setup("QC");
    const { id } = await createPurchaseReceipt({
      supplierId: supplier.id,
      warehouseId: main.id,
      quarantineWarehouseId: quar.id,
      purchaseOrderId: null,
      items: [
        {
          itemId: item.id,
          qty: 8, // accepted
          rejectedQty: 1,
          quarantineQty: 2,
          damagedQty: 1,
          rate: 100,
        },
      ],
    });
    await submitPurchaseReceipt(id);

    expect(await binQty(item.id, main.id)).toBe(8); // accepted → usable
    expect(await binQty(item.id, quar.id)).toBe(2); // quarantine → held
    // rejected (1) never entered stock → total stocked = 10, not 11

    const pr = await getPurchaseReceipt(id);
    expect(pr!.totalRejected).toBe(1);
    expect(pr!.totalQuarantine).toBe(2);
  });

  it("requires a quarantine warehouse when quarantine qty is present", async () => {
    const { main, supplier, item } = await setup("NOQ");
    const { id } = await createPurchaseReceipt({
      supplierId: supplier.id,
      warehouseId: main.id,
      quarantineWarehouseId: null,
      purchaseOrderId: null,
      items: [{ itemId: item.id, qty: 5, quarantineQty: 2, rate: 100 }],
    });
    await expect(submitPurchaseReceipt(id)).rejects.toThrow(/quarantine warehouse/i);
  });

  it("feeds the supplier rejection rate", async () => {
    const { main, supplier, item } = await setup("REJ");
    const { id } = await createPurchaseReceipt({
      supplierId: supplier.id,
      warehouseId: main.id,
      quarantineWarehouseId: null,
      purchaseOrderId: null,
      items: [{ itemId: item.id, qty: 9, rejectedQty: 1, rate: 100 }],
    });
    await submitPurchaseReceipt(id);
    const perf = await getSupplierPerformance(supplier.id);
    expect(perf.rejectionRate).toBe(10); // 1 / (9 + 1)
  });

  it("returns accepted stock to supplier and tracks returnedQty", async () => {
    const { main, supplier, item } = await setup("RET");
    const { id } = await createPurchaseReceipt({
      supplierId: supplier.id,
      warehouseId: main.id,
      quarantineWarehouseId: null,
      purchaseOrderId: null,
      items: [{ itemId: item.id, qty: 10, rate: 100 }],
    });
    await submitPurchaseReceipt(id);
    expect(await binQty(item.id, main.id)).toBe(10);

    await returnPurchaseReceiptItems(id, [{ itemId: item.id, qty: 3 }]);
    expect(await binQty(item.id, main.id)).toBe(7);
    const pr = await getPurchaseReceipt(id);
    expect(pr!.items[0].returnedQty).toBe(3);

    // can't return more than remains
    await expect(
      returnPurchaseReceiptItems(id, [{ itemId: item.id, qty: 100 }]),
    ).rejects.toThrow(/returnable/i);
  });

  it("goods-receiving dashboard rolls up accepted/rejected/quarantine + storage", async () => {
    const { main, quar, supplier, item } = await setup("DASH");
    const { id } = await createPurchaseReceipt({
      supplierId: supplier.id,
      warehouseId: main.id,
      quarantineWarehouseId: quar.id,
      purchaseOrderId: null,
      items: [
        {
          itemId: item.id,
          qty: 8,
          rejectedQty: 1,
          quarantineQty: 2,
          damagedQty: 1,
          rate: 100,
        },
      ],
    });
    await submitPurchaseReceipt(id);

    const ov = await getReceiptOverview();
    expect(ov.receiptCount).toBe(1);
    expect(ov.acceptedQty).toBe(8);
    expect(ov.rejectedQty).toBe(1);
    expect(ov.quarantineQty).toBe(2);
    expect(ov.damagedQty).toBe(1);
    expect(ov.rejectionRate).toBe(11); // 1 / (8 + 1) → 11%

    const bd = await getReceiptBreakdowns();
    const sup = bd.bySupplier.find((s) => s.id === supplier.id)!;
    expect(sup.accepted).toBe(8);
    expect(sup.rejected).toBe(1);
    expect(sup.quarantine).toBe(2);
    expect(sup.shortQty).toBe(0); // no open PO
    const wh = bd.byWarehouse.find((w) => w.id === main.id)!;
    expect(wh.acceptedQty).toBe(8);
  });

  it("builds the Goods Receipt Note document with QC breakdown", async () => {
    const { main, quar, supplier, item } = await setup("GRN");
    const { id } = await createPurchaseReceipt({
      supplierId: supplier.id,
      warehouseId: main.id,
      quarantineWarehouseId: quar.id,
      purchaseOrderId: null,
      items: [
        { itemId: item.id, qty: 8, rejectedQty: 1, quarantineQty: 2, rate: 100 },
      ],
    });
    await submitPurchaseReceipt(id);

    const grn = await getPurchaseReceiptForPrint(id);
    expect(grn).not.toBeNull();
    expect(grn!.supplier.name).toBe(supplier.supplierName);
    expect(grn!.receiveInto.name).toBe(main.warehouseName);
    expect(grn!.quarantineWarehouse).toBe(quar.warehouseName);
    expect(grn!.totalAccepted).toBe(8);
    expect(grn!.totalRejected).toBe(1);
    expect(grn!.totalQuarantine).toBe(2);
    expect(grn!.items).toHaveLength(1);
    expect(grn!.items[0].itemCode).toBe(item.itemCode);
    expect(await getPurchaseReceiptForPrint("00000000-0000-0000-0000-000000000000")).toBeNull();
  });
});
