import { prisma } from "@/lib/prisma";
import { overTime, type OverTime, type Ev } from "@/lib/services/production-stores";
import { pickItemPrice } from "@/features/items/schema";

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
  // Build rate over time (units produced) + who built them.
  buildSeries: OverTime;
  byDepartment: { name: string; value: number }[];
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
  const emptyOT: OverTime = { daily: [], weekly: [], monthly: [] };
  const empty: FinishedGoodsAnalytics = {
    total: 0, inStock: 0, outOfStock: 0, unitsOnHand: 0, stockValue: 0,
    topByStock: [], lifecycle: [], pipeline: 0, delivered: 0,
    buildSeries: emptyOT, byDepartment: [],
  };
  if (fgIds.length === 0) return empty;

  const [items, wos, vehicles, buildEntries] = await Promise.all([
    prisma.item.findMany({
      where: { id: { in: fgIds }, disabled: false },
      select: { id: true, itemName: true, valuationRate: true },
    }),
    // Finished goods = what Work Orders actually built (not bin stock, which can
    // include seeded / transferred-in units).
    prisma.workOrder.findMany({
      where: { productionItemId: { in: fgIds } },
      select: { productionItemId: true, producedQty: true, sourceWarehouseId: true },
    }),
    prisma.vehicle.groupBy({ by: ["status"], _count: true }),
    // Dated production events — each MANUFACTURE entry's finished-good line.
    prisma.stockEntry.findMany({
      where: { purpose: "MANUFACTURE", workOrder: { productionItemId: { in: fgIds } } },
      select: { postingAt: true, items: { where: { isFinishedItem: true }, select: { qty: true } } },
    }),
  ]);

  const producedByItem = new Map<string, number>();
  for (const w of wos) {
    if (w.producedQty <= 0) continue;
    producedByItem.set(
      w.productionItemId,
      (producedByItem.get(w.productionItemId) ?? 0) + w.producedQty,
    );
  }
  let unitsOnHand = 0;
  let stockValue = 0;
  for (const i of items) {
    const produced = producedByItem.get(i.id) ?? 0;
    unitsOnHand += produced;
    stockValue += produced * Number(i.valuationRate);
  }

  const inStock = items.filter((i) => (producedByItem.get(i.id) ?? 0) > 0).length;
  const topByStock = items
    .map((i) => ({ name: i.itemName, value: round2(producedByItem.get(i.id) ?? 0) }))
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

  // Units built per department (the team whose production store ran the WO).
  const teamFor = await teamByWarehouse(
    wos.map((w) => w.sourceWarehouseId).filter((x): x is string => !!x),
  );
  const deptAgg = new Map<string, number>();
  for (const w of wos) {
    if (w.producedQty <= 0) continue;
    const team = teamFor(w.sourceWarehouseId);
    deptAgg.set(team, (deptAgg.get(team) ?? 0) + w.producedQty);
  }
  const byDepartment = [...deptAgg.entries()]
    .map(([name, value]) => ({ name, value: round2(value) }))
    .sort((a, b) => b.value - a.value);

  // Build rate over time — each MANUFACTURE entry's finished units, by date.
  const buildEvents: Ev[] = buildEntries.map((e) => ({
    at: e.postingAt,
    v: e.items.reduce((a, i) => a + i.qty, 0),
  }));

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
    buildSeries: overTime(buildEvents, new Date()),
    byDepartment,
  };
}

export type FinishedGoodRow = {
  itemId: string;
  itemCode: string;
  itemName: string;
  variantOf: string | null;
  salesRate: number;
  imageUrl: string | null;
  // On-hand = what was actually built via Work Orders, attributed to the
  // department that built it (its work order's production store). Seeded or
  // transferred-in stock is deliberately NOT counted.
  totalProduced: number;
  // Current stock balance on hand (what's actually available right now — built
  // in, minus units registered as vehicles / issued out).
  onHand: number;
  // Units registered as tracked vehicles (VINs) from this finished good.
  registered: number;
  builtValue: number; // produced × unit cost
  workOrderCount: number;
  rejected: number;
  byDepartment: { name: string; qty: number }[];
};

