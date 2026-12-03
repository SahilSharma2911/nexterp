import { describe, it, expect, beforeEach } from "vitest";
import {
  createSupplier,
  approveSupplier,
  rejectSupplier,
  suspendSupplier,
  reactivateSupplier,
} from "@/lib/services/suppliers";
import { listAuditLog } from "@/lib/services/audit-log";
import { resetDb } from "./helpers";

describe("unified audit log (P1-13)", () => {
  beforeEach(resetDb);

  it("records approve / suspend / reactivate with actor and label", async () => {
    const s = await createSupplier({
      supplierName: "Audited Co",
      supplierGroup: "",
      category: "Battery",
      gstin: "",
      pan: "",
      contactPerson: "",
      phone: "",
      email: "",
      addressLine1: "",
      addressLine2: "",
      city: "",
      state: "",
      country: "India",
      postalCode: "",
      paymentTerms: "",
      creditDays: 0,
      creditLimit: 0,
      minOrderQty: 0,
      deliveryTerms: "",
      disabled: false,
    });
    await approveSupplier(s.id, "mgr@seeka.test");
    await suspendSupplier(s.id);
    await reactivateSupplier(s.id);

    const log = await listAuditLog({ entity: "Supplier", entityId: s.id });
    // newest first
    expect(log.map((r) => r.action)).toEqual([
      "REACTIVATED",
      "SUSPENDED",
      "APPROVED",
    ]);
    const approved = log.find((r) => r.action === "APPROVED")!;
    expect(approved.actor).toBe("mgr@seeka.test");
    expect(approved.entityLabel).toBe("Audited Co");
  });

  it("captures the rejection reason", async () => {
    const s = await createSupplier({
      supplierName: "Rej Co",
      supplierGroup: "",
      category: "Battery",
      gstin: "",
      pan: "",
      contactPerson: "",
      phone: "",
      email: "",
      addressLine1: "",
      addressLine2: "",
      city: "",
      state: "",
      country: "India",
      postalCode: "",
      paymentTerms: "",
      creditDays: 0,
      creditLimit: 0,
      minOrderQty: 0,
      deliveryTerms: "",
      disabled: false,
    });
    await rejectSupplier(s.id, "Missing GST certificate");
    const log = await listAuditLog({ entity: "Supplier", entityId: s.id });
    expect(log).toHaveLength(1);
    expect(log[0].action).toBe("REJECTED");
    expect(log[0].reason).toBe("Missing GST certificate");
  });
});
