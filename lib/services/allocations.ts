import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";
import { isProductionStore } from "@/features/warehouses/schema";
import { createStockEntry, submitStockEntry } from "./stock-entry";
import { visibleStoreIds } from "./production-stores";

// A direct allocation is a Super-Admin pushing materials straight into a team's
// production store, bypassing the request/approval flow a team would normally
// use. Under the hood it's a posted Material Transfer (source → team store),
// tagged referenceNo = "ALLOCATION" so it's distinguishable from other transfers.
const ALLOCATION_TAG = "ALLOCATION";

export type AllocationTarget = {
  departmentId: string;
  departmentName: string;
  accessRole: string;
  warehouseId: string;
  warehouseName: string;
};

// The teams you can allocate to: departments that own a production (WIP) store.
export async function allocationTargets(): Promise<AllocationTarget[]> {
  const depts = await prisma.department.findMany({
    where: { disabled: false, warehouseId: { not: null } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      accessRole: true,
      warehouse: {
        select: { id: true, warehouseName: true, warehouseType: true },
      },
    },
  });
  return depts
    .filter((d) => d.warehouse && isProductionStore(d.warehouse.warehouseType))
    .map((d) => ({
      departmentId: d.id,
      departmentName: d.name,
      accessRole: d.accessRole,
      warehouseId: d.warehouse!.id,
      warehouseName: d.warehouse!.warehouseName,
    }));
}

export type AllocationInput = {
  departmentId: string;
  sourceWarehouseId: string;
  remarks?: string | null;
  lines: { itemId: string; qty: number }[];
};

// Post a direct allocation. Validates the team has a store, then creates and
// submits the Material Transfer in one shot — the stock engine enforces source
// availability (throws if short), so no partial moves slip through.
export async function allocateToDepartment(
  input: AllocationInput,
  by?: string | null,
): Promise<{ id: string; name: string }> {
  const dept = await prisma.department.findUnique({
    where: { id: input.departmentId },
    select: {
      name: true,
      warehouseId: true,
      warehouse: { select: { warehouseType: true } },
    },
  });
  if (!dept) throw new Error("Department not found");
  if (!dept.warehouseId || !isProductionStore(dept.warehouse?.warehouseType))
    throw new Error(`"${dept.name}" has no production store to allocate into`);
  if (!input.sourceWarehouseId) throw new Error("Pick a source warehouse");
  if (input.sourceWarehouseId === dept.warehouseId)
    throw new Error("Source and the team's store must differ");

  const lines = input.lines.filter((l) => l.itemId && Number(l.qty) > 0);
  if (lines.length === 0) throw new Error("Add at least one item with a quantity");

  const entry = await createStockEntry(
    {
      purpose: "MATERIAL_TRANSFER",
      fromWarehouseId: input.sourceWarehouseId,
      toWarehouseId: dept.warehouseId,
      remarks: input.remarks?.trim() || `Allocation to ${dept.name}`,
      items: lines.map((l) => ({
        itemId: l.itemId,
        qty: Number(l.qty),
        basicRate: 0,
        isFinishedItem: false,
        note: `Allocation · ${dept.name}`,
        batchNo: "",
        batchExpiry: "",
        serials: "",
      })),
    },
    by,
  );
  // Tag it so the Allocations list can tell direct allocations apart from the
  // request-driven grants (which are also transfers into the store).
  await prisma.stockEntry.update({
    where: { id: entry.id },
    data: { referenceNo: ALLOCATION_TAG },
  });
  await submitStockEntry(entry.id);
  return entry;
}

export type AllocationRow = {
  id: string;
  name: string;
  postingAt: string;
  departmentName: string | null;
  fromWarehouse: string | null;
  toWarehouse: string | null;
  itemCount: number;
  units: number;
  totalValue: number;
  createdBy: string | null;
};

