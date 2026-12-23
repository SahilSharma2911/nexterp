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
};

export type ProductionStoreSummary = {
  id: string;
  warehouseName: string;
  departmentId: string | null;
  departmentName: string | null;
  managerName: string | null;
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
          managerId: true,
          manager: { select: { id: true, name: true, email: true, role: true } },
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
        // Manager first, then the rest of the members (manager is also a member).
        const team: TeamMember[] = (dept?.members ?? [])
          .map((m) => ({ ...m, isManager: m.id === dept?.managerId }))
          .sort((a, b) => Number(b.isManager) - Number(a.isManager));
        return {
          id: w.id,
          warehouseName: w.warehouseName,
          departmentId: dept?.id ?? null,
          departmentName: dept?.name ?? null,
          managerName: dept?.manager?.name ?? null,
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