// Map each production (source) warehouse to the department that owns it — that's
// the team credited with building whatever its work orders produced.
async function teamByWarehouse(
  warehouseIds: string[],
): Promise<(id: string | null) => string> {
  const ids = Array.from(new Set(warehouseIds.filter(Boolean))) as string[];
  const [depts, whs] = await Promise.all([
    ids.length
      ? prisma.department.findMany({
          where: { warehouseId: { in: ids } },
          select: { warehouseId: true, name: true },
        })
      : Promise.resolve([] as { warehouseId: string | null; name: string }[]),
    ids.length
      ? prisma.warehouse.findMany({
          where: { id: { in: ids } },
          select: { id: true, warehouseName: true },
        })
      : Promise.resolve([] as { id: string; warehouseName: string }[]),
  ]);
  const deptByWh = new Map(depts.map((d) => [d.warehouseId!, d.name]));
  const whName = new Map(whs.map((w) => [w.id, w.warehouseName]));
  // Prefer the owning department's name; fall back to the warehouse name, then a
  // readable default (a work order with no production store set).
  return (id) => (id && (deptByWh.get(id) ?? whName.get(id))) || "Main Factory";
}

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

  const [items, wos] = await Promise.all([
    prisma.item.findMany({
      where: { id: { in: fgIds }, disabled: false },
      select: {
        id: true,
        itemCode: true,
        itemName: true,
        salesRate: true,
        dealerPrice: true,
        customerPrice: true,
        valuationRate: true,
        imageUrl: true,
        variantOf: { select: { itemName: true } },
      },
    }),
    prisma.workOrder.findMany({
      where: { productionItemId: { in: fgIds } },
      select: { productionItemId: true, producedQty: true, rejectedQty: true, sourceWarehouseId: true },
    }),
  ]);

  // Current stock on hand + how many units are already registered as vehicles.
  const [bins, vehCounts] = await Promise.all([
    prisma.bin.groupBy({
      by: ["itemId"],
      where: { itemId: { in: fgIds } },
      _sum: { actualQty: true },
    }),
    prisma.vehicle.groupBy({
      by: ["itemId"],
      where: { itemId: { in: fgIds } },
      _count: { _all: true },
    }),
  ]);
  const onHandBy = new Map(bins.map((b) => [b.itemId, Number(b._sum.actualQty ?? 0)]));
  const registeredBy = new Map(
    vehCounts.map((v) => [v.itemId as string, v._count._all]),
  );

  const teamFor = await teamByWarehouse(
    wos.map((w) => w.sourceWarehouseId).filter((x): x is string => !!x),
  );

  // Aggregate production per item, split by the department that built it.
  const perItem = new Map<
    string,
    { total: number; rejected: number; woCount: number; byDept: Map<string, number> }
  >();
  for (const w of wos) {
    const agg =
      perItem.get(w.productionItemId) ??
      { total: 0, rejected: 0, woCount: 0, byDept: new Map() };
    agg.woCount += 1;
    agg.rejected += w.rejectedQty;
    if (w.producedQty > 0) {
      agg.total += w.producedQty;
      const team = teamFor(w.sourceWarehouseId);
      agg.byDept.set(team, (agg.byDept.get(team) ?? 0) + w.producedQty);
    }
    perItem.set(w.productionItemId, agg);
  }

  return items
    .map((i) => {
      const agg = perItem.get(i.id);
      const byDepartment = agg
        ? [...agg.byDept.entries()]
            .map(([name, qty]) => ({ name, qty: round2(qty) }))
            .sort((a, b) => b.qty - a.qty)
        : [];
      const totalProduced = round2(agg?.total ?? 0);
      return {
        itemId: i.id,
        itemCode: i.itemCode,
        itemName: i.itemName,
        variantOf: i.variantOf?.itemName ?? null,
        // "Sells at" = the customer-facing price (falls back to dealer / legacy / cost).
        salesRate: pickItemPrice(
          {
            dealerPrice: Number(i.dealerPrice),
            customerPrice: Number(i.customerPrice),
            salesRate: Number(i.salesRate),
            valuationRate: Number(i.valuationRate),
          },
          "customer",
        ),
        imageUrl: i.imageUrl ?? null,
        totalProduced,
        onHand: round2(onHandBy.get(i.id) ?? 0),
        registered: registeredBy.get(i.id) ?? 0,
        builtValue: round2(totalProduced * Number(i.valuationRate)),
        workOrderCount: agg?.woCount ?? 0,
        rejected: round2(agg?.rejected ?? 0),
        byDepartment,
      };
    })
    .sort(
      (a, b) =>
        b.totalProduced - a.totalProduced || a.itemName.localeCompare(b.itemName),
    );
}

