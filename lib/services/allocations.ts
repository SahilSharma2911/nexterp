import { prisma } from "@/lib/prisma";
import { isProductionStore } from "@/features/warehouses/schema";
import { createStockEntry, submitStockEntry } from "./stock-entry";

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
  totalValue: number;
  createdBy: string | null;
};

// All direct allocations, newest first.
export async function listAllocations(): Promise<AllocationRow[]> {
  const rows = await prisma.stockEntry.findMany({
    where: { purpose: "MATERIAL_TRANSFER", referenceNo: ALLOCATION_TAG },
    orderBy: { postingAt: "desc" },
    take: 200,
    select: {
      id: true,
      name: true,
      postingAt: true,
      createdBy: true,
      totalIncomingValue: true,
      fromWarehouse: { select: { warehouseName: true } },
      toWarehouse: {
        select: {
          warehouseName: true,
          departments: { select: { name: true }, take: 1 },
        },
      },
      _count: { select: { items: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    postingAt: r.postingAt.toISOString(),
    departmentName: r.toWarehouse?.departments[0]?.name ?? null,
    fromWarehouse: r.fromWarehouse?.warehouseName ?? null,
    toWarehouse: r.toWarehouse?.warehouseName ?? null,
    itemCount: r._count.items,
    totalValue: Number(r.totalIncomingValue),
    createdBy: r.createdBy ?? null,
  }));
}
