import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  Reservation,
  ReservationFormValues,
} from "@/features/reservations/schema";

// Stock reservation engine. A reservation is a soft hold on AVAILABLE stock
// (on-hand − already-reserved) for an item in a warehouse. It increments
// Bin.reservedQty so Available = actualQty − reservedQty, without moving any
// physical stock. Releasing / fulfilling frees the hold.

const SORTABLE = ["qty", "status", "createdAt"] as const;

const include = {
  item: { select: { itemCode: true, itemName: true } },
  warehouse: { select: { warehouseName: true } },
} satisfies Prisma.StockReservationInclude;

type Row = Prisma.StockReservationGetPayload<{ include: typeof include }>;

function toItem(r: Row): Reservation {
  return {
    id: r.id,
    itemId: r.itemId,
    itemCode: r.item.itemCode,
    itemName: r.item.itemName,
    warehouseId: r.warehouseId,
    warehouseName: r.warehouse.warehouseName,
    qty: r.qty,
    status: r.status,
    referenceType: r.referenceType,
    referenceNo: r.referenceNo,
    remarks: r.remarks,
    createdAt: r.createdAt.toISOString(),
  };
}

export async function availableQty(itemId: string, warehouseId: string) {
  const bin = await prisma.bin.findUnique({
    where: { itemId_warehouseId: { itemId, warehouseId } },
  });
  const onHand = bin?.actualQty ?? 0;
  const reserved = bin?.reservedQty ?? 0;
  const held = bin?.heldQty ?? 0;
  return { onHand, reserved, held, available: onHand - reserved - held };
}

export async function listReservations(
  p: ListParams,
  filters: { status?: string; itemId?: string; warehouseId?: string } = {},
): Promise<ListResponse<Reservation>> {
  const and: Prisma.StockReservationWhereInput[] = [];
  if (p.search)
    and.push({
      OR: [
        { item: { itemCode: { contains: p.search, mode: "insensitive" } } },
        { item: { itemName: { contains: p.search, mode: "insensitive" } } },
        { referenceNo: { contains: p.search, mode: "insensitive" } },
      ],
    });
  if (filters.status) and.push({ status: filters.status as never });
  if (filters.itemId) and.push({ itemId: filters.itemId });
  if (filters.warehouseId) and.push({ warehouseId: filters.warehouseId });
  const where: Prisma.StockReservationWhereInput = and.length ? { AND: and } : {};
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });

  const [rows, total] = await Promise.all([
    prisma.stockReservation.findMany({
      where,
      include,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
    }),
    prisma.stockReservation.count({ where }),
  ]);
  return { rows: rows.map(toItem), total, page: p.page, limit: p.limit };
}

export async function getReservationById(
  id: string,
): Promise<Reservation | null> {
  const r = await prisma.stockReservation.findUnique({ where: { id }, include });
  return r ? toItem(r) : null;
}

// Throw unless at least `qty` is available (on-hand − reserved) for issue.
// Used by issue/transfer flows so reserved stock can't be consumed out from
// under a hold.
export async function assertAvailable(
  tx: Prisma.TransactionClient,
  itemId: string,
  warehouseId: string,
  qty: number,
  label = "issue",
) {
  const bin = await tx.bin.findUnique({
    where: { itemId_warehouseId: { itemId, warehouseId } },
  });
  const onHand = bin?.actualQty ?? 0;
  const reserved = bin?.reservedQty ?? 0;
  const held = bin?.heldQty ?? 0;
  const available = onHand - reserved - held;
  if (qty > available + 1e-9) {
    throw new Error(
      `Can't ${label} ${qty}: only ${available} available (on-hand ${onHand}, reserved ${reserved}, held ${held}). Release the reservation or hold first.`,
    );
  }
}

