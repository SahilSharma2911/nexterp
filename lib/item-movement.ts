// Business meaning of a stock-ledger movement. The ledger only knows voucher
// type + signed qty; this maps each line to what actually happened to the item
// (bought, sold to a dealer, consumed in manufacturing…) so the item page can
// show where every unit came from and went. Pure — unit-tested.

export type MovementCategory =
  | "PURCHASE_RECEIPT"
  | "PURCHASE_RETURN"
  | "OPENING_STOCK" // stock that existed before go-live
  | "DIRECT_RECEIPT" // stock entry receipt — non-PO purchase / other inward
  | "PRODUCED" // finished goods out of manufacturing
  | "DEALER_SALE" // delivery note to a dealer / distributor
  | "CUSTOMER_SALE" // delivery note to an independent customer
  | "CUSTOMER_RETURN"
  | "MANUFACTURING_ISSUE" // components issued / consumed for a work order
  | "MANUFACTURING_RETURN" // unused material back from production
  | "DEALER_TRANSFER" // moved into / out of a dealer warehouse
  | "TRANSFER" // warehouse to warehouse inside the company
  | "SERVICE_USE" // spare parts used on a job card
  | "VEHICLE_DELIVERY"
  | "ADJUSTMENT" // reconciliation / repack
  | "WRITE_OFF" // scrapped / damaged stock removed from inventory for good
  | "OTHER_ISSUE"
  | "OTHER_RECEIPT";

export const MOVEMENT_LABELS: Record<MovementCategory, string> = {
  PURCHASE_RECEIPT: "Purchase receipt",
  PURCHASE_RETURN: "Return to supplier",
  OPENING_STOCK: "Opening stock",
  DIRECT_RECEIPT: "Direct purchase / receipt",
  PRODUCED: "Produced",
  DEALER_SALE: "Dealer / distributor sale",
  CUSTOMER_SALE: "Independent customer sale",
  CUSTOMER_RETURN: "Customer return",
  MANUFACTURING_ISSUE: "Manufacturing issue",
  MANUFACTURING_RETURN: "Returned from production",
  DEALER_TRANSFER: "Dealer transfer",
  TRANSFER: "Warehouse transfer",
  SERVICE_USE: "Used in service",
  VEHICLE_DELIVERY: "Vehicle delivery",
  ADJUSTMENT: "Stock adjustment",
  WRITE_OFF: "Written off (scrap / damage)",
  OTHER_ISSUE: "Other issue",
  OTHER_RECEIPT: "Other receipt",
};

export type MovementInput = {
  voucherType: string;
  actualQty: number;
  /** Warehouse the line posted to is a dealer's warehouse. */
  dealerWarehouse?: boolean;
  /** Stock Entry voucher: its purpose + whether it belongs to a work order. */
  stockEntryPurpose?: string | null;
  /** Stock Entry receipt type (OPENING_STOCK / DIRECT_PURCHASE / OTHER). */
  receiptType?: string | null;
  workOrder?: boolean;
  /** Delivery Note voucher: the customer is a dealer / distributor. */
  dealerCustomer?: boolean;
};

const DEALER_CLASSES = new Set(["dealer", "distributor"]);

/** A customer counts as a dealer channel if classified so or linked to a dealer. */
export function isDealerCustomer(c: {
  classification?: string | null;
  dealerId?: string | null;
}): boolean {
  return (
    !!c.dealerId || DEALER_CLASSES.has((c.classification ?? "").trim().toLowerCase())
  );
}

