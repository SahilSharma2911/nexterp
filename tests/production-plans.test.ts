import { describe, it, expect, beforeEach } from "vitest";
import {
  createBom,
  submitBomForApproval,
  approveBom,
} from "@/lib/services/bom";
import {
  createProductionPlan,
  getProductionPlan,
  updateProductionPlan,
  generateWorkOrders,
  cancelProductionPlan,
  deleteProductionPlan,
  createProductionPlanFromRun,
} from "@/lib/services/production-plans";
import { saveMaterialPlanRun } from "@/lib/services/material-planning";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

async function approvedBom(suffix: string) {
  const fg = await makeItem(`FG-${suffix}`, 0);
  const c1 = await makeItem(`C1-${suffix}`, 10);
  const c2 = await makeItem(`C2-${suffix}`, 20);
  const { id } = await createBom({
    itemId: fg.id,
    quantity: 1,
    remarks: "",
    items: [
      { itemId: c1.id, qty: 2, rate: 10 },
      { itemId: c2.id, qty: 1, rate: 20 },
    ],
  });
  await submitBomForApproval(id);
  await approveBom(id);
  return { bomId: id, fg, c1, c2 };
}

describe("production plans", () => {
  beforeEach(resetDb);

  it("'proceed to production' from a material plan run creates a matching plan", async () => {
    const wh = await makeWarehouse("Plant-PR");
    const { bomId, fg } = await approvedBom("FROMRUN");
    const { id: runId } = await saveMaterialPlanRun({
      bomId,
      targetQty: 25,
      warehouseId: wh.id,
    });

    const { id } = await createProductionPlanFromRun(runId);
    const plan = await getProductionPlan(id);
    expect(plan!.items).toHaveLength(1);
    expect(plan!.items[0].itemId).toBe(fg.id);
    expect(plan!.items[0].bomId).toBe(bomId);
    expect(plan!.items[0].qty).toBe(25);
  });

  it("auto-resolves the approved BOM and aggregates requirements", async () => {
    const wh = await makeWarehouse("Plant");
    const { fg, c1, c2 } = await approvedBom("PP1");
    await stockIn(c1.id, wh.id, 10, 10); // plenty
    await stockIn(c2.id, wh.id, 1, 20); // scarce

    const { id } = await createProductionPlan({
      fromDate: "",
      toDate: "",
      remarks: "Q1 run",
      items: [{ itemId: fg.id, bomId: "", qty: 3 }],
    });

    const plan = await getProductionPlan(id);
    expect(plan).not.toBeNull();
    expect(plan!.name).toMatch(/^PLAN-\d{4}-\d{4}$/);
    expect(plan!.items[0].bomId).toBeTruthy(); // resolved automatically
    expect(plan!.totalLines).toBe(1);

    const byCode = Object.fromEntries(
      plan!.requirements.map((r) => [r.itemCode, r]),
    );
    expect(byCode["C1-PP1"].required).toBe(6);
    expect(byCode["C2-PP1"].required).toBe(3);
    expect(byCode["C2-PP1"].shortage).toBe(2); // need 3, have 1
    expect(plan!.anyShortage).toBe(true);
  });

  it("sums requirements across multiple lines of the same material", async () => {
    const wh = await makeWarehouse("Plant");
    const a = await approvedBom("PPA");
    // second FG that reuses nothing; just verify per-line summation on its own
    const { id } = await createProductionPlan({
      fromDate: "",
      toDate: "",
      remarks: "",
      items: [
        { itemId: a.fg.id, bomId: "", qty: 2 },
        { itemId: a.fg.id, bomId: "", qty: 3 },
      ],
    });
    await stockIn(a.c1.id, wh.id, 100, 10);
    await stockIn(a.c2.id, wh.id, 100, 20);
    const plan = await getProductionPlan(id);
    const byCode = Object.fromEntries(
      plan!.requirements.map((r) => [r.itemCode, r]),
    );
    expect(byCode["C1-PPA"].required).toBe(10); // (2+3) × 2
    expect(byCode["C2-PPA"].required).toBe(5); // (2+3) × 1
    expect(plan!.anyShortage).toBe(false);
  });

  it("generates one work order per line and marks the plan submitted", async () => {
    await makeWarehouse("Plant");
    const { fg } = await approvedBom("PP2");
    const { id } = await createProductionPlan({
      fromDate: "",
      toDate: "",
      remarks: "",
      items: [{ itemId: fg.id, bomId: "", qty: 4 }],
    });

    const res = await generateWorkOrders(id);
    expect(res.created).toBe(1);
    expect(res.errors).toHaveLength(0);

    const plan = await getProductionPlan(id);
    expect(plan!.status).toBe("SUBMITTED");
    expect(plan!.generatedCount).toBe(1);
    expect(plan!.items[0].workOrderId).toBeTruthy();

    // re-running does not double up
    const again = await generateWorkOrders(id);
    expect(again.created).toBe(0);
  });

  it("reports an error for a line without an approved BOM", async () => {
    const orphan = await makeItem("ORPHAN-PP", 0);
    const { id } = await createProductionPlan({
      fromDate: "",
      toDate: "",
      remarks: "",
      items: [{ itemId: orphan.id, bomId: "", qty: 1 }],
    });
    const res = await generateWorkOrders(id);
    expect(res.created).toBe(0);
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it("blocks edits once the plan is no longer a draft", async () => {
    const { fg } = await approvedBom("PP3");
    const { id } = await createProductionPlan({
      fromDate: "",
      toDate: "",
      remarks: "",
      items: [{ itemId: fg.id, bomId: "", qty: 1 }],
    });
    await generateWorkOrders(id); // → SUBMITTED
    await expect(
      updateProductionPlan(id, {
        fromDate: "",
        toDate: "",
        remarks: "nope",
        items: [{ itemId: fg.id, bomId: "", qty: 2 }],
      }),
    ).rejects.toThrow(/draft/i);
  });

  it("cancels a plan", async () => {
    const { fg } = await approvedBom("PP4");
    const { id } = await createProductionPlan({
      fromDate: "",
      toDate: "",
      remarks: "",
      items: [{ itemId: fg.id, bomId: "", qty: 1 }],
    });
    await cancelProductionPlan(id);
    const plan = await getProductionPlan(id);
    expect(plan!.status).toBe("CANCELLED");
  });

  it("names don't collide after a plan is deleted", async () => {
    const { fg } = await approvedBom("PP5");
    const line = [{ itemId: fg.id, bomId: "", qty: 1 }];
    const a = await createProductionPlan({ fromDate: "", toDate: "", remarks: "", items: line });
    const b = await createProductionPlan({ fromDate: "", toDate: "", remarks: "", items: line });
    expect(a.name).not.toBe(b.name);
    // Delete the first → a count-based name would reuse b's number and collide.
    await deleteProductionPlan(a.id);
    const c = await createProductionPlan({ fromDate: "", toDate: "", remarks: "", items: line });
    expect(c.name).not.toBe(b.name);
  });
});
