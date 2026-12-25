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
      // Only stores a production department actually owns — a WIP warehouse with
      // no department is an orphan and isn't a "team", so it's excluded here.
      .filter((w) => isProductionStore(w.warehouseType) && w.departments.length > 0)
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

// ---------------------------------------------------------------------------
// Analytics for one production store — the manager's cockpit. Real data only:
// output posted as MANUFACTURE entries, materials received as transfers in,
// WO status mix and the on-hand value. Over-time series are pre-bucketed at
// three granularities so the UI can toggle Daily / Weekly / Monthly client-side.
// ---------------------------------------------------------------------------
export type SeriesPoint = { name: string; value: number };
export type Granularity = "daily" | "weekly" | "monthly";
export type OverTime = Record<Granularity, SeriesPoint[]>;

export type ProductionStoreAnalytics = {
  kpis: {
    producedUnits: number;
    rejectRate: number | null; // % of (produced + rejected)
    activeWorkOrders: number;
    completedWorkOrders: number;
    totalWorkOrders: number;
    // Inventory on hand in this store.
    itemsOnHand: number; // distinct SKUs
    unitsOnHand: number; // total units
    wipValue: number; // on-hand value
    receivedValue: number; // value transferred in
  };
  output: OverTime; // finished units produced
  received: OverTime; // value of materials transferred in
  woStatus: SeriesPoint[]; // work-order status mix
  topMaterials: SeriesPoint[]; // on-hand value by item
};

const MONTHS3 = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
// Monday-based week start.
function weekStart(d: Date) {
  const x = dayStart(d);
  const dow = (x.getDay() + 6) % 7; // Mon=0 … Sun=6
  x.setDate(x.getDate() - dow);
  return x;
}

export type Ev = { at: Date; v: number };

// Build the three pre-bucketed series (14 days, 8 weeks, 6 months) from dated
// events, each bucket keyed and summed. Shared with other manufacturing cockpits.
export function overTime(events: Ev[], now: Date): OverTime {
  const bucketize = (
    buckets: { name: string; start: number; end: number }[],
  ): SeriesPoint[] => {
    const vals = buckets.map(() => 0);
    for (const e of events) {
      const t = e.at.getTime();
      for (let i = 0; i < buckets.length; i++) {
        if (t >= buckets[i].start && t < buckets[i].end) {
          vals[i] += e.v;
          break;
        }
      }
    }
    return buckets.map((b, i) => ({ name: b.name, value: Math.round(vals[i] * 100) / 100 }));
  };

  // Daily — last 14 days.
  const daily = [];
  for (let i = 13; i >= 0; i--) {
    const s = dayStart(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i));
    const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1);
    daily.push({ key: `d${i}`, name: `${s.getDate()}/${s.getMonth() + 1}`, start: s.getTime(), end: e.getTime() });
  }
  // Weekly — last 8 weeks (Mon-start).
  const weekly = [];
  const thisWeek = weekStart(now);
  for (let i = 7; i >= 0; i--) {
    const s = new Date(thisWeek.getFullYear(), thisWeek.getMonth(), thisWeek.getDate() - i * 7);
    const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7);
    weekly.push({ key: `w${i}`, name: `${s.getDate()} ${MONTHS3[s.getMonth()]}`, start: s.getTime(), end: e.getTime() });
  }
  // Monthly — last 6 months.
  const monthly = [];
  for (let i = 5; i >= 0; i--) {
    const s = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const e = new Date(s.getFullYear(), s.getMonth() + 1, 1);
    monthly.push({ key: `m${i}`, name: MONTHS3[s.getMonth()], start: s.getTime(), end: e.getTime() });
  }
  return { daily: bucketize(daily), weekly: bucketize(weekly), monthly: bucketize(monthly) };
}

const WO_LABEL: Record<string, string> = {
  NOT_STARTED: "Not started",
  IN_PROCESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export async function productionStoreAnalytics(
  s: SessionUser | null,
  id: string,
): Promise<ProductionStoreAnalytics | null> {
  if (!(await canViewStore(s, id))) return null;

  const [wos, rows] = await Promise.all([
    prisma.workOrder.findMany({
      where: { sourceWarehouseId: id },
      select: { id: true, qty: true, producedQty: true, rejectedQty: true, status: true },
    }),
    warehouseStock(id),
  ]);
  const woIds = wos.map((w) => w.id);

  // Output posted against those work orders (finished-item lines), and material
  // received into this store (transfers in).
  const [prodEntries, inEntries] = await Promise.all([
    woIds.length
      ? prisma.stockEntry.findMany({
          where: { purpose: "MANUFACTURE", workOrderId: { in: woIds } },
          select: { postingAt: true, items: { where: { isFinishedItem: true }, select: { qty: true } } },
        })
      : Promise.resolve([] as { postingAt: Date; items: { qty: number }[] }[]),
    prisma.stockEntry.findMany({
      where: { toWarehouseId: id, purpose: "MATERIAL_TRANSFER" },
      select: { postingAt: true, items: { select: { amount: true } } },
    }),
  ]);

  const now = new Date();
  const outputEvents: Ev[] = prodEntries.map((e) => ({
    at: e.postingAt,
    v: e.items.reduce((a, i) => a + i.qty, 0),
  }));
  const receivedEvents: Ev[] = inEntries.map((e) => ({
    at: e.postingAt,
    v: e.items.reduce((a, i) => a + Number(i.amount), 0),
  }));

  const producedUnits = wos.reduce((a, w) => a + w.producedQty, 0);
  const rejected = wos.reduce((a, w) => a + w.rejectedQty, 0);
  const denom = producedUnits + rejected;
  const activeWorkOrders = wos.filter(
    (w) => w.status === "IN_PROCESS" || w.status === "NOT_STARTED",
  ).length;
  const completedWorkOrders = wos.filter((w) => w.status === "COMPLETED").length;

  const statusAgg = new Map<string, number>();
  for (const w of wos) statusAgg.set(w.status, (statusAgg.get(w.status) ?? 0) + 1);

  return {
    kpis: {
      producedUnits,
      rejectRate: denom > 0 ? Math.round((rejected / denom) * 1000) / 10 : null,
      activeWorkOrders,
      completedWorkOrders,
      totalWorkOrders: wos.length,
      itemsOnHand: rows.length,
      unitsOnHand: rows.reduce((a, r) => a + r.onHand, 0),
      wipValue: rows.reduce((a, r) => a + r.stockValue, 0),
      receivedValue: receivedEvents.reduce((a, e) => a + e.v, 0),
    },
    output: overTime(outputEvents, now),
    received: overTime(receivedEvents, now),
    woStatus: [...statusAgg.entries()].map(([k, v]) => ({ name: WO_LABEL[k] ?? k, value: v })),
    topMaterials: rows
      .slice()
      .sort((a, b) => b.stockValue - a.stockValue)
      .slice(0, 6)
      .map((r) => ({ name: r.itemName || r.itemCode, value: r.stockValue })),
  };
}
