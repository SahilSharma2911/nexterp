import { prisma } from "@/lib/prisma";
import { createStockEntry, submitStockEntry } from "@/lib/services/stock-entry";
import { createItemRequest } from "@/lib/services/item-requests";
import { PURPOSE_META, type TradePurpose } from "@/features/allocation-trade/schema";

// One "Distribution · Allocate & Sell" entry covering every stock-outflow. Per
// policy, a stock-OUT is maker-checker: the form raises a PENDING item request
// that a Super Admin / Director approves, then it's fulfilled (stock moves) via
// the existing pipeline — dealer transfer, customer Delivery Note + Invoice, or
// a free warranty Material Issue. A DEALER_RETURN is inbound (stock coming back)
// so it posts directly, no approval.
export type AllocationLine = { itemId: string; qty: number; rate?: number | null };

export type AllocationTradeInput = {
  purpose: TradePurpose;
  dealerWarehouseId?: string | null;
  customerId?: string | null;
  warrantyClaimId?: string | null;
  reference?: string | null;
  remarks?: string | null;
  items: AllocationLine[];
};

function groupByHome(items: AllocationLine[], homeById: Map<string, string | null>) {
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
  requestedBy?: string | null,
): Promise<{ docs: string[]; pending: boolean }> {
  const items = input.items.filter((i) => i.itemId && i.qty > 0);
  if (!items.length) throw new Error("Add at least one item with a quantity");

  const meta = await prisma.item.findMany({
    where: { id: { in: items.map((i) => i.itemId) } },
    select: { id: true, itemCode: true, defaultWarehouseId: true },
  });
  const homeById = new Map(meta.map((m) => [m.id, m.defaultWarehouseId]));
  const codeById = new Map(meta.map((m) => [m.id, m.itemCode]));
  const missing = items.filter((i) => !homeById.get(i.itemId));
  if (missing.length)
    throw new Error(
      `Set a default warehouse on ${missing.map((i) => codeById.get(i.itemId) ?? "item").join(", ")} first — that's where it's supplied from.`,
    );

  const groups = groupByHome(items, homeById);

  // ---- Dealer return → inbound, posts directly (no approval) ---------------
  if (input.purpose === "DEALER_RETURN") {
    if (!input.dealerWarehouseId) throw new Error("Select the dealer");
    const docs: string[] = [];
    for (const [wh, gItems] of groups) {
      const e = await createStockEntry({
        purpose: "MATERIAL_TRANSFER",
        fromWarehouseId: input.dealerWarehouseId,
        toWarehouseId: wh,
        remarks: "Dealer return" + (input.remarks?.trim() ? ` — ${input.remarks.trim()}` : ""),
        items: gItems.map((i) => ({
          itemId: i.itemId, qty: i.qty, basicRate: 0, isFinishedItem: false,
          note: "Dealer return", batchNo: "", batchExpiry: "", serials: "",
        })),
      });
      await submitStockEntry(e.id);
      docs.push(e.name);
    }
    return { docs, pending: false };
  }

  // ---- Every stock-OUT → a PENDING item request for approval ---------------
  const p = input.purpose;
  const isDealer = PURPOSE_META[p].party === "dealer";
  let dealerId: string | null = null;
  if (isDealer) {
    if (!input.dealerWarehouseId) throw new Error("Select the dealer");
    const w = await prisma.warehouse.findUnique({
      where: { id: input.dealerWarehouseId },
      select: { dealerId: true },
    });
    dealerId = w?.dealerId ?? null;
    if (!dealerId) throw new Error("That warehouse isn't linked to a dealer — pick a dealer store.");
  }
  if (p === "SELL_CUSTOMER" && !input.customerId)
    throw new Error("Select the customer for a sale");

  const channel = isDealer ? "DEALER" : "INDEPENDENT_CUSTOMER";
  const usage =
    p === "ALLOCATE_DEALER" ? null : p === "WARRANTY_ISSUE" ? "WARRANTY_SERVICE" : "FOR_SALE";

  const docs: string[] = [];
  for (const [wh, gItems] of groups) {
    const r = await createItemRequest(
      {
        channel,
        priority: "NORMAL",
        requiredBy: null,
        sourceWarehouseId: wh,
        targetWarehouseId: isDealer ? input.dealerWarehouseId! : null,
        dealerId,
        customerId: isDealer ? null : (input.customerId ?? null),
        referenceNo: input.reference?.trim() || undefined,
        usage: usage as never,
        warrantyClaimId: p === "WARRANTY_ISSUE" ? (input.warrantyClaimId ?? null) : null,
        purpose: PURPOSE_META[p].label,
        remarks: input.remarks?.trim() || undefined,
        lines: gItems.map((i) => ({ itemId: i.itemId, qty: i.qty })),
      },
      requestedBy,
    );
    docs.push(r.name);
  }
  return { docs, pending: true };
}
