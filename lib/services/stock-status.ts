import { prisma } from "@/lib/prisma";
import type {
  HoldValues,
  ReleaseHoldValues,
  StockHoldRow,
  StockStatus,
} from "@/features/stock-status/schema";

// First-class stock statuses (PRD §5.2). A "hold" moves available stock into a
// non-available status (Quality Inspection / Blocked / Damaged / Scrap …) IN
// PLACE — the stock is still physically on hand and valued, so there is no stock
// ledger movement; only the available/held split changes. Availability
// (reservations + issue checks) subtracts Bin.heldQty, so held stock can't be
// reserved or issued until released.

function keyLock(itemId: string, warehouseId: string) {
  return `${itemId}:${warehouseId}`;
}

// Move `qty` from available → a held status.
export async function holdStock(values: HoldValues, by?: string | null) {
  const qty = Number(values.qty);
  if (!(qty > 0)) throw new Error("Quantity must be positive");

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${keyLock(
      values.itemId,
      values.warehouseId,
    )}, 0))`;

    // Atomic: only hold what is genuinely available right now.
    const affected = await tx.$executeRaw`
      UPDATE "Bin"
         SET "heldQty" = "heldQty" + ${qty},
             "updatedAt" = now()
       WHERE "itemId" = ${values.itemId}::uuid
         AND "warehouseId" = ${values.warehouseId}::uuid
         AND ("actualQty" - "reservedQty" - "heldQty") >= ${qty}
    `;
    if (affected === 0) {
      const bin = await tx.bin.findUnique({
        where: {
          itemId_warehouseId: {
            itemId: values.itemId,
            warehouseId: values.warehouseId,
          },
        },
      });
      const avail =
        (bin?.actualQty ?? 0) - (bin?.reservedQty ?? 0) - (bin?.heldQty ?? 0);
      throw new Error(
        `Only ${avail} available to hold in this warehouse (on-hand minus reserved and already-held).`,
      );
    }

    await tx.stockHold.upsert({
      where: {
        itemId_warehouseId_status: {
          itemId: values.itemId,
          warehouseId: values.warehouseId,
          status: values.status,
        },
      },
      update: { qty: { increment: qty } },
      create: {
        itemId: values.itemId,
        warehouseId: values.warehouseId,
        status: values.status,
        qty,
      },
    });
    await tx.stockHoldEvent.create({
      data: {
        itemId: values.itemId,
        warehouseId: values.warehouseId,
        status: values.status,
        qty,
        reason: values.reason?.trim() || null,
        byUser: by ?? null,
      },
    });
  });
  return { ok: true };
}

// Move `qty` from a held status back to available.
export async function releaseStock(
  values: ReleaseHoldValues,
  by?: string | null,
) {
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
          status: values.status,
        },
      },
    });
    if (!hold || hold.qty < qty - 1e-9)
      throw new Error(
        `Only ${hold?.qty ?? 0} held in this status — can't release ${qty}.`,
      );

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
    await tx.stockHoldEvent.create({
      data: {
        itemId: values.itemId,
        warehouseId: values.warehouseId,
        status: values.status,
        qty: -qty,
        reason: values.reason?.trim() || null,
        byUser: by ?? null,
      },
    });
  });
  return { ok: true };
}

async function toRows(
  holds: {
    id: string;
    itemId: string;
    warehouseId: string;
    status: StockStatus;
    qty: number;
  }[],
): Promise<StockHoldRow[]> {
  const whIds = Array.from(new Set(holds.map((h) => h.warehouseId)));
  const whs = whIds.length
    ? await prisma.warehouse.findMany({
        where: { id: { in: whIds } },
        select: { id: true, warehouseName: true },
      })
    : [];
  const name = new Map(whs.map((w) => [w.id, w.warehouseName]));
  return holds.map((h) => ({
    id: h.id,
    itemId: h.itemId,
    warehouseId: h.warehouseId,
    warehouse: name.get(h.warehouseId) ?? "—",
    status: h.status,
    qty: h.qty,
  }));
}

export async function getItemHolds(itemId: string): Promise<StockHoldRow[]> {
  const holds = await prisma.stockHold.findMany({
    where: { itemId, qty: { gt: 0 } },
    orderBy: { status: "asc" },
  });
  return toRows(holds);
}

export async function getWarehouseHolds(
  warehouseId: string,
): Promise<StockHoldRow[]> {
  const holds = await prisma.stockHold.findMany({
    where: { warehouseId, qty: { gt: 0 } },
    orderBy: { status: "asc" },
  });
  return toRows(holds);
}
