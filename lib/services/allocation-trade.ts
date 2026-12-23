import { prisma } from "@/lib/prisma";
import { createStockEntry, submitStockEntry } from "@/lib/services/stock-entry";
import { createDeliveryNote, submitDeliveryNote } from "@/lib/services/delivery-note";
import { createSalesInvoice, submitSalesInvoice } from "@/lib/services/sales-invoice";

// One "Stock Trade / Allocation" module covering every way finished/spare stock
// leaves (or comes back to) the company — the manager's "all in allocation".
// Purpose metadata + the 5 values live in features/allocation-trade/schema (so
// the client form shares them). Each item moves from (or to) its own home
// (default) warehouse — no source picker — grouped by home warehouse per doc.

export type AllocationLine = { itemId: string; qty: number; rate?: number | null };

import type { TradePurpose } from "@/features/allocation-trade/schema";

export type AllocationTradeInput = {
  purpose: TradePurpose;
  dealerWarehouseId?: string | null; // dealer purposes (allocate / sell-dealer / return)
  customerId?: string | null; // sell-customer / warranty
  reference?: string | null; // warranty / claim / order ref
  remarks?: string | null;
  items: AllocationLine[];
};

function groupByHome(
  items: AllocationLine[],
  homeById: Map<string, string | null>,
) {
  const g = new Map<string, AllocationLine[]>();
  for (const i of items) {
    const h = homeById.get(i.itemId) as string;
    const arr = g.get(h) ?? [];
    arr.push(i);
    g.set(h, arr);
  }
  return g;
}

export async function createAllocationTrade(
  input: AllocationTradeInput,
): Promise<{ docs: string[] }> {
  const items = input.items.filter((i) => i.itemId && i.qty > 0);
  if (!items.length) throw new Error("Add at least one item with a quantity");

  const meta = await prisma.item.findMany({
    where: { id: { in: items.map((i) => i.itemId) } },
    select: { id: true, itemCode: true, defaultWarehouseId: true, salesRate: true },
  });
  const homeById = new Map(meta.map((m) => [m.id, m.defaultWarehouseId]));
  const rateById = new Map(meta.map((m) => [m.id, Number(m.salesRate)]));
  const codeById = new Map(meta.map((m) => [m.id, m.itemCode]));

  const missing = items.filter((i) => !homeById.get(i.itemId));
  if (missing.length)
    throw new Error(
      `Set a default warehouse on ${missing.map((i) => codeById.get(i.itemId) ?? "item").join(", ")} first — that's where it's supplied from.`,
    );

  const rateFor = (l: AllocationLine) =>
    l.rate != null && l.rate > 0 ? l.rate : (rateById.get(l.itemId) ?? 0);
  const groups = groupByHome(items, homeById);
  const docs: string[] = [];

  // ---- Customer sale → Delivery Note (+ Sales Invoice) ---------------------
  if (input.purpose === "SELL_CUSTOMER") {
    if (!input.customerId) throw new Error("Select the customer for a sale");
    for (const [wh, gItems] of groups) {
      const dn = await createDeliveryNote({
        customerId: input.customerId,
        warehouseId: wh,
        salesOrderId: null,
        remarks: input.remarks?.trim() || "Direct sale",
        items: gItems.map((i) => ({ itemId: i.itemId, qty: i.qty, rate: rateFor(i) })),
      });
      await submitDeliveryNote(dn.id);
      docs.push(dn.name);
      // Raise the receivable alongside — best-effort (stock already moved).
      try {
        const inv = await createSalesInvoice({
          customerId: input.customerId,
          dueDate: null,
          remarks: `Sale · ${dn.name}`,
          items: gItems.map((i) => ({ itemId: i.itemId, qty: i.qty, rate: rateFor(i) })),
        });
        await submitSalesInvoice(inv.id);
        docs.push(inv.name);
      } catch {
        /* delivery stands; invoice can be raised manually from Selling */
      }
    }
    return { docs };
  }

  // ---- Warranty issue → free Material Issue --------------------------------
  if (input.purpose === "WARRANTY_ISSUE") {
    for (const [wh, gItems] of groups) {
      const e = await createStockEntry({
        purpose: "MATERIAL_ISSUE",
        fromWarehouseId: wh,
        toWarehouseId: null,
        remarks:
          "Warranty issue" +
          (input.reference ? ` · ${input.reference}` : "") +
          (input.remarks?.trim() ? ` — ${input.remarks.trim()}` : ""),
        items: gItems.map((i) => ({
          itemId: i.itemId, qty: i.qty, basicRate: 0, isFinishedItem: false,
          note: "warranty", batchNo: "", batchExpiry: "", serials: "",
        })),
      });
      await submitStockEntry(e.id);
      docs.push(e.name);
    }
    return { docs };
  }

  // ---- Dealer transfer: allocate / sell-dealer / return --------------------
  if (!input.dealerWarehouseId) throw new Error("Select the dealer");
  const isReturn = input.purpose === "DEALER_RETURN";
  const charged = input.purpose === "SELL_DEALER";
  const label = charged ? "Dealer sale" : isReturn ? "Dealer return" : "Dealer allocation";
  for (const [wh, gItems] of groups) {
    const from = isReturn ? input.dealerWarehouseId : wh;
    const to = isReturn ? wh : input.dealerWarehouseId;
    const e = await createStockEntry({
      purpose: "MATERIAL_TRANSFER",
      fromWarehouseId: from,
      toWarehouseId: to,
      remarks:
        label + (charged ? " (charged)" : "") +
        (input.remarks?.trim() ? ` — ${input.remarks.trim()}` : ""),
      items: gItems.map((i) => ({
        itemId: i.itemId, qty: i.qty,
        basicRate: charged ? rateFor(i) : 0,
        isFinishedItem: false, note: label, batchNo: "", batchExpiry: "", serials: "",
      })),
    });
    await submitStockEntry(e.id);
    docs.push(e.name);
  }
  return { docs };
}
