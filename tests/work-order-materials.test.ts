import { describe, it, expect, beforeEach } from "vitest";
import {
  createBom,
  submitBomForApproval,
  approveBom,
} from "@/lib/services/bom";
import {
  createWorkOrder,
  issueWorkOrderMaterials,
  consumeWorkOrderMaterials,
  returnWorkOrderMaterials,
  scrapWorkOrderMaterials,
  receiveWorkOrderFG,
  releaseWorkOrder,
  getWorkOrder,
} from "@/lib/services/work-order";
import { availableQty } from "@/lib/services/reservations";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

// FG qty 5 needs 10×C1 (@10) + 5×C2 (@20).
async function setup(suffix: string) {
  const wh = await makeWarehouse(`SRC-${suffix}`);
  const fgWh = await makeWarehouse(`FG-${suffix}`);
  const fg = await makeItem(`FG-${suffix}`, 0);
  const c1 = await makeItem(`C1-${suffix}`, 10);
  const c2 = await makeItem(`C2-${suffix}`, 20);
  await stockIn(c1.id, wh.id, 100, 10);
  await stockIn(c2.id, wh.id, 100, 20);
  const { id: bomId } = await createBom({
    itemId: fg.id,
    quantity: 1,
    remarks: "",
    items: [
      { itemId: c1.id, qty: 2, rate: 10 },
      { itemId: c2.id, qty: 1, rate: 20 },
    ],
  });
  await submitBomForApproval(bomId);
  await approveBom(bomId);
  const wo = await createWorkOrder({
    bomId,
    qty: 5,
    sourceWarehouseId: wh.id,
    fgWarehouseId: fgWh.id,
    useMultiLevelBom: true,
  });
  return { wo, wh, fgWh, fg, c1, c2 };
}

function byCode<T extends { itemCode: string }>(items: T[]): Record<string, T> {
  return Object.fromEntries(items.map((i) => [i.itemCode, i]));
}

describe("work order issue vs consumption (P1-4)", () => {
  beforeEach(resetDb);

  it("returns unused issued material to stores and backs value out of WIP", async () => {
    const { wo, wh, c1 } = await setup("RET");
    await issueWorkOrderMaterials(wo.id); // issues 10×C1, 5×C2 → WIP 200
    expect((await availableQty(c1.id, wh.id)).onHand).toBe(90);

    await returnWorkOrderMaterials(wo.id, [{ itemId: c1.id, qty: 3 }]);

    const w = await getWorkOrder(wo.id);
    const c1row = byCode(w!.items)["C1-RET"];
    expect(c1row.issuedQty).toBe(10);
    expect(c1row.returnedQty).toBe(3);
    expect((await availableQty(c1.id, wh.id)).onHand).toBe(93); // back in stores
    expect(w!.consumedValue).toBe(170); // 200 − 3×10
  });

  it("records consumption without moving stock", async () => {
    const { wo, c1 } = await setup("CON");
    await issueWorkOrderMaterials(wo.id);
    await consumeWorkOrderMaterials(wo.id, [{ itemId: c1.id, qty: 7 }]);
    const w = await getWorkOrder(wo.id);
    const c1row = byCode(w!.items)["C1-CON"];
    expect(c1row.consumedQty).toBe(7);
    expect(c1row.issuedQty).toBe(10);
  });

  it("records scrap of issued material", async () => {
    const { wo, c1 } = await setup("SCR");
    await issueWorkOrderMaterials(wo.id);
    await scrapWorkOrderMaterials(wo.id, [{ itemId: c1.id, qty: 2 }]);
    const w = await getWorkOrder(wo.id);
    expect(byCode(w!.items)["C1-SCR"].scrapQty).toBe(2);
  });

  it("can't return/consume/scrap more than the unused issued qty", async () => {
    const { wo, c1 } = await setup("CAP");
    await issueWorkOrderMaterials(wo.id);
    await consumeWorkOrderMaterials(wo.id, [{ itemId: c1.id, qty: 8 }]);
    // only 2 of C1 remain unused (10 issued − 8 consumed)
    await expect(
      returnWorkOrderMaterials(wo.id, [{ itemId: c1.id, qty: 5 }]),
    ).rejects.toThrow(/unused/i);
  });

  it("final FG receipt backflushes consumption to match issued", async () => {
    const { wo } = await setup("BF");
    await releaseWorkOrder(wo.id);
    await issueWorkOrderMaterials(wo.id);
    await receiveWorkOrderFG(wo.id); // final receipt of all 5
    const w = await getWorkOrder(wo.id);
    expect(w!.status).toBe("COMPLETED");
    const c1row = byCode(w!.items)["C1-BF"];
    expect(c1row.issuedQty).toBe(10);
    expect(c1row.consumedQty).toBe(10); // backflushed on final receipt
    expect(round6(c1row.variance)).toBe(0);
  });
});
