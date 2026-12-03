import { describe, it, expect, beforeEach } from "vitest";
import {
  createBom,
  submitBomForApproval,
  approveBom,
} from "@/lib/services/bom";
import {
  bomRequirement,
  saveMaterialPlanRun,
  listMaterialPlanRuns,
  getMaterialPlanRun,
} from "@/lib/services/material-planning";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

async function approvedBom() {
  const fg = await makeItem("FG-MP", 0);
  const c1 = await makeItem("C1-MP", 10);
  const c2 = await makeItem("C2-MP", 20);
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
  return { id, fg, c1, c2 };
}

describe("material planning (MRP)", () => {
  beforeEach(resetDb);

  it("computes requirements, buildable qty and shortages", async () => {
    const wh = await makeWarehouse("Depot");
    const { id, c1, c2 } = await approvedBom();
    await stockIn(c1.id, wh.id, 10, 10); // plenty
    await stockIn(c2.id, wh.id, 1, 20); // scarce

    const r = await bomRequirement(id, 3);
    expect(r.targetQty).toBe(3);
    // buildable = min(floor(10/2)=5, floor(1/1)=1) = 1
    expect(r.buildable).toBe(1);
    expect(r.anyShortage).toBe(true);

    const byCode = Object.fromEntries(r.lines.map((l) => [l.itemCode, l]));
    expect(byCode["C1-MP"].required).toBe(6);
    expect(byCode["C1-MP"].shortage).toBe(0);
    expect(byCode["C2-MP"].required).toBe(3);
    expect(byCode["C2-MP"].available).toBe(1);
    expect(byCode["C2-MP"].shortage).toBe(2);
    expect(r.totalShortageValue).toBe(40); // 2 × 20
  });

  it("no shortage + higher buildable when stock is ample", async () => {
    const wh = await makeWarehouse("Depot");
    const { id, c1, c2 } = await approvedBom();
    await stockIn(c1.id, wh.id, 100, 10);
    await stockIn(c2.id, wh.id, 100, 20);
    const r = await bomRequirement(id, 5);
    expect(r.anyShortage).toBe(false);
    expect(r.buildable).toBe(50); // min(floor(100/2), floor(100/1)) = 50
  });

  it("reserved stock reduces availability", async () => {
    const wh = await makeWarehouse("Depot");
    const { id, c1, c2 } = await approvedBom();
    await stockIn(c1.id, wh.id, 10, 10);
    await stockIn(c2.id, wh.id, 10, 20);
    // reserve 8 of c2 → available 2
    const { createReservation } = await import("@/lib/services/reservations");
    await createReservation({ itemId: c2.id, warehouseId: wh.id, qty: 8 });
    const r = await bomRequirement(id, 3);
    const c2line = r.lines.find((l) => l.itemCode === "C2-MP")!;
    expect(c2line.available).toBe(2); // 10 − 8 reserved
    expect(c2line.shortage).toBe(1); // need 3, have 2
  });

  it("freezes a plan-run snapshot with its lines", async () => {
    const wh = await makeWarehouse("Depot");
    const { id, c2 } = await approvedBom();
    await stockIn(c2.id, wh.id, 1, 20); // scarce → C2 short

    const { id: runId } = await saveMaterialPlanRun({
      bomId: id,
      targetQty: 3,
      warehouseId: wh.id,
      runBy: "planner@seeka.test",
      note: "Mar build",
    });

    const list = await listMaterialPlanRuns();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(runId);
    expect(list[0].targetQty).toBe(3);
    expect(list[0].runBy).toBe("planner@seeka.test");
    expect(list[0].anyShortage).toBe(true);
    expect(list[0].warehouseName).toBe("Depot");

    const run = await getMaterialPlanRun(runId);
    expect(run).not.toBeNull();
    expect(run!.note).toBe("Mar build");
    expect(run!.lines.length).toBeGreaterThan(0);
    const c2line = run!.lines.find((l) => l.itemCode === "C2-MP")!;
    expect(c2line.required).toBe(3);
    expect(c2line.available).toBe(1);
    expect(c2line.netShortage).toBe(2);
  });

  it("snapshot is immutable — later stock moves don't change it", async () => {
    const wh = await makeWarehouse("Depot");
    const { id, c1, c2 } = await approvedBom();
    await stockIn(c2.id, wh.id, 1, 20);
    const { id: runId } = await saveMaterialPlanRun({ bomId: id, targetQty: 3 });

    // top up stock AFTER the snapshot
    await stockIn(c1.id, wh.id, 100, 10);
    await stockIn(c2.id, wh.id, 100, 20);

    const run = await getMaterialPlanRun(runId);
    const c2line = run!.lines.find((l) => l.itemCode === "C2-MP")!;
    expect(c2line.available).toBe(1); // still the frozen value
    expect(c2line.netShortage).toBe(2);
  });
});
