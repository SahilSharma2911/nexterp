import { describe, it, expect, beforeEach } from "vitest";
import { createBom, submitBomForApproval, approveBom } from "@/lib/services/bom";
import { saveMaterialPlanRun } from "@/lib/services/material-planning";
import {
  createRequisitionFromPlanRun,
  getRequisition,
  listRequisitions,
  generatePosFromRequisition,
  cancelRequisition,
} from "@/lib/services/purchase-requisition";
import { createSupplier, approveSupplier } from "@/lib/services/suppliers";
import { addSupplierItem } from "@/lib/services/supplier-items";
import { emptySupplier } from "@/features/suppliers/schema";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse } from "./helpers";

describe("material purchase requisition flow (M-5/M-6)", () => {
  beforeEach(resetDb);

  async function planWithShortages() {
    const wh = await makeWarehouse("Depot");
    const fg = await makeItem("FG-REQ", 0);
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

    const sup = await createSupplier({ ...emptySupplier, supplierName: "Cells Co" });
    await approveSupplier(sup.id);
    await addSupplierItem(sup.id, {
      itemId: mapped.id,
      purchasePrice: 15,
      minOrderQty: 50,
      preferred: true,
    });

    const { id: runId } = await saveMaterialPlanRun({
      bomId,
      targetQty: 10,
      warehouseId: wh.id,
    });
    return { runId, sup, mapped, unmapped };
  }

  it("raises a requisition from a plan run — no PO created yet", async () => {
    const { runId } = await planWithShortages();
    const req = await createRequisitionFromPlanRun(runId, "planner@seeka.test");
    expect(req.itemCount).toBe(2);
    expect(req.name).toMatch(/^MR-\d{4}-\d{5}$/);

    const detail = await getRequisition(req.id);
    expect(detail!.status).toBe("PENDING");
    expect(detail!.items).toHaveLength(2);
    expect(detail!.createdBy).toBe("planner@seeka.test");

    // crucially: no purchase orders exist yet
    expect(await prisma.purchaseOrder.count()).toBe(0);

    const list = await listRequisitions();
    expect(list).toHaveLength(1);
    expect(list[0].targetQty).toBe(10);
  });

  it("Purchasing converts it into a draft PO per approved supplier", async () => {
    const { runId, sup } = await planWithShortages();
    const req = await createRequisitionFromPlanRun(runId);

    const res = await generatePosFromRequisition(req.id, "buyer@seeka.test");
    expect(res.created).toHaveLength(1);
    expect(res.created[0].supplierName).toBe("Cells Co");
    expect(res.skipped).toHaveLength(1); // the unmapped component
    expect(res.skipped[0].reason).toMatch(/no approved supplier/i);

    const po = await prisma.purchaseOrder.findUnique({
      where: { id: res.created[0].purchaseOrderId },
      include: { items: true },
    });
    expect(po!.status).toBe("DRAFT");
    expect(po!.supplierId).toBe(sup.id);
    expect(po!.items[0].qty).toBe(50); // MOQ wins
    expect(Number(po!.items[0].rate)).toBe(15);

    // requisition now partially ordered (one line still has no supplier)
    const detail = await getRequisition(req.id);
    expect(detail!.status).toBe("PARTIALLY_ORDERED");
    const mappedLine = detail!.items.find((i) => i.itemCode === "C-MAP")!;
    expect(mappedLine.orderedQty).toBeGreaterThan(0);
    expect(mappedLine.remaining).toBe(0);

    // two-way traceability: requisition lists its PO, PO links back to requisition
    expect(detail!.purchaseOrders).toHaveLength(1);
    expect(detail!.purchaseOrders[0].name).toBe(po!.name);
    expect(detail!.purchaseOrders[0].supplier).toBe("Cells Co");
    expect(po!.requisitionId).toBe(req.id);
  });

  it("re-generating does not double-order the already-ordered balance", async () => {
    const { runId } = await planWithShortages();
    const req = await createRequisitionFromPlanRun(runId);
    await generatePosFromRequisition(req.id);
    const second = await generatePosFromRequisition(req.id);
    expect(second.created).toHaveLength(0); // nothing left with a supplier
    expect(await prisma.purchaseOrder.count()).toBe(1);
  });

  it("can be cancelled before ordering", async () => {
    const { runId } = await planWithShortages();
    const req = await createRequisitionFromPlanRun(runId);
    await cancelRequisition(req.id);
    expect((await getRequisition(req.id))!.status).toBe("CANCELLED");
    await expect(generatePosFromRequisition(req.id)).rejects.toThrow(/cancelled/i);
  });
});
