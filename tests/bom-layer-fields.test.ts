import { describe, it, expect, beforeEach } from "vitest";
import {
  createBom,
  getBom,
  submitBomForApproval,
  approveBom,
  reviseBom,
} from "@/lib/services/bom";
import { resetDb, makeItem, makeWarehouse } from "./helpers";

describe("BOM Layer 1/2 fields (effective dates + component warehouse/remarks)", () => {
  beforeEach(resetDb);

  it("stores & returns effective dates, per-component issuing warehouse and remarks", async () => {
    const wh = await makeWarehouse("ISSUE-WH");
    const fg = await makeItem("FG-L", 0);
    const comp = await makeItem("COMP-L", 100);
    const { id } = await createBom({
      itemId: fg.id,
      quantity: 1,
      effectiveFrom: "2026-01-01",
      effectiveUntil: "2026-12-31",
      remarks: "v1",
      items: [
        { itemId: comp.id, qty: 2, rate: 100, warehouseId: wh.id, remarks: "prefer local" },
      ],
    });

    const b = await getBom(id);
    expect(b!.effectiveFrom?.slice(0, 10)).toBe("2026-01-01");
    expect(b!.effectiveUntil?.slice(0, 10)).toBe("2026-12-31");
    expect(b!.items[0].warehouseId).toBe(wh.id);
    expect(b!.items[0].warehouseName).toBe("ISSUE-WH");
    expect(b!.items[0].remarks).toBe("prefer local");
  });

  it("revising a BOM carries over dates, scrap, warehouse and remarks", async () => {
    const wh = await makeWarehouse("WH-R2");
    const fg = await makeItem("FG-R2", 0);
    const comp = await makeItem("COMP-R2", 50);
    const { id } = await createBom({
      itemId: fg.id,
      quantity: 1,
      effectiveFrom: "2026-02-02",
      items: [
        { itemId: comp.id, qty: 1, rate: 50, scrapPct: 10, warehouseId: wh.id, remarks: "note" },
      ],
    });
    await submitBomForApproval(id);
    await approveBom(id);

    const v2 = await reviseBom(id);
    const b2 = await getBom(v2.id);
    expect(b2!.effectiveFrom?.slice(0, 10)).toBe("2026-02-02");
    expect(b2!.items[0].scrapPct).toBe(10);
    expect(b2!.items[0].warehouseId).toBe(wh.id);
    expect(b2!.items[0].remarks).toBe("note");
  });
});
