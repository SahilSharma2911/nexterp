import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";
import { isProductionStore } from "@/features/warehouses/schema";
import { warehouseStock, type WarehouseStockRow } from "@/lib/services/warehouses";

// Production stores are Work-In-Progress warehouses owned by a production
// department. Visibility follows the org chart: Admin/Director see every store;
// a department manager or member sees only their own department's store(s).
const UNSCOPED_ROLES = new Set(["ADMIN", "DIRECTOR"]);

// The store ids this session may see, or null for "all of them". A user who
// belongs to / manages departments is scoped to those departments' stores; an
// unpinned internal user (no department) falls through to all.
export async function visibleStoreIds(
  s: SessionUser | null,
): Promise<string[] | null> {
  if (!s) return [];
  if (UNSCOPED_ROLES.has(s.role)) return null;
  const depts = await prisma.department.findMany({
    where: {
      warehouseId: { not: null },
      OR: [{ managerId: s.id }, { members: { some: { id: s.id } } }],
    },
    select: { warehouseId: true },
  });
  const ids = depts.map((d) => d.warehouseId!).filter(Boolean);
  return ids.length ? [...new Set(ids)] : null;
}

// True when this session is limited to its own department's store(s).
export async function isScopedProductionUser(
  s: SessionUser | null,
): Promise<boolean> {
  const ids = await visibleStoreIds(s);
  return ids !== null;
}

export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: string;
  isManager: boolean;
  isCoordinator: boolean;
};

// Lightweight scoped picker options: the production stores this session may
// request for — a scoped production user gets only their own, Admin/Director get
// all. Used by the /approvals "Request production materials" store picker.
export async function productionStoreOptions(
  s: SessionUser | null,
): Promise<{ id: string; name: string }[]> {
  const scope = await visibleStoreIds(s);
  const stores = await prisma.warehouse.findMany({
    where: { disabled: false, ...(scope ? { id: { in: scope } } : {}) },
    orderBy: { warehouseName: "asc" },
    select: {
      id: true,
      warehouseName: true,
      warehouseType: true,
      departments: { select: { name: true }, take: 1 },
    },
  });
  return stores
    .filter((w) => isProductionStore(w.warehouseType))
    .map((w) => ({ id: w.id, name: w.departments[0]?.name ?? w.warehouseName }));
}

export type ProductionStoreSummary = {
  id: string;
  warehouseName: string;
  departmentId: string | null;
  departmentName: string | null;
  imageUrl: string | null;
  accessRole: string | null;
  managerName: string | null;
  coordinatorName: string | null;
  team: TeamMember[];
  itemCount: number;
  totalValue: number;
  rows: WarehouseStockRow[];
};

// All production stores (optionally scoped to the session's departments), each
// with its current stock and a value total — for the Manufacturing overview.
export async function listProductionStores(
  s: SessionUser | null,
): Promise<ProductionStoreSummary[]> {
  const scope = await visibleStoreIds(s);
  const stores = await prisma.warehouse.findMany({
    where: {
      disabled: false,
      ...(scope ? { id: { in: scope } } : {}),
    },
    orderBy: { warehouseName: "asc" },
    select: {
      id: true,
      warehouseName: true,
      warehouseType: true,
      departments: {
        take: 1,
        select: {
          id: true,
          name: true,
          imageUrl: true,
          accessRole: true,
          managerId: true,
          manager: { select: { id: true, name: true, email: true, role: true } },
          coordinatorId: true,
          coordinator: { select: { name: true } },
          members: {
            orderBy: { name: "asc" },
            select: { id: true, name: true, email: true, role: true },
          },
        },
      },
    },
  });

  const summaries = await Promise.all(
    stores
      .filter((w) => isProductionStore(w.warehouseType))
      .map(async (w) => {
        const rows = await warehouseStock(w.id);
        const dept = w.departments[0] ?? null;
        // Manager first, then coordinator, then the rest (both are members too).
        const team: TeamMember[] = (dept?.members ?? [])
          .map((m) => ({
            ...m,
            isManager: m.id === dept?.managerId,
            isCoordinator: m.id === dept?.coordinatorId,
          }))
          .sort(
            (a, b) =>
              Number(b.isManager) - Number(a.isManager) ||
              Number(b.isCoordinator) - Number(a.isCoordinator),
          );
        return {
          id: w.id,
          warehouseName: w.warehouseName,
          departmentId: dept?.id ?? null,
          departmentName: dept?.name ?? null,
          imageUrl: dept?.imageUrl ?? null,
          accessRole: dept?.accessRole ?? null,
          managerName: dept?.manager?.name ?? null,
          coordinatorName: dept?.coordinator?.name ?? null,
          team,
          itemCount: rows.length,
          totalValue: rows.reduce((sum, r) => sum + r.stockValue, 0),
          rows,
        };
      }),
  );
  return summaries;
}

// Guard for the per-warehouse stock API: a scoped user may only read a store
// their department owns.
export async function canViewStore(
  s: SessionUser | null,
  warehouseId: string,
): Promise<boolean> {
  if (!s) return false;
  const scope = await visibleStoreIds(s);
  if (scope === null) return true;
  return scope.includes(warehouseId);
}

export type StoreGrant = {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  fromWarehouse: string | null;
  lines: { itemCode: string; itemName: string; qty: number }[];
};

export type StoreWorkOrder = {
  id: string;
  name: string;
  product: string;
  bomName: string;
  qty: number;
  producedQty: number;
  rejectedQty: number;
  status: string;
  createdAt: string;
};

export type ProductionStoreDetail = ProductionStoreSummary & {
  grants: StoreGrant[];
  workOrders: StoreWorkOrder[];
};

// Full detail for one production store: current inventory + team, the grants
// (approved "For production" requests transferred in) and the work orders built
// from it. Returns null if the store isn't a production store or the session
// can't see it.
export async function productionStoreDetail(
  s: SessionUser | null,
  id: string,
): Promise<ProductionStoreDetail | null> {
  if (!(await canViewStore(s, id))) return null;
  const list = await listProductionStores(s);
  const summary = list.find((x) => x.id === id);
  if (!summary) return null;

  const [grantRows, woRows] = await Promise.all([
    // Materials granted into this store — the "For production" requests whose
    // target is this store, newest first.
    prisma.itemRequest.findMany({
      where: { targetWarehouseId: id, channel: "MANUFACTURING" },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        sourceWarehouse: { select: { warehouseName: true } },
        lines: { include: { item: { select: { itemCode: true, itemName: true } } } },
      },
    }),
    // Work orders built from this store.
    prisma.workOrder.findMany({
      where: { sourceWarehouseId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        productionItem: { select: { itemName: true } },
        bom: { select: { name: true } },
      },
    }),
  ]);

  const grants: StoreGrant[] = grantRows.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    fromWarehouse: r.sourceWarehouse?.warehouseName ?? null,
    lines: r.lines.map((l) => ({
      itemCode: l.item.itemCode,
      itemName: l.item.itemName,
      qty: l.approvedQty > 0 ? l.approvedQty : l.requestedQty,
    })),
  }));

  const workOrders: StoreWorkOrder[] = woRows.map((w) => ({
    id: w.id,
    name: w.name,
    product: w.productionItem.itemName,
    bomName: w.bom.name,
    qty: w.qty,
    producedQty: w.producedQty,
    rejectedQty: w.rejectedQty,
    status: w.status,
    createdAt: w.createdAt.toISOString(),
  }));

  return { ...summary, grants, workOrders };
}
