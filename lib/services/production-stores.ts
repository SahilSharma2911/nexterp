import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";
import { isProductionStore } from "@/features/warehouses/schema";
import { warehouseStock, type WarehouseStockRow } from "@/lib/services/warehouses";

// Production stores are Work-In-Progress warehouses. A PRODUCTION-role user is
// pinned to one store (User.warehouseId) and may only see that store; everyone
// else who can reach Manufacturing (Admin, Director, Store, …) sees them all.
export function isScopedProductionUser(s: SessionUser | null): boolean {
  return !!s && s.role === "PRODUCTION" && !!s.warehouseId;
}

// The store ids this session is allowed to see, or null for "all of them".
export function visibleStoreIds(s: SessionUser | null): string[] | null {
  if (isScopedProductionUser(s)) return [s!.warehouseId!];
  return null;
}

export type ProductionStoreSummary = {
  id: string;
  warehouseName: string;
  itemCount: number;
  totalValue: number;
  rows: WarehouseStockRow[];
};

// All production stores (optionally scoped to the session's own store), each
// with its current stock and a value total — for the Manufacturing overview.
export async function listProductionStores(
  s: SessionUser | null,
): Promise<ProductionStoreSummary[]> {
  const scope = visibleStoreIds(s);
  const stores = await prisma.warehouse.findMany({
    where: {
      disabled: false,
      ...(scope ? { id: { in: scope } } : {}),
    },
    orderBy: { warehouseName: "asc" },
    select: { id: true, warehouseName: true, warehouseType: true },
  });

  const summaries = await Promise.all(
    stores
      .filter((w) => isProductionStore(w.warehouseType))
      .map(async (w) => {
        const rows = await warehouseStock(w.id);
        return {
          id: w.id,
          warehouseName: w.warehouseName,
          itemCount: rows.length,
          totalValue: rows.reduce((sum, r) => sum + r.stockValue, 0),
          rows,
        };
      }),
  );
  return summaries;
}

// Guard for the per-warehouse stock API: a scoped production user may only read
// their own store.
export function canViewStore(s: SessionUser | null, warehouseId: string): boolean {
  if (!s) return false;
  if (isScopedProductionUser(s)) return s.warehouseId === warehouseId;
  return true;
}
