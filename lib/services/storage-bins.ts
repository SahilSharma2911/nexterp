import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  StorageBin,
  StorageBinFormValues,
} from "@/features/storage-bins/schema";

// Business logic for the Storage Bin master (a slot on a rack). The warehouse is
// always derived from the bin's rack, so callers only choose a rack.

const SORTABLE = ["code", "name", "createdAt"] as const;

const binInclude = {
  rack: { select: { code: true } },
  warehouse: { select: { warehouseName: true } },
  _count: { select: { items: true } },
} satisfies Prisma.StorageBinInclude;

type Row = Prisma.StorageBinGetPayload<{ include: typeof binInclude }>;

function toItem(r: Row): StorageBin {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    rackId: r.rackId,
    rackCode: r.rack.code,
    warehouseId: r.warehouseId,
    warehouseName: r.warehouse.warehouseName,
    itemCount: r._count.items,
    disabled: r.disabled,
  };
}

export async function listStorageBins(
  p: ListParams,
  filters: { rackId?: string; warehouseId?: string } = {},
): Promise<ListResponse<StorageBin>> {
  const and: Prisma.StorageBinWhereInput[] = [];
  if (p.search)
    and.push({
      OR: [
        { code: { contains: p.search, mode: "insensitive" } },
        { name: { contains: p.search, mode: "insensitive" } },
        { rack: { code: { contains: p.search, mode: "insensitive" } } },
        {
          warehouse: {
            warehouseName: { contains: p.search, mode: "insensitive" },
          },
        },
      ],
    });
  if (filters.rackId) and.push({ rackId: filters.rackId });
  if (filters.warehouseId) and.push({ warehouseId: filters.warehouseId });
  const where: Prisma.StorageBinWhereInput = and.length ? { AND: and } : {};
  const orderBy = parseSort(p.sort, SORTABLE, { code: "asc" });

  const [rows, total] = await Promise.all([
    prisma.storageBin.findMany({
      where,
      include: binInclude,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
    }),
    prisma.storageBin.count({ where }),
  ]);

  return { rows: rows.map(toItem), total, page: p.page, limit: p.limit };
}

export async function storageBinOptions(
  filters: { rackId?: string; warehouseId?: string } = {},
) {
  const rows = await prisma.storageBin.findMany({
    where: {
      disabled: false,
      ...(filters.rackId ? { rackId: filters.rackId } : {}),
      ...(filters.warehouseId ? { warehouseId: filters.warehouseId } : {}),
    },
    orderBy: [
      { warehouse: { warehouseName: "asc" } },
      { rack: { code: "asc" } },
      { code: "asc" },
    ],
    select: {
      id: true,
      code: true,
      name: true,
      rackId: true,
      rack: { select: { code: true } },
      warehouseId: true,
      warehouse: { select: { warehouseName: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    rackId: r.rackId,
    rackCode: r.rack.code,
    warehouseId: r.warehouseId,
    warehouseName: r.warehouse.warehouseName,
    label: `${r.warehouse.warehouseName} · ${r.rack.code} · ${r.code}`,
  }));
}

export async function getStorageBinById(
  id: string,
): Promise<StorageBin | null> {
  const r = await prisma.storageBin.findUnique({
    where: { id },
    include: binInclude,
  });
  return r ? toItem(r) : null;
}

async function assertUniqueCode(
  rackId: string,
  code: string,
  exceptId?: string,
) {
  const dupe = await prisma.storageBin.findFirst({
    where: {
      rackId,
      code: { equals: code, mode: "insensitive" },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (dupe) throw new Error(`Bin "${code}" already exists on this rack`);
}

async function warehouseOfRack(rackId: string): Promise<string> {
  const rack = await prisma.rack.findUnique({
    where: { id: rackId },
    select: { warehouseId: true },
  });
  if (!rack) throw new Error("Select a valid rack");
  return rack.warehouseId;
}

export async function createStorageBin(
  values: StorageBinFormValues,
): Promise<StorageBin> {
  const code = values.code.trim();
  const warehouseId = await warehouseOfRack(values.rackId);
  await assertUniqueCode(values.rackId, code);
  const r = await prisma.storageBin.create({
    data: {
      code,
      name: values.name?.trim() || null,
      rackId: values.rackId,
      warehouseId,
      disabled: values.disabled,
    },
    include: binInclude,
  });
  return toItem(r);
}

export async function updateStorageBin(
  id: string,
  values: StorageBinFormValues,
): Promise<StorageBin> {
  const existing = await prisma.storageBin.findUnique({ where: { id } });
  if (!existing) throw new Error("Bin not found");
  const code = values.code.trim();
  const warehouseId = await warehouseOfRack(values.rackId);
  const codeChanged = code.toLowerCase() !== existing.code.toLowerCase();
  const rackChanged = values.rackId !== existing.rackId;
  if (codeChanged || rackChanged)
    await assertUniqueCode(values.rackId, code, id);
  const r = await prisma.storageBin.update({
    where: { id },
    data: {
      code,
      name: values.name?.trim() || null,
      rackId: values.rackId,
      warehouseId,
      disabled: values.disabled,
    },
    include: binInclude,
  });
  return toItem(r);
}

export async function deleteStorageBin(id: string): Promise<void> {
  const items = await prisma.item.count({ where: { storageBinId: id } });
  if (items > 0)
    throw new Error(
      "Can't delete — items are stored in this bin. Move them first, or disable it instead.",
    );
  try {
    await prisma.storageBin.delete({ where: { id } });
  } catch {
    throw new Error("Can't delete this bin. Disable it instead.");
  }
}
