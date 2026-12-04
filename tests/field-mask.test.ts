import { describe, it, expect, beforeEach } from "vitest";
import {
  canSeeFinancialPii,
  isMasked,
  maskTail,
  maskSupplierPii,
} from "@/lib/field-mask";
import {
  createSupplier,
  updateSupplier,
  getSupplierById,
} from "@/lib/services/suppliers";
import { emptySupplier } from "@/features/suppliers/schema";
import { resetDb } from "./helpers";

describe("field-level PII masking (F5)", () => {
  it("maskTail keeps the last 4 and masks the rest", () => {
    expect(maskTail("SBIN0001234")).toBe("•••••••1234");
    expect(maskTail("AB12")).toBe("••••"); // ≤ keep → fully masked
    expect(maskTail("")).toBe(null);
    expect(maskTail(null)).toBe(null);
  });

  it("only ADMIN and ACCOUNTS see financial PII", () => {
    expect(canSeeFinancialPii("ADMIN")).toBe(true);
    expect(canSeeFinancialPii("ACCOUNTS")).toBe(true);
    expect(canSeeFinancialPii("BUYING")).toBe(false);
    expect(canSeeFinancialPii("VIEWER")).toBe(false);
    expect(canSeeFinancialPii(null)).toBe(false);
  });

  it("maskSupplierPii masks only when not revealed", () => {
    const d = { bankAccountNo: "1234567890", ifsc: "SBIN0001234", pan: "ABCDE1234F" };
    expect(maskSupplierPii(d, true)).toEqual(d);
    const masked = maskSupplierPii(d, false);
    expect(masked.bankAccountNo).toBe("••••••7890");
    expect(masked.ifsc).toBe("•••••••1234");
    expect(masked.pan).toBe("••••••234F");
    expect(isMasked(masked.pan)).toBe(true);
  });

  describe("write-back guard", () => {
    beforeEach(resetDb);

    it("never overwrites stored bank/PAN with a masked value", async () => {
      const s = await createSupplier({
        ...emptySupplier,
        supplierName: "PII Co",
        pan: "ABCDE1234F",
        bankAccountNo: "1234567890",
        ifsc: "SBIN0001234",
      });

      // A non-finance editor re-saves with the masked values it was shown,
      // changing only an unrelated field.
      await updateSupplier(s.id, {
        ...emptySupplier,
        supplierName: "PII Co",
        contactPerson: "New Person",
        pan: maskTail("ABCDE1234F")!,
        bankAccountNo: maskTail("1234567890")!,
        ifsc: maskTail("SBIN0001234")!,
      });

      const after = await getSupplierById(s.id);
      expect(after!.pan).toBe("ABCDE1234F");
      expect(after!.bankAccountNo).toBe("1234567890");
      expect(after!.ifsc).toBe("SBIN0001234");
      expect(after!.contactPerson).toBe("New Person");
    });
  });
});
