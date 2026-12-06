import { describe, it, expect, beforeEach } from "vitest";
import {
  createSalesOrder,
  getSalesOrder,
  submitSalesOrder,
  approveSalesOrder,
  rejectSalesOrder,
  getSalesOverview,
} from "@/lib/services/sales-order";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

async function customer(name: string, creditLimit: number | null) {
  return prisma.customer.create({
    data: { customerName: name, approvalStatus: "APPROVED", creditLimit },
  });
}

async function availableReserved(itemId: string, warehouseId: string) {
  const bin = await prisma.bin.findUnique({
    where: { itemId_warehouseId: { itemId, warehouseId } },
  });
  return { reserved: bin?.reservedQty ?? 0, actual: bin?.actualQty ?? 0 };
}

describe("sales order (P5: discount, credit, approval, backorder)", () => {
  beforeEach(resetDb);

  it("computes discount + tax into grand total", async () => {
    const c = await customer("Disc", null);
    const wh = await makeWarehouse("WH-D");
    const it = await makeItem("SO-D", 100);
    const { id } = await createSalesOrder({
      customerId: c.id,
      warehouseId: wh.id,
      deliveryDate: null,
      discountPct: 10,
      taxPercent: 18,
      items: [{ itemId: it.id, qty: 10, rate: 100 }], // net 1000
    });
    const so = await getSalesOrder(id);
    expect(so!.totalAmount).toBe(1000);
    expect(so!.discountAmount).toBe(100); // 10%
    expect(so!.taxAmount).toBe(162); // 18% of 900
    expect(so!.grandTotal).toBe(1062);
  });

  it("submit → approve reserves stock and snapshots backorder shortage", async () => {
    const c = await customer("Back", null);
    const wh = await makeWarehouse("WH-B");
    const it = await makeItem("SO-B", 100);
    await stockIn(it.id, wh.id, 5, 100); // only 5 on hand
    const { id } = await createSalesOrder({
      customerId: c.id,
      warehouseId: wh.id,
      deliveryDate: null,
      discountPct: null,
      taxPercent: null,
      items: [{ itemId: it.id, qty: 8, rate: 100 }],
    });
    await submitSalesOrder(id);
    let so = await getSalesOrder(id);
    expect(so!.approvalStatus).toBe("PENDING");
    expect((await availableReserved(it.id, wh.id)).reserved).toBe(0);

    await approveSalesOrder(id, { approver: "mgr@seeka.test" });
    so = await getSalesOrder(id);
    expect(so!.approvalStatus).toBe("APPROVED");
    expect(so!.status).toBe("TO_FULFILL");
    expect((await availableReserved(it.id, wh.id)).reserved).toBe(8);
    expect(so!.items[0].backorderQty).toBe(3); // 8 − 5 on hand
    expect(so!.anyBackorder).toBe(true);
  });

  it("blocks approval over the credit limit unless overridden", async () => {
    const c = await customer("Credit", 1000);
    const wh = await makeWarehouse("WH-C");
    const it = await makeItem("SO-C", 100);
    await stockIn(it.id, wh.id, 100, 100);
    const { id } = await createSalesOrder({
      customerId: c.id,
      warehouseId: wh.id,
      deliveryDate: null,
      discountPct: null,
      taxPercent: null,
      items: [{ itemId: it.id, qty: 15, rate: 100 }], // grand 1500 > 1000
    });
    const so = await getSalesOrder(id);
    expect(so!.creditExceeded).toBe(true);

    await submitSalesOrder(id);
    await expect(approveSalesOrder(id, {})).rejects.toThrow(/credit limit/i);

    await approveSalesOrder(id, { override: true });
    const after = await getSalesOrder(id);
    expect(after!.approvalStatus).toBe("APPROVED");
    expect(after!.creditOverride).toBe(true);
  });

  it("reject sends back; only pending can be approved", async () => {
    const c = await customer("Rej", null);
    const wh = await makeWarehouse("WH-R");
    const it = await makeItem("SO-R", 100);
    const { id } = await createSalesOrder({
      customerId: c.id,
      warehouseId: wh.id,
      deliveryDate: null,
      discountPct: null,
      taxPercent: null,
      items: [{ itemId: it.id, qty: 1, rate: 100 }],
    });
    await submitSalesOrder(id);
    await rejectSalesOrder(id, "Pricing");
    const so = await getSalesOrder(id);
    expect(so!.approvalStatus).toBe("REJECTED");
    expect(so!.rejectedReason).toBe("Pricing");
    await expect(approveSalesOrder(id, {})).rejects.toThrow(/pending/i);
  });

  it("sales overview summarises value, approvals and open orders", async () => {
    const c = await customer("Ovw", null);
    const wh = await makeWarehouse("WH-OVW");
    const it = await makeItem("SO-OVW", 100);
    await stockIn(it.id, wh.id, 100, 100);
    const { id } = await createSalesOrder({
      customerId: c.id,
      warehouseId: wh.id,
      deliveryDate: null,
      discountPct: null,
      taxPercent: null,
      items: [{ itemId: it.id, qty: 10, rate: 100 }], // 1000
    });

    let ov = await getSalesOverview();
    expect(ov.totalValue).toBe(1000);
    expect(ov.totalCount).toBe(1);
    expect(ov.pendingApprovals).toBe(0); // still DRAFT

    await submitSalesOrder(id);
    ov = await getSalesOverview();
    expect(ov.pendingApprovals).toBe(1);

    await approveSalesOrder(id, { approver: "mgr@seeka.test" });
    ov = await getSalesOverview();
    expect(ov.pendingApprovals).toBe(0);
    expect(ov.deliveredValue).toBe(0); // nothing shipped yet
    expect(ov.pendingValue).toBe(1000);
  });
});
