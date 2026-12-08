import type { Prisma } from "@prisma/client";
import { entityBarcode } from "@/lib/entity-barcode";

// Split a pasted serials blob (one per line, or comma/semicolon separated) into
// clean, de-duplicated serial numbers.
export function parseSerials(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[\n,;]+/)) {
    const s = part.trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

// Register serial numbers received into stock (status IN_STOCK). Validates the
// count against the received qty and rejects serials that already exist.
export async function receiveSerials(
  tx: Prisma.TransactionClient,
  p: {
    itemId: string;
    warehouseId: string | null;
    qty: number;
    serials: string[];
    // Provenance stamped onto each unit (optional — capture is best-effort).
    supplierId?: string | null;
    inVoucherType?: string | null;
    inVoucherNo?: string | null;
    unitCost?: number | null;
  },
): Promise<void> {
  if (p.serials.length === 0) return; // capture is optional
  if (p.serials.length !== Math.round(p.qty))
    throw new Error(
      `Enter exactly ${Math.round(p.qty)} serial number(s) — got ${p.serials.length}.`,
    );
  const dupes = await tx.serialNo.findMany({
    where: { itemId: p.itemId, serialNo: { in: p.serials } },
    select: { serialNo: true },
  });
  if (dupes.length)
    throw new Error(
      `Serial(s) already exist for this item: ${dupes.map((d) => d.serialNo).join(", ")}`,
    );
  const item = await tx.item.findUnique({
    where: { id: p.itemId },
    select: { itemCode: true, storageBinId: true },
  });
  await tx.serialNo.createMany({
    data: p.serials.map((serialNo) => ({
      itemId: p.itemId,
      serialNo,
      barcode: entityBarcode(item?.itemCode ?? "ITEM", serialNo),
      warehouseId: p.warehouseId,
      status: "IN_STOCK" as const,
      supplierId: p.supplierId ?? null,
      inVoucherType: p.inVoucherType ?? null,
      inVoucherNo: p.inVoucherNo ?? null,
      unitCost: p.unitCost ?? null,
      // Default the unit's physical location to the item's assigned bin.
      storageBinId: item?.storageBinId ?? null,
    })),
  });
}

// Consume serials on issue: auto-pick the oldest IN_STOCK units for the item
// (preferring the issuing warehouse) and flip them to DELIVERED, stamping the
// voucher so a cancel can restore them. Lenient — marks up to `qty`.
export async function consumeSerials(
  tx: Prisma.TransactionClient,
  p: {
    itemId: string;
    warehouseId: string;
    qty: number;
    voucherType: string;
    voucherNo: string;
  },
): Promise<number> {
  const n = Math.round(p.qty);
  if (n <= 0) return 0;
  const picked = await tx.serialNo.findMany({
    where: {
      itemId: p.itemId,
      status: "IN_STOCK",
      OR: [{ warehouseId: p.warehouseId }, { warehouseId: null }],
    },
    orderBy: { createdAt: "asc" },
    take: n,
    select: { id: true },
  });
  if (picked.length === 0) return 0;
  await tx.serialNo.updateMany({
    where: { id: { in: picked.map((s) => s.id) } },
    data: {
      status: "DELIVERED",
      outVoucherType: p.voucherType,
      outVoucherNo: p.voucherNo,
    },
  });
  return picked.length;
}

// Consume the EXACT serials/VINs provided (not FIFO): validates each is in stock
// at the issuing warehouse and that the count matches the qty, then flips them to
// DELIVERED. Use this when the document names the specific units to dispatch.
export async function consumeSpecificSerials(
  tx: Prisma.TransactionClient,
  p: {
    itemId: string;
    warehouseId: string;
    serials: string[];
    qty: number;
    voucherType: string;
    voucherNo: string;
  },
): Promise<number> {
  if (p.serials.length === 0) return 0;
  const expected = Math.round(p.qty);
  if (p.serials.length !== expected)
    throw new Error(
      `Enter exactly ${expected} serial/VIN number(s) — got ${p.serials.length}.`,
    );
  const found = await tx.serialNo.findMany({
    where: {
      itemId: p.itemId,
      serialNo: { in: p.serials },
      status: "IN_STOCK",
      OR: [{ warehouseId: p.warehouseId }, { warehouseId: null }],
    },
    select: { id: true, serialNo: true },
  });
  const foundSet = new Set(found.map((s) => s.serialNo));
  const missing = p.serials.filter((s) => !foundSet.has(s));
  if (missing.length)
    throw new Error(
      `Not in stock at this warehouse: ${missing.join(", ")}. Dispatch the exact unit(s) on hand.`,
    );
  await tx.serialNo.updateMany({
    where: { id: { in: found.map((s) => s.id) } },
    data: {
      status: "DELIVERED",
      outVoucherType: p.voucherType,
      outVoucherNo: p.voucherNo,
    },
  });
  return found.length;
}

// Remove serials that a receipt created (on cancel of that receipt). Only
// deletes units still IN_STOCK — ones already issued are left alone.
export async function removeReceivedSerials(
  tx: Prisma.TransactionClient,
  p: { itemId: string; serials: string[] },
): Promise<void> {
  if (p.serials.length === 0) return;
  await tx.serialNo.deleteMany({
    where: { itemId: p.itemId, serialNo: { in: p.serials }, status: "IN_STOCK" },
  });
}

// Restore serials delivered by a voucher back to IN_STOCK (on cancel).
export async function restoreSerials(
  tx: Prisma.TransactionClient,
  p: { voucherType: string; voucherNo: string },
): Promise<void> {
  await tx.serialNo.updateMany({
    where: { outVoucherType: p.voucherType, outVoucherNo: p.voucherNo },
    data: { status: "IN_STOCK", outVoucherType: null, outVoucherNo: null },
  });
}
