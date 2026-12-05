import type { Prisma } from "@prisma/client";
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
  ordered: number; // already on open purchase orders (not yet received)
  uncovered: number; // shortfall still not covered by open POs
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
    _sum: { actualQty: true, orderedQty: true },
  });
  const onHandOf = new Map(sums.map((s) => [s.itemId, s._sum.actualQty ?? 0]));
  const orderedOf = new Map(sums.map((s) => [s.itemId, s._sum.orderedQty ?? 0]));

  return items
    .map((i) => {
      const onHand = onHandOf.get(i.id) ?? 0;
      const ordered = orderedOf.get(i.id) ?? 0;
      const shortfall = Math.max(0, i.reorderLevel - onHand);
      return {
        itemId: i.id,
        itemCode: i.itemCode,
        itemName: i.itemName,
        uom: i.stockUom,
        reorderLevel: i.reorderLevel,
        onHand,
        shortfall,
        ordered,
        uncovered: Math.max(0, shortfall - ordered),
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

export type LedgerSummary = {
  from: string; // ISO — start of the period (1st of this month)
  stockIn: number;
  stockOut: number;
  inValue: number;
  outValue: number;
  transactions: number; // distinct posted vouchers
  adjustments: number; // reconciliation vouchers
};

// Owner overview above the Stock Ledger: this month's inward / outward flow.
export async function getLedgerSummary(filter?: {
  itemId?: string;
  warehouseId?: string;
}): Promise<LedgerSummary> {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const where = {
    isCancelled: false,
    postingAt: { gte: from },
    itemId: filter?.itemId || undefined,
    warehouseId: filter?.warehouseId || undefined,
  };
  const [inAgg, outAgg, vouchers, recos] = await Promise.all([
    prisma.stockLedgerEntry.aggregate({
      where: { ...where, actualQty: { gt: 0 } },
      _sum: { actualQty: true, stockValueDifference: true },
    }),
    prisma.stockLedgerEntry.aggregate({
      where: { ...where, actualQty: { lt: 0 } },
      _sum: { actualQty: true, stockValueDifference: true },
    }),
    prisma.stockLedgerEntry.groupBy({ by: ["voucherType", "voucherNo"], where }),
    prisma.stockLedgerEntry.groupBy({
      by: ["voucherNo"],
      where: { ...where, voucherType: "Stock Reconciliation" },
    }),
  ]);
  return {
    from: from.toISOString(),
    stockIn: inAgg._sum.actualQty ?? 0,
    stockOut: -(outAgg._sum.actualQty ?? 0),
    inValue: Number(inAgg._sum.stockValueDifference ?? 0),
    outValue: -Number(outAgg._sum.stockValueDifference ?? 0),
    transactions: vouchers.length,
    adjustments: recos.length,
  };
}

const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
};

export type StockEntrySummary = {
  received: number; // all inward units this month
  poReceipts: number; // via purchase receipts
  directReceipts: number; // stock entry receipts without a PO (opening / local buys)
  issued: number; // stock entry issues
  transferred: number; // units moved between warehouses
  drafts: number; // entries waiting to be posted
  posted: number; // submitted this month
};

// Owner overview above the Stock Entry list (month to date).
export async function getStockEntrySummary(): Promise<StockEntrySummary> {
  const from = monthStart();
  const submitted = { status: "SUBMITTED" as const, postingAt: { gte: from } };
  const sumQty = (where: Prisma.StockEntryDetailWhereInput) =>
    prisma.stockEntryDetail
      .aggregate({ where, _sum: { qty: true } })
      .then((a) => a._sum.qty ?? 0);
  const [inAll, pr, direct, issued, transferred, drafts, posted] = await Promise.all([
    prisma.stockLedgerEntry
      .aggregate({
        where: { isCancelled: false, postingAt: { gte: from }, actualQty: { gt: 0 } },
        _sum: { actualQty: true },
      })
      .then((a) => a._sum.actualQty ?? 0),
    prisma.stockLedgerEntry
      .aggregate({
        where: {
          isCancelled: false,
          postingAt: { gte: from },
          voucherType: "Purchase Receipt",
          actualQty: { gt: 0 },
        },
        _sum: { actualQty: true },
      })
      .then((a) => a._sum.actualQty ?? 0),
    sumQty({ stockEntry: { ...submitted, purpose: "MATERIAL_RECEIPT", workOrderId: null } }),
    sumQty({ stockEntry: { ...submitted, purpose: "MATERIAL_ISSUE" } }),
    sumQty({ stockEntry: { ...submitted, purpose: "MATERIAL_TRANSFER" } }),
    prisma.stockEntry.count({ where: { status: "DRAFT" } }),
    prisma.stockEntry.count({ where: submitted }),
  ]);
  return {
    received: inAll,
    poReceipts: pr,
    directReceipts: direct,
    issued,
    transferred,
    drafts,
    posted,
  };
}

export type ReservationSummary = {
  activeCount: number;
  activeQty: number;
  byPurpose: { purpose: string; qty: number }[];
  fulfilledThisMonth: number;
  releasedThisMonth: number;
};

export async function getReservationSummary(): Promise<ReservationSummary> {
  const from = monthStart();
  const [active, byType, fulfilled, released] = await Promise.all([
    prisma.stockReservation.aggregate({
      where: { status: "ACTIVE" },
      _count: true,
      _sum: { qty: true },
    }),
    prisma.stockReservation.groupBy({
      by: ["referenceType"],
      where: { status: "ACTIVE" },
      _sum: { qty: true },
    }),
    prisma.stockReservation.count({
      where: { status: "FULFILLED", updatedAt: { gte: from } },
    }),
    prisma.stockReservation.count({
      where: { status: "RELEASED", updatedAt: { gte: from } },
    }),
  ]);
  const byPurpose = new Map<string, number>();
  for (const r of byType) {
    const k = r.referenceType?.trim() || "Manual";
    byPurpose.set(k, (byPurpose.get(k) ?? 0) + (r._sum.qty ?? 0));
  }
  return {
    activeCount: active._count,
    activeQty: active._sum.qty ?? 0,
    byPurpose: [...byPurpose].map(([purpose, qty]) => ({ purpose, qty })),
    fulfilledThisMonth: fulfilled,
    releasedThisMonth: released,
  };
}

export type ReconciliationSummary = {
  total: number;
  pending: number; // drafts not yet posted
  itemsWithVariance: number;
  accuracy: number | null; // % of counted qty that matched the system
};

export async function getReconciliationSummary(): Promise<ReconciliationSummary> {
  const [total, pending, lines] = await Promise.all([
    prisma.stockReconciliation.count({ where: { status: { not: "CANCELLED" } } }),
    prisma.stockReconciliation.count({ where: { status: "DRAFT" } }),
    prisma.stockReconciliationItem.findMany({
      where: { reconciliation: { status: "SUBMITTED" } },
      select: { qty: true, currentQty: true },
    }),
  ]);
  let variance = 0,
    system = 0,
    withVariance = 0;
  for (const l of lines) {
    const diff = Math.abs(l.qty - l.currentQty);
    if (diff > 0) withVariance++;
    variance += diff;
    system += Math.abs(l.currentQty);
  }
  return {
    total,
    pending,
    itemsWithVariance: withVariance,
    accuracy: system > 0 ? Math.max(0, 100 * (1 - variance / system)) : null,
  };
}
