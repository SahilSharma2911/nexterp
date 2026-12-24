import { prisma } from "@/lib/prisma";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type FinishedGoodRow = {
  itemId: string;
  itemCode: string;
  itemName: string;
  variantOf: string | null;
  salesRate: number;
  imageUrl: string | null;
  totalAvailable: number;
  warehouses: { warehouseId: string; name: string; available: number }[];
};

// Finished Goods: the actual products that come out of manufacturing — i.e.
// items produced by a BoM (a non-cancelled BoM). This is the same set the
// vehicle "model" picker allocates from, so manufacturing and DMS stay in sync.
// Catalog items with no BoM (not manufactured here) are intentionally excluded.
export async function getFinishedGoods(): Promise<FinishedGoodRow[]> {
  const bomFg = await prisma.bom.findMany({
    where: { status: { not: "CANCELLED" } },
    select: { itemId: true },
    distinct: ["itemId"],
  });
  const fgIds = Array.from(new Set(bomFg.map((b) => b.itemId)));
  if (fgIds.length === 0) return [];

  const [items, bins] = await Promise.all([
    prisma.item.findMany({
      where: { id: { in: fgIds }, disabled: false },
      select: {
        id: true,
        itemCode: true,
        itemName: true,
        salesRate: true,
        imageUrl: true,
        variantOf: { select: { itemName: true } },
      },
    }),
    prisma.bin.groupBy({
      by: ["itemId", "warehouseId"],
      where: { itemId: { in: fgIds } },
      _sum: { actualQty: true, reservedQty: true, heldQty: true },
    }),
  ]);

  const whIds = Array.from(new Set(bins.map((b) => b.warehouseId)));
  const whs = whIds.length
    ? await prisma.warehouse.findMany({
        where: { id: { in: whIds } },
        select: { id: true, warehouseName: true },
      })
    : [];
  const whName = new Map(whs.map((w) => [w.id, w.warehouseName]));

  // per-item warehouse availability (only locations with free stock)
  const byItem = new Map<string, { warehouseId: string; name: string; available: number }[]>();
  for (const b of bins) {
    const available =
      (b._sum.actualQty ?? 0) - (b._sum.reservedQty ?? 0) - (b._sum.heldQty ?? 0);
    if (available <= 0) continue;
    const list = byItem.get(b.itemId) ?? [];
    list.push({
      warehouseId: b.warehouseId,
      name: whName.get(b.warehouseId) ?? "—",
      available: round2(available),
    });
    byItem.set(b.itemId, list);
  }

  return items
    .map((i) => {
      const warehouses = (byItem.get(i.id) ?? []).sort(
        (a, b) => b.available - a.available,
      );
      return {
        itemId: i.id,
        itemCode: i.itemCode,
        itemName: i.itemName,
        variantOf: i.variantOf?.itemName ?? null,
        salesRate: Number(i.salesRate),
        imageUrl: i.imageUrl ?? null,
        totalAvailable: round2(warehouses.reduce((s, w) => s + w.available, 0)),
        warehouses,
      };
    })
    .sort(
      (a, b) =>
        b.totalAvailable - a.totalAvailable || a.itemName.localeCompare(b.itemName),
    );
}

export type FinishedGoodDetail = {
  itemId: string;
  itemCode: string;
  itemName: string;
  imageUrl: string | null;
  uom: string;
  salesRate: number;
  valuationRate: number;
  totalAvailable: number;
  totalOnHand: number;
  stockValue: number;
  warehouses: { warehouseId: string; name: string; onHand: number; available: number }[];
  boms: { id: string; name: string; version: number; status: string; approvalStatus: string; totalCost: number }[];
  workOrders: { id: string; name: string; qty: number; producedQty: number; rejectedQty: number; status: string; createdAt: string }[];
  units: { id: string; vin: string; status: string; dealerName: string | null }[];
};

// Full detail for one finished good — the product, its live stock, the BoM(s)
// that build it, the work orders that produced it, and the units (vehicles)
// allocated from it. Null if the id isn't a finished good (has no BoM).
export async function getFinishedGood(
  itemId: string,
): Promise<FinishedGoodDetail | null> {
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: {
      id: true,
      itemCode: true,
      itemName: true,
      imageUrl: true,
      stockUom: true,
      salesRate: true,
      valuationRate: true,
    },
  });
  if (!item) return null;

  const [boms, bins, workOrders, units] = await Promise.all([
    prisma.bom.findMany({
      where: { itemId, status: { not: "CANCELLED" } },
      orderBy: { version: "desc" },
      select: { id: true, name: true, version: true, status: true, approvalStatus: true, totalCost: true },
    }),
    prisma.bin.findMany({
      where: { itemId },
      include: { warehouse: { select: { warehouseName: true } } },
    }),
    prisma.workOrder.findMany({
      where: { productionItemId: itemId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, name: true, qty: true, producedQty: true, rejectedQty: true, status: true, createdAt: true },
    }),
    prisma.vehicle.findMany({
      where: { itemId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, vin: true, status: true, dealer: { select: { name: true } } },
    }),
  ]);

  // A finished good must have a BoM; if it doesn't, it's not a finished good.
  if (boms.length === 0) return null;

  const warehouses = bins
    .filter((b) => b.actualQty !== 0 || b.reservedQty !== 0 || b.heldQty !== 0)
    .map((b) => ({
      warehouseId: b.warehouseId,
      name: b.warehouse.warehouseName,
      onHand: round2(b.actualQty),
      available: round2(b.actualQty - b.reservedQty - b.heldQty),
    }))
    .sort((a, b) => b.available - a.available);

  return {
    itemId: item.id,
    itemCode: item.itemCode,
    itemName: item.itemName,
    imageUrl: item.imageUrl ?? null,
    uom: item.stockUom,
    salesRate: Number(item.salesRate),
    valuationRate: Number(item.valuationRate),
    totalAvailable: round2(warehouses.reduce((s, w) => s + w.available, 0)),
    totalOnHand: round2(warehouses.reduce((s, w) => s + w.onHand, 0)),
    stockValue: round2(bins.reduce((s, b) => s + Number(b.stockValue), 0)),
    warehouses,
    boms: boms.map((b) => ({
      id: b.id,
      name: b.name,
      version: b.version,
      status: b.status,
      approvalStatus: b.approvalStatus,
      totalCost: Number(b.totalCost),
    })),
    workOrders: workOrders.map((w) => ({
      id: w.id,
      name: w.name,
      qty: w.qty,
      producedQty: w.producedQty,
      rejectedQty: w.rejectedQty,
      status: w.status,
      createdAt: w.createdAt.toISOString(),
    })),
    units: units.map((v) => ({
      id: v.id,
      vin: v.vin,
      status: v.status,
      dealerName: v.dealer?.name ?? null,
    })),
  };
}
