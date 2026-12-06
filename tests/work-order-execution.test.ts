import { describe, it, expect, beforeEach } from "vitest";
import {
  createBom,
  submitBomForApproval,
  approveBom,
} from "@/lib/services/bom";
import {
  createWorkOrder,
  releaseWorkOrder,
  issueWorkOrderMaterials,
  receiveWorkOrderFG,
  getWorkOrder,
  cancelWorkOrder,
} from "@/lib/services/work-order";
import { availableQty } from "@/lib/services/reservations";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

// FG = 1 unit needs 2×C1 (@10) + 1×C2 (@20) → standard material cost 40/unit.
async function setup(suffix: string, c1Qty = 100, c2Qty = 100) {
  const wh = await makeWarehouse(`SRC-${suffix}`);
  const fgWh = await makeWarehouse(`FG-${suffix}`);
  const fg = await makeItem(`FG-${suffix}`, 0);
  const c1 = await makeItem(`C1-${suffix}`, 10);
  const c2 = await makeItem(`C2-${suffix}`, 20);
  await stockIn(c1.id, wh.id, c1Qty, 10);
  await stockIn(c2.id, wh.id, c2Qty, 20);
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

describe("work order execution (B5)", () => {
  beforeEach(resetDb);

  it("release reserves each component and lowers availability", async () => {
    const { wo, wh, c1, c2 } = await setup("REL");
    const res = await releaseWorkOrder(wo.id);
    expect(res.shortages).toHaveLength(0);

    // qty 5 → needs 10×C1, 5×C2
    expect((await availableQty(c1.id, wh.id)).available).toBe(90);
    expect((await availableQty(c2.id, wh.id)).available).toBe(95);

    const w = await getWorkOrder(wo.id);
    expect(w!.materialsReserved).toBe(true);
    expect(w!.status).toBe("IN_PROCESS");
    const byCode = Object.fromEntries(w!.items.map((i) => [i.itemCode, i]));
    expect(byCode["C1-REL"].reservedQty).toBe(10);
    expect(byCode["C2-REL"].reservedQty).toBe(5);
  });

  it("reports a shortage when stock can't cover the full requirement", async () => {
    // only 6 of C1 on hand, need 10
    const { wo } = await setup("SHORT", 6, 100);
    const res = await releaseWorkOrder(wo.id);
    expect(res.shortages.length).toBe(1);
    expect(res.shortages[0].itemCode).toBe("C1-SHORT");
    expect(res.shortages[0].reserved).toBe(6);
    expect(res.shortages[0].needed).toBe(10);
  });

  it("issue consumes stock, frees the reservation and accrues WIP value", async () => {
    const { wo, wh, c1, c2 } = await setup("ISS");
    await releaseWorkOrder(wo.id);
    await issueWorkOrderMaterials(wo.id); // issue everything outstanding

    // on-hand down by full requirement; reservation freed so available == on-hand
    const a1 = await availableQty(c1.id, wh.id);
    const a2 = await availableQty(c2.id, wh.id);
    expect(a1.onHand).toBe(90);
    expect(a1.reserved).toBe(0);
    expect(a1.available).toBe(90);
    expect(a2.onHand).toBe(95);
    expect(a2.reserved).toBe(0);

    const w = await getWorkOrder(wo.id);
    const byCode = Object.fromEntries(w!.items.map((i) => [i.itemCode, i]));
    // issue moves material to WIP (issuedQty); consumption is confirmed later
    expect(byCode["C1-ISS"].issuedQty).toBe(10);
    expect(byCode["C2-ISS"].issuedQty).toBe(5);
    expect(byCode["C1-ISS"].consumedQty).toBe(0);
    expect(byCode["C1-ISS"].reservedQty).toBe(0);
    // WIP value = 10×10 + 5×20 = 200
    expect(w!.consumedValue).toBe(200);
    expect(w!.receivedValue).toBe(0);
  });

  it("formal flow: release → issue → receive completes and nets WIP to zero", async () => {
    const { wo, fg, fgWh } = await setup("FLOW");
    await releaseWorkOrder(wo.id);
    await issueWorkOrderMaterials(wo.id);
    await receiveWorkOrderFG(wo.id); // receive all 5

    const w = await getWorkOrder(wo.id);
    expect(w!.status).toBe("COMPLETED");
    expect(w!.producedQty).toBe(5);
    expect(round6(w!.consumedValue - w!.receivedValue)).toBe(0);
    expect(w!.materialsReserved).toBe(false);

    // 5 FG received, total value 200 → rate 40
    const bin = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: fg.id, warehouseId: fgWh.id } },
    });
    expect(bin!.actualQty).toBe(5);
  });

  it("partial issue then partial receive values FG and leaves WIP", async () => {
    const { wo } = await setup("PART");
    // issue only what's needed for 2 units: 4×C1, 2×C2 → value 80
    const w0 = await getWorkOrder(wo.id);
    const c1 = w0!.items.find((i) => i.itemCode === "C1-PART")!;
    const c2 = w0!.items.find((i) => i.itemCode === "C2-PART")!;
    await issueWorkOrderMaterials(wo.id, [
      { itemId: c1.itemId, qty: 4 },
      { itemId: c2.itemId, qty: 2 },
    ]);
    await receiveWorkOrderFG(wo.id, 2);

    const w = await getWorkOrder(wo.id);
    expect(w!.status).toBe("IN_PROCESS");
    expect(w!.producedQty).toBe(2);
    expect(w!.consumedValue).toBe(80);
    // 2 units should absorb 80 of WIP → WIP ~0
    expect(round6(w!.consumedValue - w!.receivedValue)).toBe(0);
  });

  it("backflush finish still works and completes in one shot", async () => {
    const { wo, fg, fgWh } = await setup("BF");
    await import("@/lib/services/work-order").then((m) =>
      m.finishWorkOrder(wo.id),
    );
    const w = await getWorkOrder(wo.id);
    expect(w!.status).toBe("COMPLETED");
    expect(w!.producedQty).toBe(5);
    const bin = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: fg.id, warehouseId: fgWh.id } },
    });
    expect(bin!.actualQty).toBe(5);
  });

  it("quality inspection: accepted units stock, rejected are recorded not stocked", async () => {
    const { wo, fg, fgWh } = await setup("QC");
    await releaseWorkOrder(wo.id);
    await issueWorkOrderMaterials(wo.id);

    // inspect: 3 pass, 2 fail QC
    await receiveWorkOrderFG(wo.id, 3, 2);

    const w = await getWorkOrder(wo.id);
    expect(w!.producedQty).toBe(3); // only accepted count as produced
    expect(w!.rejectedQty).toBe(2);
    expect(w!.status).toBe("IN_PROCESS"); // 3 of 5 good units

    // finished stock holds the 3 accepted, not the 2 rejected
    const bin = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: fg.id, warehouseId: fgWh.id } },
    });
    expect(bin!.actualQty).toBe(3);
  });

  it("quality inspection: an all-reject batch stocks nothing", async () => {
    const { wo, fg, fgWh } = await setup("QC2");
    await releaseWorkOrder(wo.id);
    await issueWorkOrderMaterials(wo.id);

    await receiveWorkOrderFG(wo.id, 0, 2); // 0 accepted, 2 rejected

    const w = await getWorkOrder(wo.id);
    expect(w!.producedQty).toBe(0);
    expect(w!.rejectedQty).toBe(2);
    const bin = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: fg.id, warehouseId: fgWh.id } },
    });
    expect(bin).toBeNull(); // nothing stocked
  });

  it("cancel releases component holds", async () => {
    const { wo, wh, c1 } = await setup("CAN");
    await releaseWorkOrder(wo.id);
    expect((await availableQty(c1.id, wh.id)).available).toBe(90);
    await cancelWorkOrder(wo.id);
    const w = await getWorkOrder(wo.id);
    expect(w!.status).toBe("CANCELLED");
    expect((await availableQty(c1.id, wh.id)).available).toBe(100); // hold freed
  });
});
