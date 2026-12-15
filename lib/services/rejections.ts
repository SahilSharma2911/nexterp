import { prisma } from "@/lib/prisma";
import { postStockLedger } from "@/lib/stock-ledger";
import { holdStock, releaseStock } from "@/lib/services/stock-status";
import { notify } from "@/lib/services/notifications";
import {
  DAMAGE_SOURCE_LABELS,
  type DispositionValues,
  type RejectionEvent,
  type RejectionRow,
  type ReportDamageValues,
} from "@/features/rejections/schema";

// Rejection / damage handling (MoM #6). Damaged or rejected stock moves out of
// sellable (available) stock without faking a sale or a production consumption:
//   • Report   → held under the DAMAGED status (still on hand, not available)
//   • Scrap    → written off the ledger (leaves inventory for good)
//   • Restore  → released back to available (repaired / false alarm)
// It all rides on the existing stock-status hold machinery, so the numbers stay
// consistent with Available = on-hand − reserved − held.

function keyLock(itemId: string, warehouseId: string) {
  return `${itemId}:${warehouseId}`;
}

// Mark stock damaged / rejected — a DAMAGED hold, tagged with where the defect
// was found so the reject register reads sensibly.
export async function reportDamage(
  values: ReportDamageValues,
  by?: string | null,
) {
  const reason = `[${DAMAGE_SOURCE_LABELS[values.source]}] ${values.reason.trim()}`;
  await holdStock(
    {
      itemId: values.itemId,
      warehouseId: values.warehouseId,
      status: "DAMAGED",
      qty: values.qty,
      reason,
    },
    by,
  );

  const item = await prisma.item.findUnique({
    where: { id: values.itemId },
    select: { itemCode: true, itemName: true },
  });
  await notify({
    area: "stock",
    event: "STOCK_DAMAGED",
    title: "Stock reported damaged",
    message: `${values.qty} × ${item?.itemName ?? "item"} marked damaged — ${values.reason.trim()}`,
    severity: "WARNING",
    entityType: "Item",
    entityId: values.itemId,
    href: "/stock/rejections",
  });
  return { ok: true };
}

// Scrap damaged stock: remove the DAMAGED hold AND write it off the ledger in
// one transaction, so the physical balance and its value both drop. On-hand
// falls by qty; available is unchanged (the stock was already held, not free).
export async function scrapDamaged(values: DispositionValues, by?: string | null) {
  const qty = Number(values.qty);
  if (!(qty > 0)) throw new Error("Quantity must be positive");

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${keyLock(
      values.itemId,
      values.warehouseId,
    )}, 0))`;

    const hold = await tx.stockHold.findUnique({
      where: {
        itemId_warehouseId_status: {
          itemId: values.itemId,
          warehouseId: values.warehouseId,
          status: "DAMAGED",
        },
      },
    });
    if (!hold || hold.qty < qty - 1e-9)
      throw new Error(
        `Only ${hold?.qty ?? 0} damaged in this warehouse — can't scrap ${qty}.`,
      );

    // Drop the hold and the denormalised held figure on the bin…
    await tx.stockHold.update({
      where: { id: hold.id },
      data: { qty: { decrement: qty } },
    });
    await tx.$executeRaw`
      UPDATE "Bin"
         SET "heldQty" = GREATEST(0, "heldQty" - ${qty}),
             "updatedAt" = now()
       WHERE "itemId" = ${values.itemId}::uuid
         AND "warehouseId" = ${values.warehouseId}::uuid
    `;
    // …then take the quantity off the ledger for good (valued write-off).
    await postStockLedger(tx, {
      itemId: values.itemId,
      warehouseId: values.warehouseId,
      actualQty: -qty,
      voucherType: "Stock Write-Off",
      voucherNo: `WO-${hold.id.slice(0, 8).toUpperCase()}`,
      postingAt: new Date(),
      createdBy: by ?? null,
    });
    // SCRAP-status event marks this as a write-off (vs a DAMAGED release).
    await tx.stockHoldEvent.create({
      data: {
        itemId: values.itemId,
        warehouseId: values.warehouseId,
        status: "SCRAP",
        qty: -qty,
        reason: values.reason?.trim() || "Scrapped",
        byUser: by ?? null,
      },
    });
  });

  const item = await prisma.item.findUnique({
    where: { id: values.itemId },
    select: { itemName: true },
  });
  await notify({
    area: "stock",
    event: "STOCK_SCRAPPED",
    title: "Damaged stock scrapped",
    message: `${qty} × ${item?.itemName ?? "item"} written off inventory`,
    severity: "INFO",
    entityType: "Item",
    entityId: values.itemId,
    href: "/stock/rejections",
  });
  return { ok: true };
}

// Restore damaged stock back to available (repaired, or reported in error).
export async function restoreDamaged(
  values: DispositionValues,
  by?: string | null,
) {
  await releaseStock(
    {
      itemId: values.itemId,
      warehouseId: values.warehouseId,
      status: "DAMAGED",
      qty: values.qty,
      reason: values.reason?.trim() || "Restored to available",
    },
    by,
  );
  return { ok: true };
}

// The reject register: what's currently damaged (held, awaiting a decision) and
// a recent history of reports / scraps / restores.
export async function listRejections(): Promise<{
  open: RejectionRow[];
  events: RejectionEvent[];
}> {
  const holds = await prisma.stockHold.findMany({
    where: { status: "DAMAGED", qty: { gt: 0 } },
    orderBy: { qty: "desc" },
  });
  const events = await prisma.stockHoldEvent.findMany({
    where: { status: { in: ["DAMAGED", "SCRAP"] } },
    orderBy: { at: "desc" },
    take: 60,
  });

  // Resolve item / warehouse / user names in one round-trip each.
  const itemIds = Array.from(
    new Set([...holds, ...events].map((r) => r.itemId)),
  );
  const whIds = Array.from(
    new Set([...holds, ...events].map((r) => r.warehouseId)),
  );
  const [items, whs] = await Promise.all([
    prisma.item.findMany({
      where: { id: { in: itemIds } },
      select: { id: true, itemCode: true, itemName: true },
    }),
    prisma.warehouse.findMany({
      where: { id: { in: whIds } },
      select: { id: true, warehouseName: true },
    }),
  ]);
  const itemBy = new Map(items.map((i) => [i.id, i]));
  const whBy = new Map(whs.map((w) => [w.id, w.warehouseName]));

  const open: RejectionRow[] = holds.map((h) => ({
    itemId: h.itemId,
    itemCode: itemBy.get(h.itemId)?.itemCode ?? "—",
    itemName: itemBy.get(h.itemId)?.itemName ?? "—",
    warehouseId: h.warehouseId,
    warehouse: whBy.get(h.warehouseId) ?? "—",
    qty: h.qty,
  }));

  const eventRows: RejectionEvent[] = events.map((e) => ({
    id: e.id,
    when: e.at.toISOString(),
    itemCode: itemBy.get(e.itemId)?.itemCode ?? "—",
    itemName: itemBy.get(e.itemId)?.itemName ?? "—",
    warehouse: whBy.get(e.warehouseId) ?? "—",
    action:
      e.qty > 0 ? "REPORTED" : e.status === "SCRAP" ? "SCRAPPED" : "RESTORED",
    qty: Math.abs(e.qty),
    reason: e.reason,
    by: e.byUser,
  }));

  return { open, events: eventRows };
}
