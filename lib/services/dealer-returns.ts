import { prisma } from "@/lib/prisma";
import { createStockEntry, submitStockEntry } from "./stock-entry";
import {
  RETURN_REASONS,
  WRITE_OFF_REASONS,
  isWriteOffReason,
} from "./allocations";

// Dealer / distributor returns — the mirror of the manufacturing return flow,
// but out of a DEALER warehouse instead of a production store. A dealer sends
// stock back (excess, wrong item, damaged, or for replacement); Stock / Admin
// reviews each and either scraps it (gone from inventory) or, for a damaged /
// replacement return, scraps it AND re-allocates a fresh one back to the dealer
// from main stock. Nothing moves until the return is accepted.
//
// Tagged with a DISTINCT referenceNo so these never mix with manufacturing
// returns (which share the same MATERIAL_ISSUE / MATERIAL_TRANSFER purposes but
// move out of production stores, not dealer warehouses).
const DEALER_RETURN_TAG = "DEALER_RETURN";

export { RETURN_REASONS, WRITE_OFF_REASONS, isWriteOffReason };

// DRAFT = awaiting review, SUBMITTED = accepted (posted), CANCELLED = rejected.
const RETURN_STATUS: Record<string, string> = {
  DRAFT: "Pending",
  SUBMITTED: "Accepted",
  CANCELLED: "Rejected",
};

export type DealerReturnInput = {
  dealerWarehouseId: string;
  reason: string;
  remarks?: string | null;
  lines: { itemId: string; qty: number }[];
};

// Raise a dealer return as a DRAFT. Good stock (excess / wrong item) is routed
// back to each item's own home warehouse; damaged / for-replacement stock is
// written off (a Material Issue out of the dealer warehouse). No stock moves
// until Stock / Admin accepts it.
export async function createDealerReturn(
  input: DealerReturnInput,
  by?: string | null,
): Promise<{ entries: { id: string; name: string }[] }> {
  const wh = await prisma.warehouse.findUnique({
    where: { id: input.dealerWarehouseId },
    select: {
      id: true,
      warehouseName: true,
      dealerId: true,
      dealer: { select: { name: true } },
    },
  });
  if (!wh) throw new Error("Dealer warehouse not found");
  if (!wh.dealerId)
    throw new Error(`"${wh.warehouseName}" is not a dealer / distributor store`);
  const dealerWhId = wh.id;
  const dealerName = wh.dealer?.name ?? wh.warehouseName;

  const lines = input.lines.filter((l) => l.itemId && Number(l.qty) > 0);
  if (lines.length === 0) throw new Error("Add at least one item to return");

  const reason = input.reason?.trim() || "Excess / unused";
  const writeOff = isWriteOffReason(reason);
  const note = input.remarks?.trim();
  const remarks = `Return (${reason}) · ${dealerName}${note ? ` — ${note}` : ""}`;
  const toLine = (l: { itemId: string; qty: number }) => ({
    itemId: l.itemId,
    qty: Number(l.qty),
    basicRate: 0,
    isFinishedItem: false,
    note: `Return · ${dealerName}`,
    batchNo: "",
    batchExpiry: "",
    serials: "",
  });
  const tag = async (entry: { id: string; name: string }) => {
    await prisma.stockEntry.update({
      where: { id: entry.id },
      data: { referenceNo: DEALER_RETURN_TAG },
    });
    return entry;
  };

  // Written off → one Material Issue out of the dealer warehouse (no destination).
  if (writeOff) {
    const entry = await createStockEntry(
      {
        purpose: "MATERIAL_ISSUE",
        fromWarehouseId: dealerWhId,
        toWarehouseId: null,
        remarks,
        items: lines.map(toLine),
      },
      by,
    );
    return { entries: [await tag(entry)] };
  }

  // Good stock → back to each item's own default warehouse (grouped per home).
  const items = await prisma.item.findMany({
    where: { id: { in: lines.map((l) => l.itemId) } },
    select: { id: true, itemCode: true, defaultWarehouseId: true },
  });
  const homeOf = new Map(items.map((i) => [i.id, i.defaultWarehouseId]));
  const codeOf = new Map(items.map((i) => [i.id, i.itemCode]));
  const byHome = new Map<string, typeof lines>();
  for (const l of lines) {
    const home = homeOf.get(l.itemId) ?? null;
    if (!home)
      throw new Error(
        `No default warehouse set for ${codeOf.get(l.itemId) ?? "an item"} — set one on the item to return it`,
      );
    if (home === dealerWhId)
      throw new Error(`${codeOf.get(l.itemId)}'s home warehouse is the dealer store`);
    const g = byHome.get(home) ?? [];
    g.push(l);
    byHome.set(home, g);
  }
  const entries: { id: string; name: string }[] = [];
  for (const [home, group] of byHome) {
    const entry = await createStockEntry(
      {
        purpose: "MATERIAL_TRANSFER",
        fromWarehouseId: dealerWhId,
        toWarehouseId: home,
        remarks,
        items: group.map(toLine),
      },
      by,
    );
    entries.push(await tag(entry));
  }
  return { entries };
}

