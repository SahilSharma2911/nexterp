import { prisma } from "@/lib/prisma";

// A single warehouse → rack → bin hierarchy for the unified Locations view.
export type LocationBin = {
  id: string;
  code: string;
  name: string | null;
  disabled: boolean;
  itemCount: number;
};
export type LocationRack = {
  id: string;
  code: string;
  name: string | null;
  aisle: string | null;
  disabled: boolean;
  bins: LocationBin[];
};
export type LocationWarehouse = {
  id: string;
  name: string;
  type: string | null;
  kind: string | null;
  disabled: boolean;
  racks: LocationRack[];
  binCount: number;
};

// Racks (with their bins) for a single warehouse — powers the consolidated
// warehouse detail page.
export async function getWarehouseLocations(
  warehouseId: string,
): Promise<LocationRack[]> {
  const racks = await prisma.rack.findMany({
    where: { warehouseId },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      aisle: true,
      disabled: true,
      storageBins: {
        orderBy: { code: "asc" },
        select: {
          id: true,
          code: true,
          name: true,
          disabled: true,
          _count: { select: { items: true } },
        },
      },
    },
  });
  return racks.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    aisle: r.aisle,
    disabled: r.disabled,
    bins: r.storageBins.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      disabled: b.disabled,
      itemCount: b._count.items,
    })),
  }));
}

export async function getLocationTree(): Promise<LocationWarehouse[]> {
  const rows = await prisma.warehouse.findMany({
    // Only independent company warehouses. Dealer stores and department-owned
    // production (WIP) stores are managed from Dealers / Production Stores.
    where: { dealerId: null, departments: { none: {} } },
    orderBy: { warehouseName: "asc" },
    select: {
      id: true,
      warehouseName: true,
      warehouseType: true,
      warehouseKind: true,
      disabled: true,
      racks: {
        orderBy: { code: "asc" },
        select: {
          id: true,
          code: true,
          name: true,
          aisle: true,
          disabled: true,
          storageBins: {
            orderBy: { code: "asc" },
            select: {
              id: true,
              code: true,
              name: true,
              disabled: true,
              _count: { select: { items: true } },
            },
          },
        },
      },
    },
  });

  return rows.map((w) => {
    const racks = w.racks.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      aisle: r.aisle,
      disabled: r.disabled,
      bins: r.storageBins.map((b) => ({
        id: b.id,
        code: b.code,
        name: b.name,
        disabled: b.disabled,
        itemCount: b._count.items,
      })),
    }));
    return {
      id: w.id,
      name: w.warehouseName,
      type: w.warehouseType,
      kind: w.warehouseKind,
      disabled: w.disabled,
      racks,
      binCount: racks.reduce((s, r) => s + r.bins.length, 0),
    };
  });
}

export type WarehouseHold = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  qty: number;
  referenceType: string | null;
  referenceNo: string | null;
  createdAt: string;
};

// Active explicit holds (StockReservation rows) in a warehouse, for the
// warehouse detail. Sales-order auto-holds live on the bin, not here.
export async function getWarehouseReservations(
  warehouseId: string,
): Promise<WarehouseHold[]> {
  const rows = await prisma.stockReservation.findMany({
    where: { warehouseId, status: "ACTIVE" },
    include: { item: { select: { itemCode: true, itemName: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((r) => ({
    id: r.id,
    itemId: r.itemId,
    itemCode: r.item.itemCode,
    itemName: r.item.itemName,
    qty: r.qty,
    referenceType: r.referenceType,
    referenceNo: r.referenceNo,
    createdAt: r.createdAt.toISOString(),
  }));
}
