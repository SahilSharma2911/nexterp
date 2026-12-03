import { describe, it, expect, beforeEach } from "vitest";
import { createBom } from "@/lib/services/bom";
import { bomRequirement } from "@/lib/services/material-planning";
import { resetDb, makeItem } from "./helpers";

describe("BOM scrap factor in planning (P1-7)", () => {
  beforeEach(resetDb);

  it("inflates the gross requirement by the scrap factor", async () => {
    const fg = await makeItem("SCRAP-FG", 0);
    const c1 = await makeItem("SCRAP-C1", 10);
    const c2 = await makeItem("SCRAP-C2", 20);
    const { id } = await createBom({
      itemId: fg.id,
      quantity: 1,
      remarks: "",
      items: [
        { itemId: c1.id, qty: 2, scrapPct: 10, rate: 10 }, // 10% scrap
        { itemId: c2.id, qty: 1, scrapPct: 0, rate: 20 }, // no scrap
      ],
    });

    const r = await bomRequirement(id, 10);
    const byCode = Object.fromEntries(r.lines.map((l) => [l.itemCode, l]));
    expect(byCode["SCRAP-C1"].required).toBe(22); // 2 × 10 × 1.1
    expect(byCode["SCRAP-C2"].required).toBe(10); // 1 × 10 × 1.0
  });
});
