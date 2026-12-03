import { describe, it, expect, beforeEach } from "vitest";
import {
  emitEvent,
  listOutbox,
  dispatchOutbox,
  outboxStats,
} from "@/lib/services/outbox";
import {
  createPurchaseReceipt,
  submitPurchaseReceipt,
} from "@/lib/services/purchase-receipt";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse } from "./helpers";

describe("transactional outbox (P1-8)", () => {
  beforeEach(resetDb);

  it("posting a receipt emits a PurchaseReceiptPosted event", async () => {
    const wh = await makeWarehouse("OB-WH");
    const sup = await prisma.supplier.create({
      data: { supplierName: "OB-Sup", approvalStatus: "APPROVED" },
    });
    const item = await makeItem("OB-IT", 100);
    const { id } = await createPurchaseReceipt({
      supplierId: sup.id,
      warehouseId: wh.id,
      purchaseOrderId: null,
      items: [{ itemId: item.id, qty: 5, rate: 10 }],
    });
    await submitPurchaseReceipt(id);

    const events = await listOutbox({ eventType: "PurchaseReceiptPosted" });
    expect(events).toHaveLength(1);
    expect(events[0].status).toBe("PENDING");
    expect((events[0].payload as { receiptId: string }).receiptId).toBe(id);
  });

  it("an event is NOT persisted when its transaction rolls back", async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await emitEvent(tx, "ShouldVanish", { x: 1 });
        throw new Error("boom");
      }),
    ).rejects.toThrow(/boom/);
    const events = await listOutbox();
    expect(events).toHaveLength(0);
  });

  it("dispatch marks pending events processed", async () => {
    await prisma.$transaction(async (tx) => {
      await emitEvent(tx, "A", { n: 1 });
      await emitEvent(tx, "B", { n: 2 });
    });
    expect((await outboxStats()).pending).toBe(2);

    const res = await dispatchOutbox();
    expect(res.dispatched).toBe(2);
    const stats = await outboxStats();
    expect(stats.pending).toBe(0);
    expect(stats.processed).toBe(2);
  });
});
