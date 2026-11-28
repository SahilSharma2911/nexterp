import { describe, it, expect, beforeEach } from "vitest";
import {
  createRack,
  updateRack,
  deleteRack,
  getRackById,
  listRacks,
  rackOptions,
} from "@/lib/services/racks";
import { createStorageBin } from "@/lib/services/storage-bins";
import { resetDb, makeWarehouse } from "./helpers";

const list = (filters = {}) =>
  listRacks({ page: 1, limit: 20, search: "", sort: "" }, filters);

describe("racks service", () => {
  beforeEach(resetDb);

  it("creates a rack under a warehouse and resolves its name", async () => {
    const wh = await makeWarehouse("Depot");
    const r = await createRack({
      code: "A",
      name: "Front aisle",
      aisle: "1",
      warehouseId: wh.id,
      disabled: false,
    });
    expect(r.code).toBe("A");
    expect(r.warehouseName).toBe("Depot");
    expect(r.binCount).toBe(0);
  });

  it("rejects a duplicate code within the same warehouse (case-insensitive)", async () => {
    const wh = await makeWarehouse();
    await createRack({ code: "A", warehouseId: wh.id, disabled: false });
    await expect(
      createRack({ code: "a", warehouseId: wh.id, disabled: false }),
    ).rejects.toThrow(/already exists/i);
  });

  it("allows the same code in a different warehouse", async () => {
    const w1 = await makeWarehouse("W1");
    const w2 = await makeWarehouse("W2");
    await createRack({ code: "A", warehouseId: w1.id, disabled: false });
    const r2 = await createRack({ code: "A", warehouseId: w2.id, disabled: false });
    expect(r2.warehouseName).toBe("W2");
  });

  it("filters the list by warehouse and search", async () => {
    const w1 = await makeWarehouse("Alpha");
    const w2 = await makeWarehouse("Beta");
    await createRack({ code: "A1", warehouseId: w1.id, disabled: false });
    await createRack({ code: "B1", warehouseId: w2.id, disabled: false });
    expect((await list({ warehouseId: w1.id })).total).toBe(1);
    expect((await list()).total).toBe(2);
    const searched = await listRacks(
      { page: 1, limit: 20, search: "Beta", sort: "" },
      {},
    );
    expect(searched.total).toBe(1);
  });

  it("updates a rack and syncs its bins' warehouse when it moves", async () => {
    const w1 = await makeWarehouse("One");
    const w2 = await makeWarehouse("Two");
    const r = await createRack({ code: "A", warehouseId: w1.id, disabled: false });
    const bin = await createStorageBin({
      code: "A-1",
      rackId: r.id,
      disabled: false,
    });
    expect(bin.warehouseName).toBe("One");

    await updateRack(r.id, { code: "A", warehouseId: w2.id, disabled: false });
    const moved = await getRackById(r.id);
    expect(moved?.warehouseName).toBe("Two");
    // the bin's denormalised warehouse followed the rack
    const bins = await import("@/lib/services/storage-bins").then((m) =>
      m.getStorageBinById(bin.id),
    );
    expect(bins?.warehouseName).toBe("Two");
  });

  it("blocks delete when the rack still has bins", async () => {
    const wh = await makeWarehouse();
    const r = await createRack({ code: "A", warehouseId: wh.id, disabled: false });
    await createStorageBin({ code: "A-1", rackId: r.id, disabled: false });
    await expect(deleteRack(r.id)).rejects.toThrow(/has bins/i);
  });

  it("deletes a rack with no bins", async () => {
    const wh = await makeWarehouse();
    const r = await createRack({ code: "A", warehouseId: wh.id, disabled: false });
    await deleteRack(r.id);
    expect(await getRackById(r.id)).toBeNull();
  });

  it("exposes options filtered by warehouse", async () => {
    const w1 = await makeWarehouse("W1");
    const w2 = await makeWarehouse("W2");
    await createRack({ code: "A", warehouseId: w1.id, disabled: false });
    await createRack({ code: "B", warehouseId: w2.id, disabled: false });
    const all = await rackOptions();
    expect(all).toHaveLength(2);
    const onlyW1 = await rackOptions(w1.id);
    expect(onlyW1).toHaveLength(1);
    expect(onlyW1[0].label).toBe("W1 · A");
  });
});
