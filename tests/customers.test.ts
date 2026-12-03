import { describe, it, expect, beforeEach } from "vitest";
import {
  createCustomer,
  getCustomerById,
  approveCustomer,
  rejectCustomer,
  suspendCustomer,
  reactivateCustomer,
  customerOptions,
  addCustomerDocument,
  removeCustomerDocument,
} from "@/lib/services/customers";
import { prisma } from "@/lib/prisma";
import { resetDb } from "./helpers";

const base = {
  customerGroup: "",
  classification: "Dealer",
  territory: "West",
  gstin: "22AAAAA0000A1Z5",
  contactPerson: "Ravi",
  phone: "9000000000",
  email: "ravi@metro.test",
  addressLine1: "5 MG Road",
  addressLine2: "",
  city: "Mumbai",
  state: "MH",
  country: "India",
  postalCode: "400001",
  priceList: "Dealer",
  discountPct: 5,
  paymentTerms: "Net 15",
  creditDays: 15,
  creditLimit: 1000000,
  dealerId: null as string | null,
  disabled: false,
};

describe("customers (P1 master + approval + dealer link)", () => {
  beforeEach(resetDb);

  it("creates with a generated code, DRAFT, master + commercial fields", async () => {
    const c = await createCustomer({ customerName: "Metro EV", ...base });
    expect(c.code).toMatch(/^CUST-\d{5}$/);
    expect(c.approvalStatus).toBe("DRAFT");
    expect(c.classification).toBe("Dealer");
    expect(c.creditLimit).toBe(1000000);
    expect(c.discountPct).toBe(5);
  });

  it("links to an existing Dealer and resolves its name", async () => {
    const dealer = await prisma.dealer.create({
      data: { code: "D-001", name: "Metro Dealer" },
    });
    const c = await createCustomer({
      customerName: "Linked",
      ...base,
      dealerId: dealer.id,
    });
    const d = await getCustomerById(c.id);
    expect(d!.dealerId).toBe(dealer.id);
    expect(d!.dealerName).toBe("Metro Dealer");
  });

  it("rejects duplicate names", async () => {
    await createCustomer({ customerName: "Dup", ...base });
    await expect(
      createCustomer({ customerName: "Dup", ...base }),
    ).rejects.toThrow(/already exists/i);
  });

  it("approval workflow: approve → suspend → reactivate", async () => {
    const c = await createCustomer({ customerName: "Flow", ...base });
    await approveCustomer(c.id, "mgr@seeka.test");
    let d = await getCustomerById(c.id);
    expect(d!.approvalStatus).toBe("APPROVED");
    expect(d!.approvedBy).toBe("mgr@seeka.test");

    await suspendCustomer(c.id);
    d = await getCustomerById(c.id);
    expect(d!.approvalStatus).toBe("SUSPENDED");

    await reactivateCustomer(c.id);
    d = await getCustomerById(c.id);
    expect(d!.approvalStatus).toBe("APPROVED");
  });

  it("reject records reason; suspend only from approved", async () => {
    const c = await createCustomer({ customerName: "Rej", ...base });
    await rejectCustomer(c.id, "Pending KYC");
    const d = await getCustomerById(c.id);
    expect(d!.approvalStatus).toBe("REJECTED");
    expect(d!.rejectedReason).toBe("Pending KYC");
    await expect(suspendCustomer(c.id)).rejects.toThrow(/approved/i);
  });

  it("only approved customers are offered as options", async () => {
    const a = await createCustomer({ customerName: "Opt-A", ...base });
    await createCustomer({ customerName: "Opt-B", ...base, gstin: "" });
    await approveCustomer(a.id);
    const opts = await customerOptions();
    expect(opts.map((o) => o.customerName)).toEqual(["Opt-A"]);
  });

  it("documents can be added and removed", async () => {
    const c = await createCustomer({ customerName: "Docs", ...base });
    await addCustomerDocument(c.id, {
      docType: "Dealership Agreement",
      fileName: "agreement.pdf",
      fileUrl: "https://x/agreement.pdf",
    });
    let d = await getCustomerById(c.id);
    expect(d!.documents).toHaveLength(1);
    await removeCustomerDocument(d!.documents[0].id);
    d = await getCustomerById(c.id);
    expect(d!.documents).toHaveLength(0);
  });
});
