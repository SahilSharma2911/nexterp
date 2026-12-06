import { describe, it, expect, beforeEach } from "vitest";
import {
  createPurchaseOrder,
  getPurchaseOrder,
  submitPurchaseOrder,
  approvePurchaseOrder,
  rejectPurchaseOrder,
  revisePurchaseOrder,
  closePurchaseOrder,
  getPurchaseOverview,
  getPurchaseBreakdowns,
  purchaseOrderByBarcode,
  PO_FINANCE_THRESHOLD,
} from "@/lib/services/purchase-order";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse } from "./helpers";

async function setup(suffix: string) {
  const wh = await makeWarehouse(`WH-${suffix}`);
  const supplier = await prisma.supplier.create({
    data: { supplierName: `Sup-${suffix}`, approvalStatus: "APPROVED" },
  });
  const i1 = await makeItem(`PO-A-${suffix}`, 100);
  const i2 = await makeItem(`PO-B-${suffix}`, 50);
  return { wh, supplier, i1, i2 };
}

function orderedQty(itemId: string, warehouseId: string) {
  return prisma.bin
    .findUnique({ where: { itemId_warehouseId: { itemId, warehouseId } } })
    .then((b) => b?.orderedQty ?? 0);
}

describe("purchase order (P3: tax, approval, revision, tracking)", () => {
  beforeEach(resetDb);

  it("overview + breakdowns summarise value, suppliers and overdue", async () => {
    const { wh, supplier, i1 } = await setup("OVW");
    const { id } = await createPurchaseOrder({
      supplierId: supplier.id,
      warehouseId: wh.id,
      requiredBy: null,
      requirementSource: "Manual",
      taxPercent: null,
      items: [{ itemId: i1.id, qty: 10, rate: 100 }], // 1000
    });
    await submitPurchaseOrder(id);
    await approvePurchaseOrder(id, "mgr@seeka.test");

    const ov = await getPurchaseOverview();
    expect(ov.totalValue).toBe(1000);
    expect(ov.totalCount).toBe(1);
    expect(ov.receivedValue).toBe(0);
    expect(ov.pendingValue).toBe(1000);

    const bd = await getPurchaseBreakdowns();
    const sup = bd.bySupplier.find((s) => s.id === supplier.id)!;
    expect(sup.orders).toBe(1);
    expect(sup.open).toBe(1);
    expect(sup.totalValue).toBe(1000);
    expect(bd.byWarehouse).toHaveLength(0); // nothing received yet

    // scan-to-track by PO number
    const po = await getPurchaseOrder(id);
    const found = await purchaseOrderByBarcode(po!.name);
    expect(found?.id).toBe(id);
    expect(await purchaseOrderByBarcode("PO-NOPE")).toBeNull();
  });

  it("creates with tax computed into grand total, DRAFT approval", async () => {
    const { wh, supplier, i1 } = await setup("TAX");
    const { id } = await createPurchaseOrder({
      supplierId: supplier.id,
      warehouseId: wh.id,
      requiredBy: null,
      requirementSource: "Manual",
      taxPercent: 18,
      items: [{ itemId: i1.id, qty: 10, rate: 100 }], // net 1000
    });
    const po = await getPurchaseOrder(id);
    expect(po!.approvalStatus).toBe("DRAFT");
    expect(po!.totalAmount).toBe(1000);
    expect(po!.taxAmount).toBe(180);
    expect(po!.grandTotal).toBe(1180);
    expect(po!.receiptStatus).toBe("Draft");
  });

  it("submit → approve opens the order and reserves ordered qty", async () => {
    const { wh, supplier, i1 } = await setup("APP");
    const { id } = await createPurchaseOrder({
      supplierId: supplier.id,
      warehouseId: wh.id,
      requiredBy: null,
      requirementSource: "Manual",
      taxPercent: null,
      items: [{ itemId: i1.id, qty: 5, rate: 100 }],
    });
    await submitPurchaseOrder(id);
    let po = await getPurchaseOrder(id);
    expect(po!.approvalStatus).toBe("PENDING");
    expect(po!.status).toBe("DRAFT");
    expect(await orderedQty(i1.id, wh.id)).toBe(0);

    await approvePurchaseOrder(id, "mgr@seeka.test");
    po = await getPurchaseOrder(id);
    expect(po!.approvalStatus).toBe("APPROVED");
    expect(po!.status).toBe("TO_FULFILL");
    expect(po!.receiptStatus).toBe("Open");
    expect(po!.approvedBy).toBe("mgr@seeka.test");
    expect(await orderedQty(i1.id, wh.id)).toBe(5);
  });

  it("reject sends it back; only pending can be approved", async () => {
    const { wh, supplier, i1 } = await setup("REJ");
    const { id } = await createPurchaseOrder({
      supplierId: supplier.id,
      warehouseId: wh.id,
      requiredBy: null,
      requirementSource: "Manual",
      taxPercent: null,
      items: [{ itemId: i1.id, qty: 1, rate: 100 }],
    });
    await submitPurchaseOrder(id);
    await rejectPurchaseOrder(id, "Price too high");
    const po = await getPurchaseOrder(id);
    expect(po!.approvalStatus).toBe("REJECTED");
    expect(po!.rejectedReason).toBe("Price too high");
    await expect(approvePurchaseOrder(id)).rejects.toThrow(/pending/i);
  });

  it("flags finance approval above the threshold", async () => {
    const { wh, supplier, i1 } = await setup("FIN");
    const { id } = await createPurchaseOrder({
      supplierId: supplier.id,
      warehouseId: wh.id,
      requiredBy: null,
      requirementSource: "Manual",
      taxPercent: null,
      items: [{ itemId: i1.id, qty: 1, rate: PO_FINANCE_THRESHOLD }],
    });
    const po = await getPurchaseOrder(id);
    expect(po!.requiresFinanceApproval).toBe(true);
  });

  it("revise snapshots the version, re-reserves and bumps version", async () => {
    const { wh, supplier, i1 } = await setup("REV");
    const { id } = await createPurchaseOrder({
      supplierId: supplier.id,
      warehouseId: wh.id,
      requiredBy: null,
      requirementSource: "Manual",
      taxPercent: null,
      items: [{ itemId: i1.id, qty: 5, rate: 100 }],
    });
    await submitPurchaseOrder(id);
    await approvePurchaseOrder(id);
    expect(await orderedQty(i1.id, wh.id)).toBe(5);

    await revisePurchaseOrder(
      id,
      {
        supplierId: supplier.id,
        warehouseId: wh.id,
        requiredBy: null,
        requirementSource: "Manual",
        taxPercent: null,
        items: [{ itemId: i1.id, qty: 8, rate: 100 }],
      },
      "Increased qty",
      "buyer@seeka.test",
    );
    const po = await getPurchaseOrder(id);
    expect(po!.version).toBe(2);
    expect(po!.totalQty).toBe(8);
    expect(po!.revisions).toHaveLength(1);
    expect(po!.revisions[0].version).toBe(1);
    expect(po!.revisions[0].totalQty).toBe(5);
    expect(await orderedQty(i1.id, wh.id)).toBe(8); // re-reserved to new qty
  });

  it("close an open order releases remaining ordered qty", async () => {
    const { wh, supplier, i1 } = await setup("CLO");
    const { id } = await createPurchaseOrder({
      supplierId: supplier.id,
      warehouseId: wh.id,
      requiredBy: null,
      requirementSource: "Manual",
      taxPercent: null,
      items: [{ itemId: i1.id, qty: 4, rate: 100 }],
    });
    await submitPurchaseOrder(id);
    await approvePurchaseOrder(id);
    expect(await orderedQty(i1.id, wh.id)).toBe(4);
    await closePurchaseOrder(id);
    const po = await getPurchaseOrder(id);
    expect(po!.status).toBe("COMPLETED");
    expect(await orderedQty(i1.id, wh.id)).toBe(0);
  });
});
