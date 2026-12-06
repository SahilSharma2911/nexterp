import { describe, it, expect, beforeEach } from "vitest";
import {
  getBomDashboard,
  createBom,
  submitBomForApproval,
  approveBom,
} from "@/lib/services/bom";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

describe("BOM owner dashboard", () => {
  beforeEach(resetDb);

  it("rolls up counts, average cost, shortage, variance and utilization", async () => {
    const fg = await makeItem("FG-D", 0);
    const comp = await makeItem("COMP-D", 100);
    const { id } = await createBom({
      itemId: fg.id,
      quantity: 1,
      remarks: "",
      items: [{ itemId: comp.id, qty: 2, rate: 100 }],
    });

    // draft-only state
    let d = await getBomDashboard();
    expect(d.totalBoms).toBe(1);
    expect(d.approvedBoms).toBe(0);
    expect(d.draftPendingBoms).toBe(1);

    await submitBomForApproval(id);
    await approveBom(id, "mgr@seeka.app");

    d = await getBomDashboard();
    expect(d.approvedBoms).toBe(1);
    expect(d.draftPendingBoms).toBe(0);
    expect(d.avgBomCost).toBe(200); // 2 × 100 per unit
    expect(d.shortageComponents).toBe(1); // component has no stock
    expect(d.shortageNames).toHaveLength(1);
    expect(d.costVariance).toBe(0); // stored rate == current valuationRate
    expect(d.bomUtilizationPct).toBe(0); // not referenced by a plan/work order
    expect(d.bomsUsed).toBe(0);
  });

  it("clears the shortage once the component is in stock", async () => {
    const wh = await makeWarehouse("WH-BD");
    const fg = await makeItem("FG-S", 0);
    const comp = await makeItem("COMP-S", 50);
    await stockIn(comp.id, wh.id, 10, 50);
    const { id } = await createBom({
      itemId: fg.id,
      quantity: 1,
      remarks: "",
      items: [{ itemId: comp.id, qty: 1, rate: 50 }],
    });
    await submitBomForApproval(id);
    await approveBom(id);

    const d = await getBomDashboard();
    expect(d.shortageComponents).toBe(0);
  });
});
