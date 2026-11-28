import { describe, it, expect, beforeEach } from "vitest";
import {
  createStorageBin,
  updateStorageBin,
  deleteStorageBin,
  getStorageBinById,
  listStorageBins,
  storageBinOptions,
} from "@/lib/services/storage-bins";
import { createRack } from "@/lib/services/racks";
import { createItem, getItemById } from "@/lib/services/items";
import { emptyItem } from "@/features/items/schema";
import { prisma } from "@/lib/prisma";
import { resetDb, makeWarehouse } from "./helpers";

const list = (filters = {}) =>
  listStorageBins({ page: 1, limit: 20, search: "", sort: "" }, filters);

async function makeRack(name = "Depot", code = "A") {
  const wh = await makeWarehouse(name);
  const rack = await createRack({ code, warehouseId: wh.id, disabled: false });
  return { wh, rack };
}

describe("storage-bins service", () => {
  beforeEach(resetDb);

  it("creates a bin and derives its warehouse from the rack", async () => {
    const { rack } = await makeRack("Depot", "A");
    const b = await createStorageBin({
      code: "A-1",
      name: "slot 1",
      rackId: rack.id,
      disabled: false,
    });
    expect(b.code).toBe("A-1");
    expect(b.rackCode).toBe("A");
    expect(b.warehouseName).toBe("Depot");
    expect(b.itemCount).toBe(0);
  });

  it("rejects a duplicate bin code on the same rack", async () => {
    const { rack } = await makeRack();
    await createStorageBin({ code: "A-1", rackId: rack.id, disabled: false });
    await expect(
      createStorageBin({ code: "a-1", rackId: rack.id, disabled: false }),
    ).rejects.toThrow(/already exists/i);
  });

  it("filters by rack and warehouse", async () => {
    const { wh, rack } = await makeRack("Main", "A");
    const rack2 = await createRack({
      code: "B",
      warehouseId: wh.id,
      disabled: false,
    });
    await createStorageBin({ code: "A-1", rackId: rack.id, disabled: false });
    await createStorageBin({ code: "B-1", rackId: rack2.id, disabled: false });
    expect((await list({ rackId: rack.id })).total).toBe(1);
    expect((await list({ warehouseId: wh.id })).total).toBe(2);
  });

  it("counts items placed in the bin and blocks delete while occupied", async () => {
    const { rack } = await makeRack();
    const b = await createStorageBin({
      code: "A-1",
      rackId: rack.id,
      disabled: false,
    });
    await createItem({
      ...emptyItem,
      itemCode: "PART-1",
      itemName: "Part One",
      storageBinId: b.id,
    });
    const withItem = await getStorageBinById(b.id);
    expect(withItem?.itemCount).toBe(1);
    await expect(deleteStorageBin(b.id)).rejects.toThrow(/items are stored/i);
  });

  it("deletes an empty bin", async () => {
    const { rack } = await makeRack();
    const b = await createStorageBin({
      code: "A-1",
      rackId: rack.id,
      disabled: false,
    });
    await deleteStorageBin(b.id);
    expect(await getStorageBinById(b.id)).toBeNull();
  });

  it("moving a bin to another rack re-derives the warehouse", async () => {
    const w1 = await makeWarehouse("W1");
    const w2 = await makeWarehouse("W2");
    const r1 = await createRack({ code: "A", warehouseId: w1.id, disabled: false });
    const r2 = await createRack({ code: "Z", warehouseId: w2.id, disabled: false });
    const b = await createStorageBin({ code: "X", rackId: r1.id, disabled: false });
    const moved = await updateStorageBin(b.id, {
      code: "X",
      rackId: r2.id,
      disabled: false,
    });
    expect(moved.warehouseName).toBe("W2");
    expect(moved.rackCode).toBe("Z");
  });

  it("surfaces the item's storage location on the item record", async () => {
    const { rack } = await makeRack("Garage", "R2");
    const b = await createStorageBin({
      code: "R2-05",
      rackId: rack.id,
      disabled: false,
    });
    const item = await createItem({
      ...emptyItem,
      itemCode: "PART-2",
      itemName: "Part Two",
      storageBinId: b.id,
    });
    const fetched = await getItemById(item.id);
    expect(fetched?.storageBinId).toBe(b.id);
    expect(fetched?.storageLocation).toBe("Garage · R2 · R2-05");
  });

  it("builds a rich option label", async () => {
    const { rack } = await makeRack("Hub", "A");
    await createStorageBin({ code: "A-9", rackId: rack.id, disabled: false });
    const opts = await storageBinOptions();
    expect(opts[0].label).toBe("Hub · A · A-9");
    // ensure prisma is reachable for teardown symmetry
    expect(await prisma.storageBin.count()).toBe(1);
  });
});
