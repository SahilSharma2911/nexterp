import { describe, it, expect, beforeEach } from "vitest";
import {
  getSupplierTransactions,
  getSupplierPayments,
} from "@/lib/services/supplier-transactions";
import { createSupplier, approveSupplier } from "@/lib/services/suppliers";
import {
  createPurchaseOrder,
  submitPurchaseOrder,
  approvePurchaseOrder,
} from "@/lib/services/purchase-order";
import { emptySupplier } from "@/features/suppliers/schema";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse } from "./helpers";

describe("supplier related transactions", () => {
  beforeEach(resetDb);

  it("lists a supplier's POs and (finance-only) payments", async () => {
    const wh = await makeWarehouse("ST-WH");
    const part = await makeItem("ST-PART", 100);
    const sup = await createSupplier({ ...emptySupplier, supplierName: "Trans Co" });
    await approveSupplier(sup.id);

    const po = await createPurchaseOrder(
      {
        supplierId: sup.id,
        warehouseId: wh.id,
        requiredBy: null,
        requirementSource: "Manual",
        taxPercent: null,
        remarks: "",
        items: [{ itemId: part.id, qty: 2, rate: 100 }],
      },
      "buyer@seeka.test",
    );
    await submitPurchaseOrder(po.id);
    await approvePurchaseOrder(po.id, "mgr@seeka.test");

    const tx = await getSupplierTransactions(sup.id);
    expect(tx.purchaseOrders).toHaveLength(1);
    expect(tx.purchaseOrders[0].status).toBe("TO_FULFILL");
    expect(tx.purchaseReceipts).toHaveLength(0);

    // A payment to the supplier shows in the finance feed.
    const acct = await prisma.account.create({
      data: { accountName: "Bank", accountType: "Bank", rootType: "ASSET" },
    });
    await prisma.paymentEntry.create({
      data: {
        name: "PAY-0001",
        paymentType: "PAY",
        accountId: acct.id,
        supplierId: sup.id,
        amount: 500,
        status: "SUBMITTED",
      },
    });
    const pays = await getSupplierPayments(sup.id);
    expect(pays).toHaveLength(1);
    expect(pays[0].amount).toBe(500);
    expect(pays[0].account).toBe("Bank");
  });
});
