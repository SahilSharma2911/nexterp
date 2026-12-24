import { prisma } from "@/lib/prisma";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// All finished-good item ids (items with a non-cancelled BoM).
async function finishedGoodIds(): Promise<string[]> {
  const rows = await prisma.bom.findMany({
    where: { status: { not: "CANCELLED" } },
    select: { itemId: true },
    distinct: ["itemId"],
  });
  return Array.from(new Set(rows.map((r) => r.itemId)));
}

export type FinishedGoodsAnalytics = {
  total: number;
  inStock: number;
  outOfStock: number;
  unitsOnHand: number;
  stockValue: number;
  topByStock: { name: string; value: number }[];
  lifecycle: { name: string; value: number }[];
  pipeline: number;
  delivered: number;
};

// Lifecycle order a unit travels: built → held → assigned → moving → at the
// dealer → inspected → handed over. Each finished unit is a Vehicle (VIN).
const VEHICLE_FLOW: { status: string; label: string }[] = [
  { status: "IN_STOCK", label: "In stock" },
  { status: "ALLOCATED", label: "Allocated" },
  { status: "IN_TRANSIT", label: "In transit" },
  { status: "AT_DEALER", label: "At dealer" },
  { status: "PDI_DONE", label: "PDI done" },
  { status: "DELIVERED", label: "Delivered" },
  { status: "IN_SERVICE", label: "In service" },
];

// Inventory-side analytics for finished goods: how much we hold and what it's
// worth (at cost), which models are stocked deepest, and where every produced
// unit sits on its journey from the factory floor to the customer.
export async function finishedGoodsAnalytics(): Promise<FinishedGoodsAnalytics> {
  const fgIds = await finishedGoodIds();
  const empty: FinishedGoodsAnalytics = {
    total: 0, inStock: 0, outOfStock: 0, unitsOnHand: 0, stockValue: 0,
    topByStock: [], lifecycle: [], pipeline: 0, delivered: 0,
  };
  if (fgIds.length === 0) return empty;

  const [items, bins, vehicles] = await Promise.all([
    prisma.item.findMany({
      where: { id: { in: fgIds }, disabled: false },
      select: { id: true, itemName: true },
    }),
    prisma.bin.groupBy({
      by: ["itemId"],
      where: { itemId: { in: fgIds } },
      _sum: { actualQty: true, reservedQty: true, heldQty: true, stockValue: true },
    }),
    // Every finished unit is a Vehicle (VIN) — the whole fleet's lifecycle, so
    // the stage breakdown reflects all produced units in the field.
    prisma.vehicle.groupBy({ by: ["status"], _count: true }),
  ]);

  const nameOf = new Map(items.map((i) => [i.id, i.itemName]));
  const availByItem = new Map<string, number>();
  let unitsOnHand = 0;
  let stockValue = 0;
  for (const b of bins) {
    const avail =
      (b._sum.actualQty ?? 0) - (b._sum.reservedQty ?? 0) - (b._sum.heldQty ?? 0);
    availByItem.set(b.itemId, Math.max(0, avail));
    unitsOnHand += Math.max(0, avail);
    stockValue += Number(b._sum.stockValue ?? 0);
  }

  const inStock = items.filter((i) => (availByItem.get(i.id) ?? 0) > 0).length;
  const topByStock = items
    .map((i) => ({ name: i.itemName, value: round2(availByItem.get(i.id) ?? 0) }))
    .filter((p) => p.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  const countByStatus = new Map<string, number>(
    vehicles.map((v) => [v.status, v._count]),
  );
  const lifecycle = VEHICLE_FLOW
    .map((f) => ({ name: f.label, value: countByStatus.get(f.status) ?? 0 }))
    .filter((f) => f.value > 0);
  const delivered = countByStatus.get("DELIVERED") ?? 0;
  const pipeline = vehicles.reduce((s, v) => s + v._count, 0) - delivered;

  return {
    total: items.length,
    inStock,
    outOfStock: items.length - inStock,
    unitsOnHand: round2(unitsOnHand),
    stockValue: round2(stockValue),
    topByStock,
    lifecycle,
    pipeline,
    delivered,
  };
}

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
