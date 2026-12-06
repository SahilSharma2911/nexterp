import { describe, it, expect, beforeEach } from "vitest";
import {
  supplierFormSchema,
  emptySupplier,
} from "@/features/suppliers/schema";
import { emptyCustomer } from "@/features/customers/schema";
import { createSupplier } from "@/lib/services/suppliers";
import { createCustomer } from "@/lib/services/customers";
import { resetDb } from "./helpers";

const GSTIN = "22AAAAA0000A1Z5";
const PAN = "AAAAA0000A";

describe("supplier/customer validation (P1-9)", () => {
  beforeEach(resetDb);

  it("validates GSTIN / PAN format when provided", () => {
    const ok = (o: Record<string, unknown>) =>
      supplierFormSchema.safeParse({ ...emptySupplier, supplierName: "X", ...o })
        .success;
    expect(ok({})).toBe(true); // blank is allowed
    expect(ok({ gstin: GSTIN })).toBe(true);
    expect(ok({ gstin: "NOT-A-GSTIN" })).toBe(false);
    expect(ok({ pan: PAN })).toBe(true);
    expect(ok({ pan: "BAD" })).toBe(false);
  });

  it("validates phone, email and PIN code", () => {
    const ok = (o: Record<string, unknown>) =>
      supplierFormSchema.safeParse({ ...emptySupplier, supplierName: "X", ...o })
        .success;
    expect(ok({ phone: "9876543210" })).toBe(true);
    expect(ok({ phone: "98765432109999" })).toBe(false); // too many digits
    expect(ok({ phone: "12345" })).toBe(false); // too few
    expect(ok({ phone: "+91 98765 43210" })).toBe(true); // +91 prefix ok
    expect(ok({ email: "a@b.com" })).toBe(true);
    expect(ok({ email: "12345" })).toBe(false); // numbers aren't an email
    expect(ok({ email: "no-at-sign" })).toBe(false);
    expect(ok({ postalCode: "411001" })).toBe(true);
    expect(ok({ postalCode: "4110" })).toBe(false); // not 6 digits
  });

  it("rejects a duplicate supplier GSTIN", async () => {
    await createSupplier({ ...emptySupplier, supplierName: "S1", gstin: GSTIN });
    await expect(
      createSupplier({ ...emptySupplier, supplierName: "S2", gstin: GSTIN }),
    ).rejects.toThrow(/GSTIN already/i);
  });

  it("rejects a duplicate supplier PAN", async () => {
    await createSupplier({ ...emptySupplier, supplierName: "SP1", pan: PAN });
    await expect(
      createSupplier({ ...emptySupplier, supplierName: "SP2", pan: PAN }),
    ).rejects.toThrow(/PAN already/i);
  });

  it("rejects a duplicate customer GSTIN", async () => {
    await createCustomer({ ...emptyCustomer, customerName: "C1", gstin: GSTIN });
    await expect(
      createCustomer({ ...emptyCustomer, customerName: "C2", gstin: GSTIN }),
    ).rejects.toThrow(/GSTIN already/i);
  });
});
