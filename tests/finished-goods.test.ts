import { describe, it, expect, beforeEach } from "vitest";
import { getFinishedGoods } from "@/lib/services/finished-goods";
import { createBom, submitBomForApproval, approveBom } from "@/lib/services/bom";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse } from "./helpers";

async function bomFor(itemId: string, compId: string) {
  const { id } = await createBom({
    itemId,
    quantity: 1,
    remarks: "",
    items: [{ itemId: compId, qty: 1, rate: 100 }],
  });
  await submitBomForApproval(id);
  await approveBom(id);
  return id;
}

describe("finished goods — produced via work orders", () => {
  beforeEach(resetDb);

  it("counts only work-order output, credited to the building department", async () => {
    const store = await makeWarehouse("ASSEMBLY-STORE");
    const fg = await makeItem("SCOOTER-X", 0);
    const comp = await makeItem("COMP-FG", 100);
    const bomId = await bomFor(fg.id, comp.id);

    // A department owns the production store (that's who built it).
    await prisma.department.create({
      data: { name: "Assembly Line", accessRole: "PRODUCTION", warehouseId: store.id },
    });
    // Two work orders produced from that store (3 + 2 = 5 built).
    await prisma.workOrder.create({
      data: { name: "WO-A", productionItemId: fg.id, bomId, qty: 5, producedQty: 3, sourceWarehouseId: store.id },
    });
    await prisma.workOrder.create({
      data: { name: "WO-B", productionItemId: fg.id, bomId, qty: 2, producedQty: 2, sourceWarehouseId: store.id },
    });

    const rows = await getFinishedGoods();
    const row = rows.find((r) => r.itemId === fg.id)!;
    expect(row).toBeTruthy();
    expect(row.totalProduced).toBe(5);
    expect(row.byDepartment).toEqual([{ name: "Assembly Line", qty: 5 }]);
  });

  it("shows zero built for a BoM item that was never produced", async () => {
    const fg = await makeItem("SCOOTER-Y", 0);
    const comp = await makeItem("COMP-FG2", 100);
    await bomFor(fg.id, comp.id);

    const rows = await getFinishedGoods();
    const row = rows.find((r) => r.itemId === fg.id)!;
    expect(row.totalProduced).toBe(0);
    expect(row.byDepartment).toEqual([]);
  });
});