// Keep the original note; append the reviewer's note on its own line.
function appendReviewNote(existing: string | null, line: string): string {
  return existing ? `${existing}\n${line}` : line;
}

// Stock / Admin accepts a pending dealer return — posts the stock movement.
// "replace" (damaged / replacement only) also sends a fresh one of each item
// from its home warehouse back into the dealer's store, so the dealer's holding
// stays level while the damaged unit leaves and main stock drops.
export async function acceptDealerReturn(
  id: string,
  opts?: { mode?: "scrap" | "replace"; note?: string },
  by?: string | null,
): Promise<{ id: string; name: string; replacement: { id: string; name: string }[] }> {
  const mode = opts?.mode ?? "scrap";
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: DEALER_RETURN_TAG },
    select: {
      id: true,
      name: true,
      status: true,
      remarks: true,
      purpose: true,
      fromWarehouseId: true,
      items: { select: { itemId: true, qty: true } },
    },
  });
  if (!e) throw new Error("Return not found");
  if (e.status !== "DRAFT")
    throw new Error("This return has already been accepted or rejected");

  const writeOff = e.purpose === "MATERIAL_ISSUE";
  if (mode === "replace" && !writeOff)
    throw new Error(
      "Replacement only applies to a scrapped (damaged / replacement) return",
    );

  const reviewNote = opts?.note?.trim();
  const tag = mode === "replace" ? "Replaced" : "Accepted";
  if (reviewNote)
    await prisma.stockEntry.update({
      where: { id },
      data: { remarks: appendReviewNote(e.remarks, `${tag}: ${reviewNote}`) },
    });

  // Post the return itself — write-off (scrap) or restock to home.
  await submitStockEntry(id);

  // Replacement: fresh one of each item from its home warehouse → dealer store.
  let replacement: { id: string; name: string }[] = [];
  if (mode === "replace") {
    if (!e.fromWarehouseId)
      throw new Error("Can't find the dealer store to re-allocate the replacement to");
    const dealerWhId = e.fromWarehouseId;
    const items = await prisma.item.findMany({
      where: { id: { in: e.items.map((i) => i.itemId) } },
      select: { id: true, itemCode: true, defaultWarehouseId: true },
    });
    const homeById = new Map(items.map((i) => [i.id, i.defaultWarehouseId]));
    const missing = items.filter((i) => !i.defaultWarehouseId);
    if (missing.length)
      throw new Error(
        `No home warehouse set to pull a replacement from: ${missing.map((m) => m.itemCode).join(", ")}`,
      );
    // Group the replacement by each item's home warehouse (one transfer each).
    const byHome = new Map<string, { itemId: string; qty: number }[]>();
    for (const i of e.items) {
      const home = homeById.get(i.itemId)!;
      const g = byHome.get(home) ?? [];
      g.push({ itemId: i.itemId, qty: i.qty });
      byHome.set(home, g);
    }
    for (const [home, group] of byHome) {
      const entry = await createStockEntry(
        {
          purpose: "MATERIAL_TRANSFER",
          fromWarehouseId: home,
          toWarehouseId: dealerWhId,
          remarks: `Replacement for return ${e.name}`,
          items: group.map((l) => ({
            itemId: l.itemId,
            qty: l.qty,
            basicRate: 0,
            isFinishedItem: false,
            note: `Replacement · return ${e.name}`,
            batchNo: "",
            batchExpiry: "",
            serials: "",
          })),
        },
        by,
      );
      await submitStockEntry(entry.id);
      replacement.push({ id: entry.id, name: entry.name });
    }
  }

  return { id: e.id, name: e.name, replacement };
}

