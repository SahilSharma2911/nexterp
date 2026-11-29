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
const EPS = 1e-9;

// On-hand stock bucketed by age using FIFO: the age of the OLDEST receipt layer
// still (partially) in stock — the oldest receipts are deemed consumed first, so
// a slow-mover with a small recent top-up still reports its genuinely old layer.
export async function getStockAgeing(now = new Date()): Promise<AgeingRow[]> {
  const bins = await prisma.bin.findMany({
    where: { actualQty: { gt: 0 } },
    include: {
      item: { select: { itemCode: true, itemName: true, stockUom: true } },
      warehouse: { select: { warehouseName: true } },
    },
  });
  if (bins.length === 0) return [];

  // All non-cancelled movements for the relevant items/warehouses, oldest-first.
  const itemIds = [...new Set(bins.map((b) => b.itemId))];
  const whIds = [...new Set(bins.map((b) => b.warehouseId))];
  const sles = await prisma.stockLedgerEntry.findMany({
    where: {
      isCancelled: false,
      itemId: { in: itemIds },
      warehouseId: { in: whIds },
    },
    select: { itemId: true, warehouseId: true, actualQty: true, postingAt: true },
    orderBy: { postingAt: "asc" },
  });

  type Pair = { receipts: { qty: number; at: Date }[]; issued: number };
  const byPair = new Map<string, Pair>();
  for (const s of sles) {
    const k = `${s.itemId}:${s.warehouseId}`;
    const g = byPair.get(k) ?? { receipts: [], issued: 0 };
    if (s.actualQty > 0) g.receipts.push({ qty: s.actualQty, at: s.postingAt });
    else g.issued += -s.actualQty;
    byPair.set(k, g);
  }

  return bins
    .map((b) => {
      const g = byPair.get(`${b.itemId}:${b.warehouseId}`);
      let anchor = b.updatedAt;
      if (g && g.receipts.length) {
        // FIFO: skip receipt layers already consumed by total issues; the first
        // layer that survives is the oldest stock still on hand.
        let cum = 0;
        let found = false;
        for (const r of g.receipts) {
          cum += r.qty;
          if (cum > g.issued + EPS) {
            anchor = r.at;
            found = true;
            break;
          }
        }
        if (!found) anchor = g.receipts[g.receipts.length - 1].at;
      }
      const ageDays = Math.max(
        0,
        Math.floor((now.getTime() - anchor.getTime()) / DAY),
      );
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
        lastReceiptAt: anchor.toISOString(),
        ageDays,
        bucket: bucketForAge(ageDays),
      };
    })
    .sort((a, b) => b.ageDays - a.ageDays);
}