export type FinishedGoodDetail = {
  itemId: string;
  itemCode: string;
  itemName: string;
  imageUrl: string | null;
  uom: string;
  salesRate: number; // derived display price (customer tier)
  baseSalesRate: number; // raw Item.salesRate — what the quick-edit writes to
  modelNo: string | null;
  taxCode: string | null;
  valuationRate: number;
  totalAvailable: number;
  totalOnHand: number;
  stockValue: number;
  warehouses: { warehouseId: string; name: string; onHand: number; available: number }[];
  boms: { id: string; name: string; version: number; status: string; approvalStatus: string; totalCost: number }[];
  workOrders: { id: string; name: string; qty: number; producedQty: number; rejectedQty: number; status: string; createdAt: string }[];
  units: { id: string; vin: string; status: string; dealerName: string | null }[];
  // What was actually built, by the team that built it (via work orders).
  totalBuilt: number;
  byDepartment: { name: string; produced: number; workOrders: number; rejected: number }[];
  buildSeries: OverTime;
  // Production activity log — one row per MANUFACTURE posting.
  activity: {
    id: string;
    when: string;
    qty: number;
    department: string;
    woId: string | null;
    woName: string | null;
    entryNo: string;
  }[];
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
      modelNo: true,
      taxCode: true,
      dealerPrice: true,
      customerPrice: true,
      valuationRate: true,
    },
  });
  if (!item) return null;

  const [boms, bins, workOrders, units, buildEntries] = await Promise.all([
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
      select: { id: true, name: true, qty: true, producedQty: true, rejectedQty: true, status: true, createdAt: true, sourceWarehouseId: true },
    }),
    prisma.vehicle.findMany({
      where: { itemId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, vin: true, status: true, dealer: { select: { name: true } } },
    }),
    // Dated production events — each MANUFACTURE posting of this item.
    prisma.stockEntry.findMany({
      where: { purpose: "MANUFACTURE", workOrder: { productionItemId: itemId } },
      orderBy: { postingAt: "desc" },
      take: 100,
      select: {
        id: true,
        name: true,
        postingAt: true,
        items: { where: { isFinishedItem: true }, select: { qty: true } },
        workOrder: { select: { id: true, name: true, sourceWarehouseId: true } },
      },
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

  // Who built it — produced per department (the team whose store ran the WO).
  const teamFor = await teamByWarehouse([
    ...workOrders.map((w) => w.sourceWarehouseId),
    ...buildEntries.map((e) => e.workOrder?.sourceWarehouseId ?? null),
  ].filter((x): x is string => !!x));

  const deptAgg = new Map<string, { produced: number; workOrders: number; rejected: number }>();
  for (const w of workOrders) {
    const team = teamFor(w.sourceWarehouseId);
    const d = deptAgg.get(team) ?? { produced: 0, workOrders: 0, rejected: 0 };
    d.produced += w.producedQty;
    d.workOrders += 1;
    d.rejected += w.rejectedQty;
    deptAgg.set(team, d);
  }
  const byDepartment = [...deptAgg.entries()]
    .map(([name, v]) => ({ name, produced: round2(v.produced), workOrders: v.workOrders, rejected: round2(v.rejected) }))
    .filter((d) => d.produced > 0 || d.workOrders > 0)
    .sort((a, b) => b.produced - a.produced);

  const totalBuilt = round2(workOrders.reduce((s, w) => s + w.producedQty, 0));

  const activity = buildEntries.map((e) => ({
    id: e.id,
    when: e.postingAt.toISOString(),
    qty: round2(e.items.reduce((a, i) => a + i.qty, 0)),
    department: teamFor(e.workOrder?.sourceWarehouseId ?? null),
    woId: e.workOrder?.id ?? null,
    woName: e.workOrder?.name ?? null,
    entryNo: e.name,
  }));
  const buildSeries = overTime(
    buildEntries.map((e) => ({ at: e.postingAt, v: e.items.reduce((a, i) => a + i.qty, 0) })),
    new Date(),
  );

  return {
    totalBuilt,
    byDepartment,
    buildSeries,
    activity,
    itemId: item.id,
    itemCode: item.itemCode,
    itemName: item.itemName,
    imageUrl: item.imageUrl ?? null,
    uom: item.stockUom,
    salesRate: pickItemPrice(
      {
        dealerPrice: Number(item.dealerPrice),
        customerPrice: Number(item.customerPrice),
        salesRate: Number(item.salesRate),
        valuationRate: Number(item.valuationRate),
      },
      "customer",
    ),
    baseSalesRate: Number(item.salesRate),
    modelNo: item.modelNo ?? null,
    taxCode: item.taxCode ?? null,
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
