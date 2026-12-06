import { describe, it, expect, beforeEach } from "vitest";
import {
  getBuyingAnalytics,
  getSellingAnalytics,
} from "@/lib/services/trade-analytics";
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

describe("per-module trade analytics", () => {
  beforeEach(resetDb);

  it("buying analytics: suppliers, open PO value and top suppliers", async () => {
    const wh = await makeWarehouse("TA-WH");
    const part = await makeItem("TA-PART", 100);
    const sup = await createSupplier({ ...emptySupplier, supplierName: "Acme Supply" });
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

    const a = await getBuyingAnalytics();
    expect(a.kpis.suppliersTotal).toBe(1);
    expect(a.kpis.suppliersApproved).toBe(1);
    expect(a.kpis.openPoCount).toBe(1);
    expect(a.kpis.openPoValue).toBe(200);
    expect(a.topSuppliers[0]).toMatchObject({ name: "Acme Supply", value: 200, pct: 100 });
    expect(a.monthly).toHaveLength(6);
    expect(a.insights.length).toBeGreaterThan(0);
  });

  it("selling analytics: customers + counts", async () => {
    await createCustomer({ ...emptyCustomer, customerName: "Metro Buyer" });
    const c2 = await createCustomer({ ...emptyCustomer, customerName: "Approved Co" });
    await approveCustomer(c2.id);

    const a = await getSellingAnalytics();
    expect(a.kpis.customersTotal).toBe(2);
    expect(a.kpis.customersApproved).toBe(1);
    expect(a.kpis.openSoCount).toBe(0);
    expect(a.customerStatus.find((s) => s.label === "Approved")?.value).toBe(1);
  });
});
