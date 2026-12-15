import { describe, expect, it } from "vitest";
import {
  classifyMovement,
  isDealerCustomer,
  totalMovements,
} from "@/lib/item-movement";

// Pure classification of stock-ledger lines into business movements (no DB).

describe("isDealerCustomer", () => {
  it("treats Dealer / Distributor classification or a dealer link as dealer channel", () => {
    expect(isDealerCustomer({ classification: "Dealer" })).toBe(true);
    expect(isDealerCustomer({ classification: " distributor " })).toBe(true);
    expect(isDealerCustomer({ classification: "Fleet", dealerId: "d1" })).toBe(true);
    expect(isDealerCustomer({ classification: "Fleet" })).toBe(false);
    expect(isDealerCustomer({})).toBe(false);
  });
});

describe("classifyMovement", () => {
  it("splits delivery notes by sales channel", () => {
    expect(classifyMovement({ voucherType: "Delivery Note", actualQty: -5, dealerCustomer: true })).toBe("DEALER_SALE");
    expect(classifyMovement({ voucherType: "Delivery Note", actualQty: -5 })).toBe("CUSTOMER_SALE");
    expect(classifyMovement({ voucherType: "Delivery Note", actualQty: 2 })).toBe("CUSTOMER_RETURN");
  });

  it("separates manufacturing issues from plain issues", () => {
    expect(
      classifyMovement({ voucherType: "Stock Entry", actualQty: -3, stockEntryPurpose: "MATERIAL_ISSUE", workOrder: true }),
    ).toBe("MANUFACTURING_ISSUE");
    expect(
      classifyMovement({ voucherType: "Stock Entry", actualQty: -3, stockEntryPurpose: "MATERIAL_ISSUE" }),
    ).toBe("OTHER_ISSUE");
    expect(
      classifyMovement({ voucherType: "Stock Entry", actualQty: 1, stockEntryPurpose: "MATERIAL_RECEIPT", workOrder: true }),
    ).toBe("MANUFACTURING_RETURN");
    expect(
      classifyMovement({ voucherType: "Stock Entry", actualQty: 4, stockEntryPurpose: "MANUFACTURE" }),
    ).toBe("PRODUCED");
  });

  it("marks transfers into dealer warehouses", () => {
    expect(
      classifyMovement({ voucherType: "Stock Entry", actualQty: 10, stockEntryPurpose: "MATERIAL_TRANSFER", dealerWarehouse: true }),
    ).toBe("DEALER_TRANSFER");
    expect(
      classifyMovement({ voucherType: "Stock Entry", actualQty: -10, stockEntryPurpose: "MATERIAL_TRANSFER" }),
    ).toBe("TRANSFER");
  });

  it("maps receipts and reconciliation", () => {
    expect(classifyMovement({ voucherType: "Purchase Receipt", actualQty: 100 })).toBe("PURCHASE_RECEIPT");
    expect(classifyMovement({ voucherType: "Purchase Return", actualQty: -4 })).toBe("PURCHASE_RETURN");
    expect(
      classifyMovement({ voucherType: "Stock Entry", actualQty: 50, stockEntryPurpose: "MATERIAL_RECEIPT" }),
    ).toBe("DIRECT_RECEIPT");
    expect(classifyMovement({ voucherType: "Stock Reconciliation", actualQty: -2 })).toBe("ADJUSTMENT");
    expect(classifyMovement({ voucherType: "Stock Write-Off", actualQty: -2 })).toBe("WRITE_OFF");
    expect(
      classifyMovement({
        voucherType: "Stock Entry",
        actualQty: 500,
        stockEntryPurpose: "MATERIAL_RECEIPT",
        receiptType: "OPENING_STOCK",
      }),
    ).toBe("OPENING_STOCK");
  });
});

describe("totalMovements", () => {
  it("rolls the helmet example up into lifetime flows", () => {
    const t = totalMovements([
      { category: "PURCHASE_RECEIPT", actualQty: 1000 },
      { category: "PURCHASE_RETURN", actualQty: -10 },
      { category: "DEALER_SALE", actualQty: -200 },
      { category: "CUSTOMER_SALE", actualQty: -50 },
      { category: "MANUFACTURING_ISSUE", actualQty: -30 },
      { category: "MANUFACTURING_RETURN", actualQty: 5 },
      // a transfer is two lines that cancel out; it is not an in/out flow
      { category: "TRANSFER", actualQty: -100 },
      { category: "DEALER_TRANSFER", actualQty: 100 },
      { category: "ADJUSTMENT", actualQty: -3 },
      { category: "WRITE_OFF", actualQty: -8 },
    ]);
    expect(t.purchaseReceived).toBe(1000);
    expect(t.writtenOff).toBe(8);
    expect(t.purchaseReturned).toBe(10);
    expect(t.soldToDealers).toBe(200);
    expect(t.soldToCustomers).toBe(50);
    expect(t.consumedInManufacturing).toBe(25);
    expect(t.sentToDealerWarehouses).toBe(100);
    expect(t.adjustments).toBe(-3);
    expect(t.totalIn).toBe(1005);
    expect(t.totalOut).toBe(301);
    // physical = in − out
    expect(t.totalIn - t.totalOut).toBe(704);
  });
});
