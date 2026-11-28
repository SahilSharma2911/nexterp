import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type { Rack, RackFormValues } from "@/features/racks/schema";

// Business logic for the Rack master (a shelving unit within a warehouse).
// Location master data only — it carries no stock quantity.

const SORTABLE = ["code", "name", "aisle", "createdAt"] as const;

const rackInclude = {
  warehouse: { select: { warehouseName: true } },
  _count: { select: { storageBins: true } },
} satisfies Prisma.RackInclude;

type Row = Prisma.RackGetPayload<{ include: typeof rackInclude }>;

function toItem(r: Row): Rack {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    aisle: r.aisle,
    warehouseId: r.warehouseId,
    warehouseName: r.warehouse.warehouseName,
    binCount: r._count.storageBins,
    disabled: r.disabled,
  };
}

function toData(v: RackFormValues) {
  return {
    code: v.code.trim(),
    name: v.name?.trim() || null,
    aisle: v.aisle?.trim() || null,
    warehouseId: v.warehouseId,
    disabled: v.disabled,
  };
}

export async function listRacks(
  p: ListParams,
  filters: { warehouseId?: string } = {},
): Promise<ListResponse<Rack>> {
  const and: Prisma.RackWhereInput[] = [];
  if (p.search)
    and.push({
      OR: [
        { code: { contains: p.search, mode: "insensitive" } },
        { name: { contains: p.search, mode: "insensitive" } },
        { aisle: { contains: p.search, mode: "insensitive" } },
        {
          warehouse: {
            warehouseName: { contains: p.search, mode: "insensitive" },
          },
        },
      ],
    });
  if (filters.warehouseId) and.push({ warehouseId: filters.warehouseId });
  const where: Prisma.RackWhereInput = and.length ? { AND: and } : {};
  const orderBy = parseSort(p.sort, SORTABLE, { code: "asc" });

  const [rows, total] = await Promise.all([
    prisma.rack.findMany({
      where,
      include: rackInclude,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
    }),
    prisma.rack.count({ where }),
  ]);

  return { rows: rows.map(toItem), total, page: p.page, limit: p.limit };
}

export async function rackOptions(warehouseId?: string) {
  const rows = await prisma.rack.findMany({
    where: { disabled: false, ...(warehouseId ? { warehouseId } : {}) },
    orderBy: [{ warehouse: { warehouseName: "asc" } }, { code: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      warehouseId: true,
      warehouse: { select: { warehouseName: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    warehouseId: r.warehouseId,
    warehouseName: r.warehouse.warehouseName,
    label: `${r.warehouse.warehouseName} · ${r.code}`,
  }));
}

export async function getRackById(id: string): Promise<Rack | null> {
  const r = await prisma.rack.findUnique({ where: { id }, include: rackInclude });
  return r ? toItem(r) : null;
}

async function assertUniqueCode(
  warehouseId: string,
  code: string,
  exceptId?: string,
) {
  const dupe = await prisma.rack.findFirst({
    where: {
      warehouseId,
      code: { equals: code, mode: "insensitive" },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (dupe) throw new Error(`Rack "${code}" already exists in this warehouse`);
}

export async function createRack(values: RackFormValues): Promise<Rack> {
  const data = toData(values);
  const wh = await prisma.warehouse.findUnique({
    where: { id: data.warehouseId },
    select: { id: true },
  });
  if (!wh) throw new Error("Select a valid warehouse");
  await assertUniqueCode(data.warehouseId, data.code);
  const r = await prisma.rack.create({ data, include: rackInclude });
  return toItem(r);
}

export async function updateRack(
  id: string,
  values: RackFormValues,
): Promise<Rack> {
  const existing = await prisma.rack.findUnique({ where: { id } });
  if (!existing) throw new Error("Rack not found");
  const data = toData(values);
  const codeChanged = data.code.toLowerCase() !== existing.code.toLowerCase();
  const whChanged = data.warehouseId !== existing.warehouseId;
  if (codeChanged || whChanged)
    await assertUniqueCode(data.warehouseId, data.code, id);

  const r = await prisma.$transaction(async (tx) => {
    const row = await tx.rack.update({ where: { id }, data, include: rackInclude });
    // Keep bins' denormalised warehouseId in sync when a rack moves warehouse.
    if (whChanged) {
      await tx.storageBin.updateMany({
        where: { rackId: id },
        data: { warehouseId: data.warehouseId },
      });
    }
    return row;
  });
  return toItem(r);
}

export async function deleteRack(id: string): Promise<void> {
  const bins = await prisma.storageBin.count({ where: { rackId: id } });
  if (bins > 0)
    throw new Error(
      "Can't delete — this rack still has bins. Remove the bins first, or disable it instead.",
    );
  try {
    await prisma.rack.delete({ where: { id } });
  } catch {
    throw new Error("Can't delete this rack. Disable it instead.");
  }
}
