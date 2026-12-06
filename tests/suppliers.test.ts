import { describe, it, expect, beforeEach } from "vitest";
import {
  createSupplier,
  getSupplierById,
  approveSupplier,
  rejectSupplier,
  suspendSupplier,
  reactivateSupplier,
  setSupplierBankVerified,
  supplierOptions,
  addSupplierDocument,
  removeSupplierDocument,
} from "@/lib/services/suppliers";
import { resetDb } from "./helpers";

const base = {
  supplierGroup: "",
  category: "Battery",
  gstin: "22AAAAA0000A1Z5",
  pan: "AAAAA0000A",
  contactPerson: "Asha",
  phone: "9000000000",
  email: "asha@acme.test",
  addressLine1: "1 Industrial Area",
  addressLine2: "",
  city: "Pune",
  state: "MH",
  country: "India",
  postalCode: "411001",
  paymentTerms: "Net 30",
  creditDays: 30,
  creditLimit: 500000,
  minOrderQty: 10,
  deliveryTerms: "FOB",
  disabled: false,
};

describe("suppliers (P1 master + approval)", () => {
  beforeEach(resetDb);

  it("creates with a generated code, starts in DRAFT, stores master fields", async () => {
    const s = await createSupplier({ supplierName: "Acme Cells", ...base });
    expect(s.code).toMatch(/^SUP-\d{5}$/);
    expect(s.approvalStatus).toBe("DRAFT");
    expect(s.gstin).toBe("22AAAAA0000A1Z5");
    expect(s.creditLimit).toBe(500000);
    expect(s.bankVerified).toBe(false);
  });

  it("generates sequential codes", async () => {
    const a = await createSupplier({ supplierName: "A", ...base });
    const b = await createSupplier({
      supplierName: "B",
      ...base,
      gstin: "",
      pan: "",
    });
    expect(a.code).toBe("SUP-00001");
    expect(b.code).toBe("SUP-00002");
  });

  it("rejects duplicate names", async () => {
    await createSupplier({ supplierName: "Dup", ...base });
    await expect(
      createSupplier({ supplierName: "Dup", ...base }),
    ).rejects.toThrow(/already exists/i);
  });

  it("approval workflow: approve → suspend → reactivate", async () => {
    const s = await createSupplier({ supplierName: "Flow", ...base });
    await approveSupplier(s.id, "manager@seeka.test");
    let d = await getSupplierById(s.id);
    expect(d!.approvalStatus).toBe("APPROVED");
    expect(d!.approvedBy).toBe("manager@seeka.test");

    await suspendSupplier(s.id);
    d = await getSupplierById(s.id);
    expect(d!.approvalStatus).toBe("SUSPENDED");

    await reactivateSupplier(s.id);
    d = await getSupplierById(s.id);
    expect(d!.approvalStatus).toBe("APPROVED");
  });

  it("reject records the reason; suspend only from approved", async () => {
    const s = await createSupplier({ supplierName: "Rej", ...base });
    await rejectSupplier(s.id, "Missing GST certificate");
    const d = await getSupplierById(s.id);
    expect(d!.approvalStatus).toBe("REJECTED");
    expect(d!.rejectedReason).toBe("Missing GST certificate");
    await expect(suspendSupplier(s.id)).rejects.toThrow(/approved/i);
  });

  it("only approved suppliers are offered as options", async () => {
    const a = await createSupplier({ supplierName: "Opt-A", ...base });
    await createSupplier({ supplierName: "Opt-B", ...base, gstin: "", pan: "" }); // stays DRAFT
    await approveSupplier(a.id);
    const opts = await supplierOptions();
    expect(opts.map((o) => o.supplierName)).toEqual(["Opt-A"]);
  });

  it("separation of duties: creator can't self-approve unless Admin", async () => {
    const { createSupplier } = await import("@/lib/services/suppliers");
    const s = await createSupplier(
      { supplierName: "Self", ...base, gstin: "", pan: "" },
      "maker@seeka.test",
    );
    // Same non-admin person who created it → blocked.
    await expect(
      approveSupplier(s.id, "maker@seeka.test", "BUYING"),
    ).rejects.toThrow(/separation of duties/i);
    // Admin may self-approve.
    await approveSupplier(s.id, "maker@seeka.test", "ADMIN");
    const d = await getSupplierById(s.id);
    expect(d!.approvalStatus).toBe("APPROVED");
  });

  it("attaches documents provided at creation time", async () => {
    const s = await createSupplier({
      supplierName: "WithDocs",
      ...base,
      gstin: "",
      pan: "",
      documents: [
        { docType: "PAN Card", fileName: "pan.pdf", fileUrl: "https://x/pan.pdf" },
        { docType: "Cancelled Cheque", fileName: "chq.jpg", fileUrl: "https://x/chq.jpg" },
      ],
    });
    const d = await getSupplierById(s.id);
    expect(d!.documents).toHaveLength(2);
    expect(d!.documents.map((x) => x.docType).sort()).toEqual([
      "Cancelled Cheque",
      "PAN Card",
    ]);
  });

  it("bank verification toggles independently of approval", async () => {
    const s = await createSupplier({ supplierName: "Bank", ...base });
    await setSupplierBankVerified(s.id, true);
    const d = await getSupplierById(s.id);
    expect(d!.bankVerified).toBe(true);
  });

  it("scan-to-find matches a supplier by code or barcode", async () => {
    const { supplierByBarcode } = await import("@/lib/services/suppliers");
    const s = await createSupplier({
      supplierName: "Scan Co",
      ...base,
      gstin: "",
      pan: "",
      barcode: "SUPBAR-123",
    });
    const byCode = await supplierByBarcode(s.code!);
    expect(byCode?.id).toBe(s.id);
    const byBarcode = await supplierByBarcode("SUPBAR-123");
    expect(byBarcode?.id).toBe(s.id);
    expect(await supplierByBarcode("nope-xyz")).toBeNull();
  });

  it("documents can be added and removed", async () => {
    const s = await createSupplier({ supplierName: "Docs", ...base });
    await addSupplierDocument(s.id, {
      docType: "GST Certificate",
      fileName: "gst.pdf",
      fileUrl: "https://x/gst.pdf",
    });
    let d = await getSupplierById(s.id);
    expect(d!.documents).toHaveLength(1);
    expect(d!.documents[0].docType).toBe("GST Certificate");

    await removeSupplierDocument(d!.documents[0].id);
    d = await getSupplierById(s.id);
    expect(d!.documents).toHaveLength(0);
  });
});
