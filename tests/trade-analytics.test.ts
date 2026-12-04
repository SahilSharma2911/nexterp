import { describe, it, expect, beforeEach } from "vitest";
import { getTradeAnalytics } from "@/lib/services/trade-analytics";
import { createSupplier, approveSupplier } from "@/lib/services/suppliers";
import { createCustomer, approveCustomer } from "@/lib/services/customers";
import {
  createPurchaseOrder,
  submitPurchaseOrder,
  approvePurchaseOrder,
} from "@/lib/services/purchase-order";
import { emptySupplier } from "@/features/suppliers/schema";
import { emptyCustomer } from "@/features/customers/schema";
import { resetDb, makeItem, makeWarehouse } from "./helpers";

describe("trade analytics (owner dashboard)", () => {
  beforeEach(resetDb);

  it("summarises suppliers, customers and open orders", async () => {
    const wh = await makeWarehouse("Trade-WH");
    const part = await makeItem("TA-PART", 100);

    const sup = await createSupplier({ ...emptySupplier, supplierName: "Acme Supply" });
    await approveSupplier(sup.id);
    await createCustomer({ ...emptyCustomer, customerName: "Metro Buyer" });
    const cust2 = await createCustomer({ ...emptyCustomer, customerName: "Pending Co" });
    await approveCustomer(cust2.id);

    // One approved, open PO worth 2 × 100 = 200 (net) to Acme.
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

    const a = await getTradeAnalytics();

    expect(a.kpis.suppliersTotal).toBe(1);
    expect(a.kpis.suppliersApproved).toBe(1);
    expect(a.kpis.customersTotal).toBe(2);
    expect(a.kpis.customersApproved).toBe(1);
    expect(a.kpis.openPoCount).toBe(1);
    expect(a.kpis.openPoValue).toBe(200);

    const acme = a.supplierSummary.find((s) => s.name === "Acme Supply")!;
    expect(acme.orders).toBe(1);
    expect(acme.openOrders).toBe(1);
    expect(acme.purchaseValue).toBe(200);
    expect(acme.lastOrderAt).not.toBeNull();

    expect(a.topSuppliers[0]).toMatchObject({ name: "Acme Supply", value: 200 });
    expect(a.customerSummary).toHaveLength(2);
    expect(a.monthlyTrend).toHaveLength(6);
  });
});
