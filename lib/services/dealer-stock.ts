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

// One row of allocation history — a stock transfer to a dealer (ALLOCATE) or
// back from one (RETURN). Covers both the Allocate/Return form and dealer
// item-request fulfilments (both post a MATERIAL_TRANSFER to a dealer warehouse).
export type DealerAllocationRow = {
  id: string;
  ref: string; // stock-entry name
  at: string;
  direction: "ALLOCATE" | "RETURN";
  dealerId: string | null;
  dealerName: string | null;
  counterparty: string | null; // the company warehouse side
  items: number;
  itemsLabel: string; // "Helmet +2 more"
  qty: number;
  value: number;
  status: string;
  remarks: string | null;
};

export type DealerAllocationDetail = {
  id: string;
  ref: string;
  at: string;
  direction: "ALLOCATE" | "RETURN";
  dealerId: string | null;
  dealerName: string | null;
  dealerLogoUrl: string | null;
  dealerBannerUrl: string | null;
  dealerWarehouse: string | null;
  counterparty: string | null;
  status: string;
  remarks: string | null;
  totalQty: number;
  totalValue: number;
  lines: {
    itemId: string;
    itemCode: string;
    itemName: string;
    uom: string;
    qty: number;
    rate: number;
    amount: number;
  }[];
};

export async function getDealerAllocation(
  id: string,
): Promise<DealerAllocationDetail | null> {
  const se = await prisma.stockEntry.findUnique({
    where: { id },
    include: {
      items: {
        include: { item: { select: { itemCode: true, itemName: true, stockUom: true } } },
      },
      fromWarehouse: { select: { warehouseName: true, dealerId: true, dealer: { select: { name: true, logoUrl: true, bannerUrl: true } } } },
      toWarehouse: { select: { warehouseName: true, dealerId: true, dealer: { select: { name: true, logoUrl: true, bannerUrl: true } } } },
    },
  });
  if (!se || se.purpose !== "MATERIAL_TRANSFER") return null;
  const toDealer = !!se.toWarehouse?.dealerId;
  const dealerWh = toDealer ? se.toWarehouse : se.fromWarehouse;
  const companyWh = toDealer ? se.fromWarehouse : se.toWarehouse;
  if (!dealerWh?.dealerId) return null; // not a dealer allocation
  const lines = se.items.map((d) => ({
    itemId: d.itemId,
    itemCode: d.item.itemCode,
    itemName: d.item.itemName,
    uom: d.item.stockUom,
    qty: d.qty,
    rate: Number(d.valuationRate ?? 0),
    amount: Number(d.amount),
  }));
  return {
    id: se.id,
    ref: se.name,
    at: se.postingAt.toISOString(),
    direction: toDealer ? "ALLOCATE" : "RETURN",
    dealerId: dealerWh.dealerId,
    dealerName: dealerWh.dealer?.name ?? null,
    dealerLogoUrl: dealerWh.dealer?.logoUrl ?? null,
    dealerBannerUrl: dealerWh.dealer?.bannerUrl ?? null,
    dealerWarehouse: dealerWh.warehouseName,
    counterparty: companyWh?.warehouseName ?? null,
    status: se.status,
    remarks: se.remarks ?? null,
    totalQty: lines.reduce((s, l) => s + l.qty, 0),
    totalValue: lines.reduce((s, l) => s + l.amount, 0),
    lines,
  };
}

export async function listDealerAllocations(
  dealerId?: string,
): Promise<DealerAllocationRow[]> {
  const rows = await prisma.stockEntry.findMany({
    where: {
      purpose: "MATERIAL_TRANSFER",
      OR: [
        { toWarehouse: { dealerId: { not: null } } },
        { fromWarehouse: { dealerId: { not: null } } },
      ],
    },
    orderBy: { postingAt: "desc" },
    take: 300,
    include: {
      items: {
        select: { qty: true, amount: true, item: { select: { itemCode: true, itemName: true } } },
      },
      fromWarehouse: { select: { warehouseName: true, dealerId: true, dealer: { select: { name: true } } } },
      toWarehouse: { select: { warehouseName: true, dealerId: true, dealer: { select: { name: true } } } },
    },
  });

  return rows
    .map((se): DealerAllocationRow => {
      const toDealer = !!se.toWarehouse?.dealerId;
      const dealerWh = toDealer ? se.toWarehouse : se.fromWarehouse;
      const companyWh = toDealer ? se.fromWarehouse : se.toWarehouse;
      const first = se.items[0];
      const itemsLabel = first
        ? `${first.item.itemName}${se.items.length > 1 ? ` +${se.items.length - 1} more` : ""}`
        : "—";
      return {
        id: se.id,
        ref: se.name,
        at: se.postingAt.toISOString(),
        direction: toDealer ? "ALLOCATE" : "RETURN",
        dealerId: dealerWh?.dealerId ?? null,
        dealerName: dealerWh?.dealer?.name ?? null,
        counterparty: companyWh?.warehouseName ?? null,
        items: se.items.length,
        itemsLabel,
        qty: se.items.reduce((s, d) => s + d.qty, 0),
        value: se.items.reduce((s, d) => s + Number(d.amount), 0),
        status: se.status,
        remarks: se.remarks ?? null,
      };
    })
    .filter((r) => !dealerId || r.dealerId === dealerId);
}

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

// What a dealer already holds and has on order, keyed by itemId — so the
// request form can warn "you already hold N, M on the way" before they
// re-request the same thing.
export type DealerItemPosition = { held: number; onOrder: number };

export async function getDealerItemPositions(
  dealerId: string,
): Promise<Record<string, DealerItemPosition>> {
  const pos: Record<string, DealerItemPosition> = {};
  const bump = (itemId: string, patch: Partial<DealerItemPosition>) => {
    const cur = pos[itemId] ?? { held: 0, onOrder: 0 };
    pos[itemId] = {
      held: cur.held + (patch.held ?? 0),
      onOrder: cur.onOrder + (patch.onOrder ?? 0),
    };
  };

  // On hand in the dealer's own warehouse(s).
  for (const l of await getDealerStock(dealerId)) bump(l.itemId, { held: l.qty });

  // Outstanding on open requests (requested but not yet fulfilled).
  const openLines = await prisma.itemRequestLine.findMany({
    where: {
      request: {
        dealerId,
        status: { in: ["PENDING", "APPROVED", "PARTIALLY_APPROVED"] },
      },
    },
    select: { itemId: true, requestedQty: true, fulfilledQty: true },
  });
  for (const l of openLines) {
    const outstanding = Math.max(0, l.requestedQty - l.fulfilledQty);
    if (outstanding > 0) bump(l.itemId, { onOrder: outstanding });
  }
  return pos;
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
