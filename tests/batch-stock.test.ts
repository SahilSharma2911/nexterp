import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  createBatch,
  deleteBatch,
  batchesForItem,
  batchByBarcode,
} from "@/lib/services/batches";
import {
  createStockEntry,
  submitStockEntry,
} from "@/lib/services/stock-entry";
import { allocateFefo, batchOnHand, postIssueFefo } from "@/lib/batch-stock";
import {
  createJobCard,
  completeJobCard,
  cancelJobCard,
} from "@/lib/services/job-cards";
import {
  resetDb,
  seedAccounts,
  makeWarehouse,
  makeItem,
  makeVehicle,
  stockIn,
  binQty,
} from "./helpers";

function batchItem(code = "BAT-1") {
  return prisma.item.create({
    data: {
      itemCode: code,
      itemName: `Batched ${code}`,
      valuationRate: 50,
      hasBatchNo: true,
    },
  });
}

const batchForm = (over: Record<string, unknown>) => ({
  itemId: "",
  warehouseId: "",
  batchNo: "L",
  barcode: "",
  mfgDate: "",
  expiryDate: "",
  qty: 0,
  quality: "ACCEPTED" as const,
  supplier: "",
  notes: "",
  ...over,
});

describe("batch stock + FEFO", () => {
  beforeEach(resetDb);

  it("creating a batch with a warehouse posts a real receipt", async () => {
    const wh = await makeWarehouse();
    const item = await batchItem();
    const b = await createBatch(
      batchForm({ itemId: item.id, warehouseId: wh.id, batchNo: "L1", qty: 30 }),
    );
    expect(b.onHand).toBe(30);
    expect(await binQty(item.id, wh.id)).toBe(30);
  });

  it("no warehouse → no stock movement (on-hand 0)", async () => {
    const item = await batchItem();
    const b = await createBatch(
      batchForm({ itemId: item.id, batchNo: "L0", qty: 10 }),
    );
    expect(b.onHand).toBe(0);
  });

  it("auto-generates a unique barcode per batch and resolves it by scan", async () => {
    const wh = await makeWarehouse();
    const item = await batchItem("MOTOR-X");
    const b = await createBatch(
      batchForm({ itemId: item.id, warehouseId: wh.id, batchNo: "LOT-9", qty: 5 }),
    );
    expect(b.barcode).toBe("MOTOR-X-LOT-9"); // <itemCode>-<batchNo>, globally unique
    const found = await batchByBarcode("MOTOR-X-LOT-9");
    expect(found?.id).toBe(b.id); // scanning resolves to exactly this lot
  });

  it("FEFO consumes the earliest-expiry lot first", async () => {
    const wh = await makeWarehouse();
    const item = await batchItem();
    const later = await createBatch(
      batchForm({
        itemId: item.id,
        warehouseId: wh.id,
        batchNo: "LATE",
        qty: 10,
        expiryDate: "2027-12-01",
      }),
    );
    const soon = await createBatch(
      batchForm({
        itemId: item.id,
        warehouseId: wh.id,
        batchNo: "SOON",
        qty: 10,
        expiryDate: "2026-12-01",
      }),
    );
    const res = await prisma.$transaction((tx) =>
      allocateFefo(tx, item.id, wh.id, 12),
    );
    expect(res.shortfall).toBe(0);
    expect(res.alloc[0].batchId).toBe(soon.id);
    expect(res.alloc[0].qty).toBe(10);
    expect(res.alloc[1].batchId).toBe(later.id);
    expect(res.alloc[1].qty).toBe(2);
  });

  it("FEFO reports shortfall beyond batch stock", async () => {
    const wh = await makeWarehouse();
    const item = await batchItem();
    await createBatch(
      batchForm({
        itemId: item.id,
        warehouseId: wh.id,
        batchNo: "ONLY",
        qty: 5,
      }),
    );
    const res = await prisma.$transaction((tx) =>
      allocateFefo(tx, item.id, wh.id, 8),
    );
    expect(res.shortfall).toBe(3);
    expect(res.alloc[0].qty).toBe(5);
  });

  it("job card completion consumes batches FEFO; cancel restores them", async () => {
    await seedAccounts();
    const wh = await makeWarehouse();
    const item = await batchItem();
    const early = await createBatch(
      batchForm({
        itemId: item.id,
        warehouseId: wh.id,
        batchNo: "EARLY",
        qty: 5,
        expiryDate: "2026-12-01",
      }),
    );
    const later = await createBatch(
      batchForm({
        itemId: item.id,
        warehouseId: wh.id,
        batchNo: "LATER",
        qty: 5,
        expiryDate: "2027-12-01",
      }),
    );
    const v = await makeVehicle("VIN-BATCH");
    const { id } = await createJobCard({
      vehicleId: v.id,
      warehouseId: wh.id,
      complaint: "",
      technician: "",
      odometer: 0,
      serviceDate: "2026-11-20",
      parts: [{ itemId: item.id, qty: 7, rate: 100 }],
      labor: [],
      photos: [],
      remarks: "",
    });
    await completeJobCard(id);

    let oh = await batchOnHand(item.id, wh.id);
    expect(oh.get(early.id)).toBe(0); // earliest fully consumed
    expect(oh.get(later.id)).toBe(3); // remainder from the next lot
    expect(await binQty(item.id, wh.id)).toBe(3);

    await cancelJobCard(id);
    oh = await batchOnHand(item.id, wh.id);
    expect(oh.get(early.id)).toBe(5); // lots restored to the exact batches
    expect(oh.get(later.id)).toBe(5);
    expect(await binQty(item.id, wh.id)).toBe(10);
  });

  it("postIssueFefo (generic issue helper) splits a batch-tracked issue across lots", async () => {
    const wh = await makeWarehouse();
    const item = await batchItem();
    const a = await createBatch(
      batchForm({ itemId: item.id, warehouseId: wh.id, batchNo: "A", qty: 4, expiryDate: "2026-11-01" }),
    );
    const b = await createBatch(
      batchForm({ itemId: item.id, warehouseId: wh.id, batchNo: "B", qty: 4, expiryDate: "2027-11-01" }),
    );
    const res = await prisma.$transaction((tx) =>
      postIssueFefo(
        tx,
        { itemId: item.id, warehouseId: wh.id, qty: 5, voucherType: "Test", voucherNo: "T1", postingAt: new Date() },
        true,
      ),
    );
    expect(res.alloc.map((x) => x.qty)).toEqual([4, 1]); // earliest lot fully, then next
    const oh = await batchOnHand(item.id, wh.id);
    expect(oh.get(a.id)).toBe(0);
    expect(oh.get(b.id)).toBe(3);
    expect(await binQty(item.id, wh.id)).toBe(3);
  });

  it("postIssueFefo falls back to a plain issue for non-batch items", async () => {
    const wh = await makeWarehouse();
    const item = await makeItem("PLAIN", 10);
    await stockIn(item.id, wh.id, 20, 10);
    const res = await prisma.$transaction((tx) =>
      postIssueFefo(
        tx,
        { itemId: item.id, warehouseId: wh.id, qty: 8, voucherType: "Test", voucherNo: "T2", postingAt: new Date() },
        false,
      ),
    );
    expect(res.alloc).toEqual([]);
    expect(await binQty(item.id, wh.id)).toBe(12);
  });

  it("a Stock Entry receipt into a batch creates the lot + posts on-hand", async () => {
    const wh = await makeWarehouse();
    const item = await batchItem();
    const se = await createStockEntry({
      purpose: "MATERIAL_RECEIPT",
      fromWarehouseId: null,
      toWarehouseId: wh.id,
      remarks: "",
      items: [
        {
          itemId: item.id,
          qty: 12,
          basicRate: 40,
          isFinishedItem: false,
          note: "",
          batchNo: "PO-LOT-1",
          batchExpiry: "2027-06-01",
        },
      ],
    });
    await submitStockEntry(se.id);

    const rows = await batchesForItem(item.id);
    expect(rows.length).toBe(1);
    expect(rows[0].batchNo).toBe("PO-LOT-1");
    expect(rows[0].onHand).toBe(12);
    expect(await binQty(item.id, wh.id)).toBe(12);
  });

  it("blocks deleting a batch that has stock movements", async () => {
    const wh = await makeWarehouse();
    const item = await batchItem();
    const b = await createBatch(
      batchForm({
        itemId: item.id,
        warehouseId: wh.id,
        batchNo: "LOCK",
        qty: 5,
      }),
    );
    await expect(deleteBatch(b.id)).rejects.toThrow(/stock movements/);
  });
});

describe("batch quality gating", () => {
  beforeEach(resetDb);

  it("FEFO skips held (blocked/quarantine) batches", async () => {
    const wh = await makeWarehouse("D");
    const item = await batchItem("CELL-Q");
    const good = await createBatch(
      batchForm({ itemId: item.id, warehouseId: wh.id, batchNo: "GOOD", qty: 10 }),
    );
    const bad = await createBatch(
      batchForm({ itemId: item.id, warehouseId: wh.id, batchNo: "BLK", qty: 10 }),
    );
    await prisma.batch.update({ where: { id: bad.id }, data: { quality: "BLOCKED" } });

    const res = await prisma.$transaction((tx) =>
      allocateFefo(tx, item.id, wh.id, 15),
    );
    // only the ACCEPTED lot is allocatable; the blocked 10 are held out
    expect(res.alloc.map((a) => a.batchNo)).toEqual(["GOOD"]);
    expect(res.alloc[0].qty).toBe(10);
    expect(res.shortfall).toBe(5);
    expect(good.quality).toBe("ACCEPTED");
  });
});
