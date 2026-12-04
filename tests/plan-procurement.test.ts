import { describe, it, expect, beforeEach } from "vitest";
import {
  createBom,
  submitBomForApproval,
  approveBom,
} from "@/lib/services/bom";
import { saveMaterialPlanRun } from "@/lib/services/material-planning";
import { createPoDraftsFromPlanRun } from "@/lib/services/plan-procurement";
import { createSupplier, approveSupplier } from "@/lib/services/suppliers";
import { addSupplierItem } from "@/lib/services/supplier-items";
import { emptySupplier } from "@/features/suppliers/schema";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse } from "./helpers";

describe("shortage → PO-draft handoff (F3)", () => {
  beforeEach(resetDb);

  it("drafts a PO per approved supplier and skips unmapped items", async () => {
    const wh = await makeWarehouse("Depot");
    const fg = await makeItem("FG-PP", 0);
    const mapped = await makeItem("C-MAP", 10);
    const unmapped = await makeItem("C-NONE", 5);

    const { id: bomId } = await createBom({
      itemId: fg.id,
      quantity: 1,
      remarks: "",
      items: [
        { itemId: mapped.id, qty: 2, rate: 10 },
        { itemId: unmapped.id, qty: 1, rate: 5 },
      ],
    });
    await submitBomForApproval(bomId);
    await approveBom(bomId);

    // Approved supplier mapped to the first component at ₹15, MOQ 50.
    const sup = await createSupplier({
      ...emptySupplier,
      supplierName: "Cells Co",
    });
    await approveSupplier(sup.id);
    await addSupplierItem(sup.id, {
      itemId: mapped.id,
      purchasePrice: 15,
      minOrderQty: 50,
      preferred: true,
    });

    // No stock → both components net-short for a build of 10.
    const { id: runId } = await saveMaterialPlanRun({
      bomId,
      targetQty: 10,
      warehouseId: wh.id,
    });

    const res = await createPoDraftsFromPlanRun(runId, "buyer@seeka.test");

    expect(res.created).toHaveLength(1);
    expect(res.created[0].supplierName).toBe("Cells Co");
    expect(res.created[0].lineCount).toBe(1);

    expect(res.skipped).toHaveLength(1);
    expect(res.skipped[0].itemCode).toBe("C-NONE");
    expect(res.skipped[0].reason).toMatch(/no approved supplier/i);

    const po = await prisma.purchaseOrder.findUnique({
      where: { id: res.created[0].purchaseOrderId },
      include: { items: true },
    });
    expect(po!.status).toBe("DRAFT");
    expect(po!.supplierId).toBe(sup.id);
    expect(po!.requirementSource).toBe("Material Plan");
    expect(po!.items).toHaveLength(1);
    // required = 2 × 10 = 20, but MOQ 50 wins; rate from the mapping.
    expect(po!.items[0].qty).toBe(50);
    expect(Number(po!.items[0].rate)).toBe(15);
  });

  it("returns nothing when there are no net shortages", async () => {
    const fg = await makeItem("FG-PP2", 0);
    const c = await makeItem("C-PP2", 10);
    const { id: bomId } = await createBom({
      itemId: fg.id,
      quantity: 1,
      remarks: "",
      items: [{ itemId: c.id, qty: 1, rate: 10 }],
    });
    await submitBomForApproval(bomId);
    await approveBom(bomId);
    const wh = await makeWarehouse("D2");
    const { stockIn } = await import("./helpers");
    await stockIn(c.id, wh.id, 1000, 10);

    const { id: runId } = await saveMaterialPlanRun({
      bomId,
      targetQty: 5,
      warehouseId: wh.id,
    });
    const res = await createPoDraftsFromPlanRun(runId);
    expect(res.created).toHaveLength(0);
    expect(res.skipped).toHaveLength(0);
  });
});
