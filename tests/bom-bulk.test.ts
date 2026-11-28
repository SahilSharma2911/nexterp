import { describe, it, expect, beforeEach } from "vitest";
import { bulkCreateBoms, listBoms, getBom } from "@/lib/services/bom";
import { resetDb, makeItem } from "./helpers";

const list = () => listBoms({ page: 1, limit: 50, search: "", sort: "" }, {});

describe("bulkCreateBoms", () => {
  beforeEach(resetDb);

  it("creates one BOM per finished item, grouping component rows", async () => {
    const s1 = await makeItem("SEEKA-S1", 0);
    const x2 = await makeItem("SEEKA-X2", 0);
    const batt = await makeItem("BATTERY-48V", 25000);
    const motor = await makeItem("MOTOR-1KW", 8000);
    const tyre = await makeItem("TYRE-90", 1200);

    const res = await bulkCreateBoms([
      { finishedCode: "SEEKA-S1", finishedQty: 1, componentCode: "BATTERY-48V", qty: 1, rate: 25000 },
      { finishedCode: "SEEKA-S1", finishedQty: 1, componentCode: "MOTOR-1KW", qty: 1, rate: 8000 },
      { finishedCode: "SEEKA-S1", finishedQty: 1, componentCode: "TYRE-90", qty: 2, rate: 1200 },
      { finishedCode: "SEEKA-X2", finishedQty: 1, componentCode: "BATTERY-48V", qty: 1 },
    ]);

    expect(res.created).toBe(2);
    expect(res.errors).toHaveLength(0);
    const all = await list();
    expect(all.total).toBe(2);

    const s1Bom = all.rows.find((b) => b.itemCode === "SEEKA-S1")!;
    expect(s1Bom.componentCount).toBe(3);

    // unused ids kept referenced to avoid lint noise
    expect([s1.id, x2.id, batt.id, motor.id, tyre.id].every(Boolean)).toBe(true);
  });

  it("falls back to the component's valuation rate when rate is omitted", async () => {
    await makeItem("FG-1", 0);
    await makeItem("COMP-1", 500);
    const res = await bulkCreateBoms([
      { finishedCode: "FG-1", finishedQty: 1, componentCode: "COMP-1", qty: 2 },
    ]);
    expect(res.created).toBe(1);
    const bom = (await list()).rows[0];
    const detail = await getBom(bom.id);
    expect(detail?.items[0].rate).toBe(500);
    expect(detail?.items[0].amount).toBe(1000);
  });

  it("matches item codes case-insensitively", async () => {
    await makeItem("FG-CASE", 0);
    await makeItem("Comp-Mixed", 100);
    const res = await bulkCreateBoms([
      { finishedCode: "fg-case", finishedQty: 1, componentCode: "comp-mixed", qty: 1 },
    ]);
    expect(res.created).toBe(1);
    expect(res.errors).toHaveLength(0);
  });

  it("reports unknown finished and component codes without aborting the batch", async () => {
    await makeItem("GOOD-FG", 0);
    await makeItem("GOOD-COMP", 10);
    const res = await bulkCreateBoms([
      { finishedCode: "GOOD-FG", finishedQty: 1, componentCode: "GOOD-COMP", qty: 1 },
      { finishedCode: "MISSING-FG", finishedQty: 1, componentCode: "GOOD-COMP", qty: 1 },
      { finishedCode: "GOOD-FG", finishedQty: 1, componentCode: "NOPE", qty: 1 },
    ]);
    // GOOD-FG group has a bad component row, so the whole group is skipped;
    // MISSING-FG is skipped too. Net: 0 created, 2 error groups.
    expect(res.created).toBe(0);
    expect(res.errors.length).toBeGreaterThanOrEqual(2);
  });

  it("rejects a component that equals the finished item", async () => {
    await makeItem("SELF", 100);
    const res = await bulkCreateBoms([
      { finishedCode: "SELF", finishedQty: 1, componentCode: "SELF", qty: 1 },
    ]);
    expect(res.created).toBe(0);
    expect(res.errors[0]).toMatch(/finished item/i);
  });
});
