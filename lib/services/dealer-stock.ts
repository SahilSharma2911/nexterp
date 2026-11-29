import { prisma } from "@/lib/prisma";

// Dealer distribution — visibility of stock held in dealer warehouses (mapped via
// Warehouse.dealerId in Phase 2). Allocations/returns to dealers are stock
// transfers to/from these warehouses; this module reads the resulting balances.

export type DealerStockLine = {
  id: string;
  dealerId: string;
  dealerCode: string;
  dealerName: string;
  warehouseId: string;
  warehouse: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  qty: number;
  stockValue: number;
};

export type DealerStockSummaryRow = {
  dealerId: string;
  dealerCode: string;
  dealerName: string;
  warehouses: number;
  items: number;
  totalQty: number;
  stockValue: number;
};

async function dealerBins() {
  return prisma.bin.findMany({
    where: { warehouse: { dealerId: { not: null } } },
    include: {
      item: { select: { itemCode: true, itemName: true, stockUom: true } },
      warehouse: {
        select: {
          warehouseName: true,
          dealerId: true,
          dealer: { select: { code: true, name: true } },
        },
      },
    },
  });
}

// Stock lines held across all dealer warehouses (optionally one dealer).
export async function getDealerStock(
  dealerId?: string,
): Promise<DealerStockLine[]> {
  const bins = await dealerBins();
  return bins
    .filter((b) => b.warehouse.dealerId && b.warehouse.dealer)
    .filter((b) => !dealerId || b.warehouse.dealerId === dealerId)
    .map((b) => ({
      id: b.id,
      dealerId: b.warehouse.dealerId as string,
      dealerCode: b.warehouse.dealer!.code,
      dealerName: b.warehouse.dealer!.name,
      warehouseId: b.warehouseId,
      warehouse: b.warehouse.warehouseName,
      itemId: b.itemId,
      itemCode: b.item.itemCode,
      itemName: b.item.itemName,
      uom: b.item.stockUom,
      qty: b.actualQty,
      stockValue: Number(b.stockValue),
    }))
    .sort(
      (a, b) =>
        a.dealerName.localeCompare(b.dealerName) ||
        a.itemCode.localeCompare(b.itemCode),
    );
}

// Per-dealer rollup: warehouses, distinct items, qty and value.
export async function getDealerStockSummary(): Promise<DealerStockSummaryRow[]> {
  const bins = await dealerBins();
  const byDealer = new Map<
    string,
    {
      code: string;
      name: string;
      warehouses: Set<string>;
      items: Set<string>;
      totalQty: number;
      stockValue: number;
    }
  >();

  for (const b of bins) {
    const id = b.warehouse.dealerId;
    if (!id || !b.warehouse.dealer) continue;
    const cur =
      byDealer.get(id) ??
      {
        code: b.warehouse.dealer.code,
        name: b.warehouse.dealer.name,
        warehouses: new Set<string>(),
        items: new Set<string>(),
        totalQty: 0,
        stockValue: 0,
      };
    cur.warehouses.add(b.warehouseId);
    cur.items.add(b.itemId);
    cur.totalQty += b.actualQty;
    cur.stockValue += Number(b.stockValue);
    byDealer.set(id, cur);
  }

  return Array.from(byDealer.entries())
    .map(([dealerId, v]) => ({
      dealerId,
      dealerCode: v.code,
      dealerName: v.name,
      warehouses: v.warehouses.size,
      items: v.items.size,
      totalQty: v.totalQty,
      stockValue: v.stockValue,
    }))
    .sort((a, b) => b.stockValue - a.stockValue);
}