// All direct allocations, newest first. Scoped like the production stores:
// Admin/Director see every allocation; a team user sees only the ones into
// their own store (their history).
export async function listAllocations(
  s: SessionUser | null = null,
): Promise<AllocationRow[]> {
  const scope = await visibleStoreIds(s);
  if (scope !== null && scope.length === 0) return [];
  const rows = await prisma.stockEntry.findMany({
    where: {
      purpose: "MATERIAL_TRANSFER",
      referenceNo: ALLOCATION_TAG,
      ...(scope ? { toWarehouseId: { in: scope } } : {}),
    },
    orderBy: { postingAt: "desc" },
    take: 200,
    select: {
      id: true,
      name: true,
      postingAt: true,
      createdBy: true,
      fromWarehouse: { select: { warehouseName: true } },
      toWarehouse: {
        select: {
          warehouseName: true,
          departments: { select: { name: true }, take: 1 },
        },
      },
      items: { select: { qty: true, amount: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    postingAt: r.postingAt.toISOString(),
    departmentName: r.toWarehouse?.departments[0]?.name ?? null,
    fromWarehouse: r.fromWarehouse?.warehouseName ?? null,
    toWarehouse: r.toWarehouse?.warehouseName ?? null,
    itemCount: r.items.length,
    units: r.items.reduce((sum, i) => sum + i.qty, 0),
    // A transfer books its value on the outgoing leg, so sum the line amounts
    // (what actually moved) rather than totalIncomingValue (0 for transfers).
    totalValue: r.items.reduce((sum, i) => sum + Number(i.amount), 0),
    createdBy: r.createdBy ?? null,
  }));
}

export type AllocationAnalytics = {
  total: number;
  units: number;
  totalValue: number;
  teams: number;
};

// Headline numbers for the Allocations page, scoped to what the session sees.
export async function allocationAnalytics(
  s: SessionUser | null = null,
): Promise<AllocationAnalytics> {
  const rows = await listAllocations(s);
  const teams = new Set(rows.map((r) => r.toWarehouse).filter(Boolean));
  return {
    total: rows.length,
    units: rows.reduce((sum, r) => sum + r.units, 0),
    totalValue: rows.reduce((sum, r) => sum + r.totalValue, 0),
    teams: teams.size,
  };
}

export type AllocationLine = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  qty: number;
  valuationRate: number;
  amount: number;
};

export type AllocationDetail = {
  id: string;
  name: string;
  postingAt: string;
  departmentName: string | null;
  fromWarehouse: string | null;
  toWarehouse: string | null;
  remarks: string | null;
  createdBy: string | null;
  units: number;
  totalValue: number;
  lines: AllocationLine[];
};

// One allocation in full — its line items and values. Null if the id isn't an
// allocation or the session can't see that team's store.
export async function getAllocation(
  s: SessionUser | null,
  id: string,
): Promise<AllocationDetail | null> {
  const e = await prisma.stockEntry.findFirst({
    where: { id, purpose: "MATERIAL_TRANSFER", referenceNo: ALLOCATION_TAG },
    select: {
      id: true,
      name: true,
      postingAt: true,
      remarks: true,
      createdBy: true,
      toWarehouseId: true,
      fromWarehouse: { select: { warehouseName: true } },
      toWarehouse: {
        select: {
          warehouseName: true,
          departments: { select: { name: true }, take: 1 },
        },
      },
      items: {
        select: {
          qty: true,
          valuationRate: true,
          amount: true,
          item: { select: { id: true, itemCode: true, itemName: true, stockUom: true } },
        },
      },
    },
  });
  if (!e) return null;
  const scope = await visibleStoreIds(s);
  if (scope !== null && (!e.toWarehouseId || !scope.includes(e.toWarehouseId)))
    return null;

  return {
    id: e.id,
    name: e.name,
    postingAt: e.postingAt.toISOString(),
    departmentName: e.toWarehouse?.departments[0]?.name ?? null,
    fromWarehouse: e.fromWarehouse?.warehouseName ?? null,
    toWarehouse: e.toWarehouse?.warehouseName ?? null,
    remarks: e.remarks ?? null,
    createdBy: e.createdBy ?? null,
    units: e.items.reduce((sum, i) => sum + i.qty, 0),
    totalValue: e.items.reduce((sum, i) => sum + Number(i.amount), 0),
    lines: e.items.map((i) => ({
      itemId: i.item.id,
      itemCode: i.item.itemCode,
      itemName: i.item.itemName,
      uom: i.item.stockUom,
      qty: i.qty,
      valuationRate: Number(i.valuationRate),
      amount: Number(i.amount),
    })),
  };
}
