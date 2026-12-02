import { describe, it, expect, beforeEach } from "vitest";
import {
  createBom,
  submitBomForApproval,
  approveBom,
} from "@/lib/services/bom";
import { bomRequirement } from "@/lib/services/material-planning";
import { holdStock } from "@/lib/services/stock-status";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

// FG needs 1 × C2 per unit (+ 2 × C1, kept amply stocked so C2 is the variable).
async function bomWithC2() {
  const fg = await makeItem("FG-NET", 0);
  const c1 = await makeItem("C1-NET", 10);
  const c2 = await makeItem("C2-NET", 20);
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
  return { id, c1, c2 };
}

const setOrdered = (itemId: string, warehouseId: string, qty: number) =>
  prisma.bin.update({
    where: { itemId_warehouseId: { itemId, warehouseId } },
    data: { orderedQty: qty },
  });

describe("material planning netting (P1-2 · §9.3)", () => {
  beforeEach(resetDb);

  it("excludes held stock and nets against incoming PO supply", async () => {
    const wh = await makeWarehouse("Net-Depot");
    const { id, c1, c2 } = await bomWithC2();
    await stockIn(c1.id, wh.id, 100, 10); // ample
    await stockIn(c2.id, wh.id, 10, 20);
    await holdStock({ itemId: c2.id, warehouseId: wh.id, status: "BLOCKED", qty: 4 });
    await setOrdered(c2.id, wh.id, 2); // 2 incoming on an open PO

    const r = await bomRequirement(id, 10); // need 10 × C2
    const c2l = r.lines.find((l) => l.itemCode === "C2-NET")!;
    expect(c2l.required).toBe(10);
    expect(c2l.held).toBe(4);
    expect(c2l.eligibleOnHand).toBe(6); // 10 − 4 held
    expect(c2l.available).toBe(6); // 6 − 0 reserved
    expect(c2l.expectedReceipts).toBe(2);
    expect(c2l.shortage).toBe(4); // short now: 10 − 6
    expect(c2l.netShortage).toBe(2); // after incoming: 10 − 6 − 2
    expect(c2l.suggestedAction).toBe("Purchase");
    expect(r.anyNetShortage).toBe(true);
  });

  it("suggests 'Await receipt' when incoming fully covers the shortage", async () => {
    const wh = await makeWarehouse("Net-Depot2");
    const { id, c1, c2 } = await bomWithC2();
    await stockIn(c1.id, wh.id, 100, 10);
    await stockIn(c2.id, wh.id, 5, 20);
    await setOrdered(c2.id, wh.id, 10); // plenty incoming

    const r = await bomRequirement(id, 8); // need 8 × C2
    const c2l = r.lines.find((l) => l.itemCode === "C2-NET")!;
    expect(c2l.available).toBe(5);
    expect(c2l.shortage).toBe(3); // short now
    expect(c2l.netShortage).toBe(0); // incoming covers it
    expect(c2l.suggestedAction).toBe("Await receipt");
    expect(r.anyShortage).toBe(true);
    expect(r.anyNetShortage).toBe(false);
  });

  it("marks 'Available' when stock on hand is enough", async () => {
    const wh = await makeWarehouse("Net-Depot3");
    const { id, c1, c2 } = await bomWithC2();
    await stockIn(c1.id, wh.id, 100, 10);
    await stockIn(c2.id, wh.id, 50, 20);
    const r = await bomRequirement(id, 10);
    const c2l = r.lines.find((l) => l.itemCode === "C2-NET")!;
    expect(c2l.suggestedAction).toBe("Available");
    expect(r.anyShortage).toBe(false);
    expect(r.totalNetShortageValue).toBe(0);
  });
});