// Stock / Admin rejects a pending dealer return — nothing moves.
export async function rejectDealerReturn(id: string, note?: string): Promise<void> {
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: DEALER_RETURN_TAG },
    select: { id: true, status: true, remarks: true },
  });
  if (!e) throw new Error("Return not found");
  if (e.status !== "DRAFT") throw new Error("Only a pending return can be rejected");
  const reviewNote = note?.trim();
  await prisma.stockEntry.update({
    where: { id },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      ...(reviewNote
        ? { remarks: appendReviewNote(e.remarks, `Rejected: ${reviewNote}`) }
        : {}),
    },
  });
}

export type DealerReturnRow = {
  id: string;
  name: string;
  status: string;
  postingAt: string;
  dealerName: string | null;
  destination: string | null;
  writeOff: boolean;
  reason: string | null;
  itemCount: number;
  units: number;
  totalValue: number;
  createdBy: string | null;
};

export async function listDealerReturns(dealerId?: string): Promise<DealerReturnRow[]> {
  const rows = await prisma.stockEntry.findMany({
    where: {
      referenceNo: DEALER_RETURN_TAG,
      ...(dealerId ? { fromWarehouse: { dealerId } } : {}),
    },
    orderBy: { postingAt: "desc" },
    take: 200,
    select: {
      id: true,
      name: true,
      status: true,
      postingAt: true,
      createdBy: true,
      remarks: true,
      purpose: true,
      fromWarehouse: { select: { dealer: { select: { name: true } } } },
      toWarehouse: { select: { warehouseName: true } },
      items: { select: { qty: true, amount: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    status: RETURN_STATUS[r.status] ?? r.status,
    postingAt: r.postingAt.toISOString(),
    dealerName: r.fromWarehouse?.dealer?.name ?? null,
    writeOff: r.purpose === "MATERIAL_ISSUE",
    destination:
      r.purpose === "MATERIAL_ISSUE"
        ? "Written off"
        : (r.toWarehouse?.warehouseName ?? null),
    reason: r.remarks?.match(/Return \(([^)]+)\)/)?.[1] ?? null,
    itemCount: r.items.length,
    units: r.items.reduce((s, i) => s + i.qty, 0),
    totalValue: r.items.reduce((s, i) => s + Number(i.amount), 0),
    createdBy: r.createdBy ?? null,
  }));
}

export type DealerReturnDetail = {
  id: string;
  name: string;
  status: string;
  postingAt: string;
  dealerName: string | null;
  fromStore: string | null;
  destination: string | null;
  writeOff: boolean;
  reason: string | null;
  remarks: string | null;
  createdBy: string | null;
  units: number;
  totalValue: number;
  lines: {
    itemId: string;
    itemCode: string;
    itemName: string;
    uom: string;
    qty: number;
    valuationRate: number;
    amount: number;
  }[];
};

export async function getDealerReturn(id: string): Promise<DealerReturnDetail | null> {
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: DEALER_RETURN_TAG },
    select: {
      id: true,
      name: true,
      status: true,
      postingAt: true,
      remarks: true,
      createdBy: true,
      purpose: true,
      fromWarehouse: {
        select: { warehouseName: true, dealer: { select: { name: true } } },
      },
      toWarehouse: { select: { warehouseName: true } },
      items: {
        select: {
          qty: true,
          valuationRate: true,
          amount: true,
          item: { select: { id: true, itemCode: true, itemName: true, stockUom: true } },
        },
      },
    },
  });
  if (!e) return null;
  return {
    id: e.id,
    name: e.name,
    status: RETURN_STATUS[e.status] ?? e.status,
    postingAt: e.postingAt.toISOString(),
    dealerName: e.fromWarehouse?.dealer?.name ?? null,
    fromStore: e.fromWarehouse?.warehouseName ?? null,
    writeOff: e.purpose === "MATERIAL_ISSUE",
    destination:
      e.purpose === "MATERIAL_ISSUE"
        ? "Written off"
        : (e.toWarehouse?.warehouseName ?? null),
    reason: e.remarks?.match(/Return \(([^)]+)\)/)?.[1] ?? null,
    remarks: e.remarks ?? null,
    createdBy: e.createdBy ?? null,
    units: e.items.reduce((s, i) => s + i.qty, 0),
    totalValue: e.items.reduce((s, i) => s + Number(i.amount), 0),
    lines: e.items.map((i) => ({
      itemId: i.item.id,
      itemCode: i.item.itemCode,
      itemName: i.item.itemName,
      uom: i.item.stockUom,
      qty: i.qty,
      valuationRate: Number(i.valuationRate),
      amount: Number(i.amount),
    })),
  };
}