export async function createReservation(
  values: ReservationFormValues,
): Promise<Reservation> {
  const qty = Number(values.qty);
  if (!(qty > 0)) throw new Error("Quantity must be positive");

  const r = await prisma.$transaction(async (tx) => {
    // Atomic reserve: the UPDATE only succeeds if enough is still available,
    // so two concurrent reservations can't over-reserve the same stock.
    const affected = await tx.$executeRaw`
      UPDATE "Bin"
         SET "reservedQty" = "reservedQty" + ${qty},
             "projectedQty" = "actualQty" + "orderedQty" + "plannedQty" - ("reservedQty" + ${qty}),
             "updatedAt" = now()
       WHERE "itemId" = ${values.itemId}::uuid
         AND "warehouseId" = ${values.warehouseId}::uuid
         AND ("actualQty" - "reservedQty" - "heldQty") >= ${qty}
    `;
    if (affected === 0) {
      const a = await availableQty(values.itemId, values.warehouseId);
      throw new Error(
        `Only ${a.available} available to reserve (on-hand ${a.onHand}, already reserved ${a.reserved}).`,
      );
    }
    return tx.stockReservation.create({
      data: {
        itemId: values.itemId,
        warehouseId: values.warehouseId,
        qty,
        referenceType: values.referenceType?.trim() || null,
        referenceNo: values.referenceNo?.trim() || null,
        remarks: values.remarks?.trim() || null,
      },
      include,
    });
  });
  return toItem(r);
}

async function close(id: string, status: "RELEASED" | "FULFILLED") {
  const r = await prisma.$transaction(async (tx) => {
    const res = await tx.stockReservation.findUnique({ where: { id } });
    if (!res) throw new Error("Reservation not found");
    if (res.status !== "ACTIVE")
      throw new Error("This reservation is already closed");
    const bin = await tx.bin.findUnique({
      where: {
        itemId_warehouseId: {
          itemId: res.itemId,
          warehouseId: res.warehouseId,
        },
      },
    });
    if (bin) {
      await tx.bin.update({
        where: { id: bin.id },
        // never let the cached reserved figure go negative
        data: { reservedQty: Math.max(0, bin.reservedQty - res.qty) },
      });
    }
    return tx.stockReservation.update({ where: { id }, data: { status }, include });
  });
  return toItem(r);
}

const EPS = 1e-9;
const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

// Called after stock is issued: if on-hand has dropped below reservedQty, the
// reserved stock has physically left, so settle (fulfill/trim) the oldest ACTIVE
// StockReservation holds to the extent of the shortfall and lower Bin.reservedQty
// by exactly what was released. Only touches StockReservation-based holds — any
// remaining excess belongs to the sales-order reservation path, left untouched.
export async function settleStockReservations(
  tx: Prisma.TransactionClient,
  itemId: string,
  warehouseId: string,
) {
  const bin = await tx.bin.findUnique({
    where: { itemId_warehouseId: { itemId, warehouseId } },
  });
  if (!bin) return;
  const actual = bin.actualQty;
  const reserved = bin.reservedQty;
  if (reserved <= actual + EPS) return; // Available still ≥ 0

  let excess = round6(reserved - Math.max(0, actual));
  const active = await tx.stockReservation.findMany({
    where: { itemId, warehouseId, status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
  });
  let released = 0;
  for (const r of active) {
    if (excess <= EPS) break;
    if (r.qty <= excess + EPS) {
      await tx.stockReservation.update({
        where: { id: r.id },
        data: { status: "FULFILLED" },
      });
      released = round6(released + r.qty);
      excess = round6(excess - r.qty);
    } else {
      await tx.stockReservation.update({
        where: { id: r.id },
        data: { qty: round6(r.qty - excess) },
      });
      released = round6(released + excess);
      excess = 0;
    }
  }
  if (released > EPS) {
    const newReserved = round6(reserved - released);
    await tx.bin.update({
      where: { id: bin.id },
      data: {
        reservedQty: newReserved,
        projectedQty: round6(
          actual + bin.orderedQty + bin.plannedQty - newReserved,
        ),
      },
    });
  }
}

export async function releaseReservation(id: string) {
  return close(id, "RELEASED");
}

export async function fulfillReservation(id: string) {
  return close(id, "FULFILLED");
}
