import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  Warehouse,
  WarehouseAnalytics,
  WarehouseFormValues,
} from "@/features/warehouses/schema";

const SORTABLE = ["warehouseName", "warehouseType", "createdAt"] as const;

// Management insights for the Warehouses list header.
export async function warehouseAnalytics(): Promise<WarehouseAnalytics> {
  // Scope to independent company warehouses — the same set the master list
  // shows (excludes dealer stores and department-owned production stores).
  const whRows = await prisma.warehouse.findMany({
    where: { dealerId: null, departments: { none: {} } },
    select: { id: true, warehouseName: true },
  });
  const ids = whRows.map((w) => w.id);
  const binWhere = { warehouseId: { in: ids } };

  const [stockVal, byWh, stockedItems] = await Promise.all([
    prisma.bin.aggregate({ where: binWhere, _sum: { stockValue: true } }),
    prisma.bin.groupBy({ by: ["warehouseId"], where: binWhere, _sum: { stockValue: true } }),
    prisma.bin.groupBy({ by: ["itemId"], where: { ...binWhere, actualQty: { gt: 0 } } }),
  ]);
  const nameOf = new Map(whRows.map((w) => [w.id, w.warehouseName]));
  const byWarehouse = byWh
    .map((b) => ({
      name: nameOf.get(b.warehouseId) ?? "—",
      value: Number(b._sum.stockValue ?? 0),
    }))
    .filter((w) => w.value !== 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  return {
    total: ids.length,
    itemsStocked: stockedItems.length,
    stockValue: Number(stockVal._sum.stockValue ?? 0),
    byWarehouse,
  };
}

const warehouseInclude = {
  dealer: { select: { name: true } },
  departments: { select: { name: true }, take: 1 },
} satisfies Prisma.WarehouseInclude;

type Row = Prisma.WarehouseGetPayload<{ include: typeof warehouseInclude }>;

function toItem(r: Row): Warehouse {
  return {
    id: r.id,
    warehouseName: r.warehouseName,
    warehouseType: r.warehouseType,
    warehouseKind: r.warehouseKind,
    dealerId: r.dealerId,
    dealerName: r.dealer?.name ?? null,
    addressLine1: r.addressLine1,
    addressLine2: r.addressLine2,
    city: r.city,
    state: r.state,
    country: r.country,
    postalCode: r.postalCode,
    phone: r.phone,
    email: r.email,
    contactPerson: r.contactPerson,
    disabled: r.disabled,
    departmentName: r.departments[0]?.name ?? null,
  };
}

function toData(v: WarehouseFormValues) {
  const kind = v.warehouseKind?.trim() || null;
  return {
    warehouseName: v.warehouseName.trim(),
    warehouseType: v.warehouseType?.trim() || null,
    warehouseKind: kind,
    // Only a Dealer-kind warehouse keeps a dealer link.
    dealerId: kind === "Dealer" ? v.dealerId?.trim() || null : null,
    addressLine1: v.addressLine1?.trim() || null,
    addressLine2: v.addressLine2?.trim() || null,
    city: v.city?.trim() || null,
    state: v.state?.trim() || null,
    country: v.country?.trim() || null,
    postalCode: v.postalCode?.trim() || null,
    phone: v.phone?.trim() || null,
    email: v.email?.trim() || null,
    contactPerson: v.contactPerson?.trim() || null,
    disabled: v.disabled,
  };
}

export async function listWarehouses(
  p: ListParams,
): Promise<ListResponse<Warehouse>> {
  // The master list shows only independent company warehouses. The sub-stores
  // that belong to a dealer (its dealer store) or a production department (its
  // WIP store) are managed from Dealers / Production Stores, not here.
  const where: Prisma.WarehouseWhereInput = {
    dealerId: null,
    departments: { none: {} },
    ...(p.search
      ? {
          OR: [
            { warehouseName: { contains: p.search, mode: "insensitive" } },
            { warehouseType: { contains: p.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const orderBy = parseSort(p.sort, SORTABLE, { warehouseName: "asc" });

  const [rows, total] = await Promise.all([
    prisma.warehouse.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: warehouseInclude,
    }),
    prisma.warehouse.count({ where }),
  ]);

  return { rows: rows.map(toItem), total, page: p.page, limit: p.limit };
}

export async function warehouseOptions() {
  const rows = await prisma.warehouse.findMany({
    where: { disabled: false },
    orderBy: { warehouseName: "asc" },
    // kind/type/dealerId let pickers separate company stock, production (WIP)
    // stores, and dealer warehouses.
    select: {
      id: true,
      warehouseName: true,
      warehouseKind: true,
      warehouseType: true,
      dealerId: true,
    },
  });
  return rows;
}

export type WarehouseStockRow = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  onHand: number;
  reserved: number;
  held: number;
  available: number;
  valuationRate: number;
  stockValue: number;
};

// Everything a single warehouse is currently holding — used to answer "what
// stock does this (production / any) store have?" on the warehouse detail.
export async function warehouseStock(
  warehouseId: string,
): Promise<WarehouseStockRow[]> {
  const bins = await prisma.bin.findMany({
    where: { warehouseId },
    include: {
      item: { select: { itemCode: true, itemName: true, stockUom: true } },
    },
    orderBy: { item: { itemName: "asc" } },
  });
  return bins
    .filter(
      (b) => b.actualQty !== 0 || b.reservedQty !== 0 || b.heldQty !== 0,
    )
    .map((b) => ({
      itemId: b.itemId,
      itemCode: b.item.itemCode,
      itemName: b.item.itemName,
      uom: b.item.stockUom ?? "",
      onHand: b.actualQty,
      reserved: b.reservedQty,
      held: b.heldQty,
      available: b.actualQty - b.reservedQty - b.heldQty,
      valuationRate: Number(b.valuationRate),
      stockValue: Number(b.stockValue),
    }));
}

export async function getWarehouseById(id: string): Promise<Warehouse | null> {
  const r = await prisma.warehouse.findUnique({
    where: { id },
    include: warehouseInclude,
  });
  return r ? toItem(r) : null;
}

export async function createWarehouse(
  values: WarehouseFormValues,
): Promise<Warehouse> {
  const name = values.warehouseName.trim();
  const dupe = await prisma.warehouse.findUnique({
    where: { warehouseName: name },
  });
  if (dupe) throw new Error(`Warehouse "${name}" already exists`);
  const r = await prisma.warehouse.create({
    data: toData(values),
    include: warehouseInclude,
  });
  return toItem(r);
}

export async function updateWarehouse(
  id: string,
  values: WarehouseFormValues,
): Promise<Warehouse> {
  const existing = await prisma.warehouse.findUnique({ where: { id } });
  if (!existing) throw new Error("Warehouse not found");
  const name = values.warehouseName.trim();
  if (name !== existing.warehouseName) {
    const dupe = await prisma.warehouse.findUnique({
      where: { warehouseName: name },
    });
    if (dupe) throw new Error(`Warehouse "${name}" already exists`);
  }
  const r = await prisma.warehouse.update({
    where: { id },
    data: toData(values),
    include: warehouseInclude,
  });
  return toItem(r);
}

export async function deleteWarehouse(id: string): Promise<void> {
  try {
    await prisma.warehouse.delete({ where: { id } });
  } catch {
    throw new Error(
      "Can't delete — this warehouse has stock or transactions. Disable it instead.",
    );
  }
}