export function classifyMovement(m: MovementInput): MovementCategory {
  const inward = m.actualQty > 0;
  switch (m.voucherType) {
    case "Purchase Receipt":
      return inward ? "PURCHASE_RECEIPT" : "PURCHASE_RETURN";
    case "Purchase Return":
      return "PURCHASE_RETURN";
    case "Batch Receipt":
      return inward ? "OTHER_RECEIPT" : "OTHER_ISSUE";
    case "Delivery Note":
      if (inward) return "CUSTOMER_RETURN";
      return m.dealerCustomer ? "DEALER_SALE" : "CUSTOMER_SALE";
    case "Job Card":
      return "SERVICE_USE";
    case "Vehicle Delivery":
      return "VEHICLE_DELIVERY";
    case "Stock Reconciliation":
      return "ADJUSTMENT";
    case "Stock Write-Off":
      return "WRITE_OFF";
    case "Stock Entry":
      switch (m.stockEntryPurpose) {
        case "MATERIAL_RECEIPT":
          if (m.workOrder) return "MANUFACTURING_RETURN";
          return m.receiptType === "OPENING_STOCK" ? "OPENING_STOCK" : "DIRECT_RECEIPT";
        case "MATERIAL_ISSUE":
          if (m.workOrder) return inward ? "MANUFACTURING_RETURN" : "MANUFACTURING_ISSUE";
          // Issue raised against a manufacturing item request (no specific work
          // order) — still a production consumption, not a generic "other issue".
          if (m.receiptType === "MANUFACTURING")
            return inward ? "MANUFACTURING_RETURN" : "MANUFACTURING_ISSUE";
          return inward ? "OTHER_RECEIPT" : "OTHER_ISSUE";
        case "MANUFACTURE":
          return inward ? "PRODUCED" : "MANUFACTURING_ISSUE";
        case "MATERIAL_TRANSFER":
          // Work-order transfers move components into WIP for production.
          if (m.workOrder) return inward ? "TRANSFER" : "MANUFACTURING_ISSUE";
          return m.dealerWarehouse ? "DEALER_TRANSFER" : "TRANSFER";
        case "REPACK":
          return "ADJUSTMENT";
      }
      return inward ? "OTHER_RECEIPT" : "OTHER_ISSUE";
  }
  return inward ? "OTHER_RECEIPT" : "OTHER_ISSUE";
}

export type MovementTotals = {
  purchaseReceived: number;
  purchaseReturned: number;
  openingStock: number; // existed before go-live
  directReceived: number; // non-PO receipts
  produced: number;
  soldToDealers: number;
  soldToCustomers: number;
  customerReturns: number;
  consumedInManufacturing: number; // net of material returned from production
  usedInService: number;
  vehicleDeliveries: number;
  sentToDealerWarehouses: number; // net transfers into dealer warehouses
  adjustments: number; // signed
  writtenOff: number; // scrapped / damaged stock removed from inventory
  otherIn: number;
  otherOut: number;
  totalIn: number;
  totalOut: number;
};

/** Roll classified ledger lines up into the item's lifetime quantity flows. */
export function totalMovements(
  lines: { category: MovementCategory; actualQty: number }[],
): MovementTotals {
  const t: MovementTotals = {
    purchaseReceived: 0,
    purchaseReturned: 0,
    openingStock: 0,
    directReceived: 0,
    produced: 0,
    soldToDealers: 0,
    soldToCustomers: 0,
    customerReturns: 0,
    consumedInManufacturing: 0,
    usedInService: 0,
    vehicleDeliveries: 0,
    sentToDealerWarehouses: 0,
    adjustments: 0,
    writtenOff: 0,
    otherIn: 0,
    otherOut: 0,
    totalIn: 0,
    totalOut: 0,
  };
  for (const { category, actualQty: q } of lines) {
    // Internal transfers move stock between locations; they are not company
    // in/out flows, so they stay out of the in/out totals.
    if (category !== "TRANSFER" && category !== "DEALER_TRANSFER") {
      if (q > 0) t.totalIn += q;
      else t.totalOut += -q;
    }
    switch (category) {
      case "PURCHASE_RECEIPT":
        t.purchaseReceived += q;
        break;
      case "PURCHASE_RETURN":
        t.purchaseReturned += -q;
        break;
      case "OPENING_STOCK":
        t.openingStock += q;
        break;
      case "DIRECT_RECEIPT":
        t.directReceived += q;
        break;
      case "PRODUCED":
        t.produced += q;
        break;
      case "DEALER_SALE":
        t.soldToDealers += -q;
        break;
      case "CUSTOMER_SALE":
        t.soldToCustomers += -q;
        break;
      case "CUSTOMER_RETURN":
        t.customerReturns += q;
        break;
      case "MANUFACTURING_ISSUE":
      case "MANUFACTURING_RETURN":
        t.consumedInManufacturing += -q;
        break;
      case "SERVICE_USE":
        t.usedInService += -q;
        break;
      case "VEHICLE_DELIVERY":
        t.vehicleDeliveries += -q;
        break;
      case "DEALER_TRANSFER":
        t.sentToDealerWarehouses += q;
        break;
      case "ADJUSTMENT":
        t.adjustments += q;
        break;
      case "WRITE_OFF":
        t.writtenOff += -q;
        break;
      case "OTHER_RECEIPT":
        t.otherIn += q;
        break;
      case "OTHER_ISSUE":
        t.otherOut += -q;
        break;
    }
  }
  return t;
}
