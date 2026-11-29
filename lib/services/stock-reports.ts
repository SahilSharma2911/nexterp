import { prisma } from "@/lib/prisma";

// Stock-control reports: low-stock alerts and inventory ageing. Read-only — they
// aggregate the Bin cache and the immutable stock ledger. No schema of their own.

export type LowStockRow = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  reorderLevel: number;
  onHand: number;
  shortfall: number; // reorderLevel − onHand (how much to order)
  defaultWarehouse: string | null;
};

// Items whose total on-hand has fallen below their reorder level.
export async function getLowStockAlerts(): Promise<LowStockRow[]> {
  const items = await prisma.item.findMany({
    where: { reorderLevel: { gt: 0 }, disabled: false },
    select: {
      id: true,
      itemCode: true,
      itemName: true,
      stockUom: true,
      reorderLevel: true,
      defaultWarehouse: { select: { warehouseName: true } },
    },
  });
  if (items.length === 0) return [];

  const sums = await prisma.bin.groupBy({
    by: ["itemId"],
    where: { itemId: { in: items.map((i) => i.id) } },
    _sum: { actualQty: true },
  });
  const onHandOf = new Map(sums.map((s) => [s.itemId, s._sum.actualQty ?? 0]));

  return items
    .map((i) => {
      const onHand = onHandOf.get(i.id) ?? 0;
      return {
        itemId: i.id,
        itemCode: i.itemCode,
        itemName: i.itemName,
        uom: i.stockUom,
        reorderLevel: i.reorderLevel,
        onHand,
        shortfall: Math.max(0, i.reorderLevel - onHand),
        defaultWarehouse: i.defaultWarehouse?.warehouseName ?? null,
      };
    })
    .filter((r) => r.onHand < r.reorderLevel)
    .sort((a, b) => b.shortfall - a.shortfall);
}

export type AgeBucket = "0–30" | "31–90" | "91–180" | "180+";

export type AgeingRow = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  warehouseId: string;
  warehouse: string;
  qty: number;
  stockValue: number;
  lastReceiptAt: string | null;
  ageDays: number;
  bucket: AgeBucket;
};

export function bucketForAge(days: number): AgeBucket {
  if (days <= 30) return "0–30";
  if (days <= 90) return "31–90";
  if (days <= 180) return "91–180";
  return "180+";
}

const DAY = 86_400_000;

// On-hand stock bucketed by age — days since the most recent inbound movement
// (receipt / production) for that item + warehouse. Slow-movers float to the top.
export async function getStockAgeing(now = new Date()): Promise<AgeingRow[]> {
  const bins = await prisma.bin.findMany({
    where: { actualQty: { gt: 0 } },
    include: {
      item: { select: { itemCode: true, itemName: true, stockUom: true } },
      warehouse: { select: { warehouseName: true } },
    },
  });
  if (bins.length === 0) return [];

  // Most-recent inbound posting per (item, warehouse) in one query.
  const lastInbound = await prisma.stockLedgerEntry.groupBy({
    by: ["itemId", "warehouseId"],
    where: { isCancelled: false, actualQty: { gt: 0 } },
    _max: { postingAt: true },
  });
  const lastOf = new Map(
    lastInbound.map((r) => [`${r.itemId}:${r.warehouseId}`, r._max.postingAt]),
  );

  return bins
    .map((b) => {
      const last =
        lastOf.get(`${b.itemId}:${b.warehouseId}`) ?? b.updatedAt;
      const ageDays = Math.max(0, Math.floor((now.getTime() - last.getTime()) / DAY));
      return {
        id: b.id,
        itemId: b.itemId,
        itemCode: b.item.itemCode,
        itemName: b.item.itemName,
        uom: b.item.stockUom,
        warehouseId: b.warehouseId,
        warehouse: b.warehouse.warehouseName,
        qty: b.actualQty,
        stockValue: Number(b.stockValue),
        lastReceiptAt: last ? last.toISOString() : null,
        ageDays,
        bucket: bucketForAge(ageDays),
      };
    })
    .sort((a, b) => b.ageDays - a.ageDays);
}
