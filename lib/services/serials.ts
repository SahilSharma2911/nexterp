import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { entityBarcode } from "@/lib/entity-barcode";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  Serial,
  SerialAnalytics,
  SerialFormValues,
  SerialListItem,
} from "@/features/serials/schema";

const SORTABLE = ["serialNo", "status", "createdAt"] as const;

type Row = Prisma.SerialNoGetPayload<{
  include: {
    item: { select: { itemCode: true; itemName: true } };
    warehouse: { select: { warehouseName: true } };
    supplier: { select: { supplierName: true } };
    storageBin: { select: { code: true } };
  };
}>;

const INCLUDE = {
  item: { select: { itemCode: true, itemName: true } },
  warehouse: { select: { warehouseName: true } },
  supplier: { select: { supplierName: true } },
  storageBin: { select: { code: true } },
} as const;

function toListItem(r: Row): SerialListItem {
  return {
    id: r.id,
    serialNo: r.serialNo,
    barcode: r.barcode,
    itemId: r.itemId,
    itemCode: r.item.itemCode,
    itemName: r.item.itemName,
    warehouseId: r.warehouseId,
    warehouseName: r.warehouse?.warehouseName ?? null,
    status: r.status,
  };
}

function toDetail(r: Row): Serial {
  return {
    ...toListItem(r),
    notes: r.notes,
    supplierName: r.supplier?.supplierName ?? null,
    inVoucherType: r.inVoucherType,
    inVoucherNo: r.inVoucherNo,
    unitCost: r.unitCost,
    storageBin: r.storageBin?.code ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

function toData(v: SerialFormValues) {
  return {
    itemId: v.itemId,
    serialNo: v.serialNo.trim(),
    warehouseId: v.warehouseId?.trim() || null,
    barcode: v.barcode?.trim() || null,
    status: v.status,
    notes: v.notes?.trim() || null,
  };
}

export async function listSerials(
  p: ListParams,
  filters: { itemId?: string; status?: string },
): Promise<ListResponse<SerialListItem>> {
  const where: Prisma.SerialNoWhereInput = {};
  if (filters.itemId) where.itemId = filters.itemId;
  if (filters.status && filters.status !== "all")
    where.status = filters.status as SerialListItem["status"];
  if (p.search)
    where.OR = [
      { serialNo: { contains: p.search, mode: "insensitive" } },
      { barcode: { contains: p.search, mode: "insensitive" } },
      { item: { itemCode: { contains: p.search, mode: "insensitive" } } },
      { item: { itemName: { contains: p.search, mode: "insensitive" } } },
    ];
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });

  const [rows, total] = await Promise.all([
    prisma.serialNo.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: INCLUDE,
    }),
    prisma.serialNo.count({ where }),
  ]);
  return { rows: rows.map(toListItem), total, page: p.page, limit: p.limit };
}

export async function serialAnalytics(): Promise<SerialAnalytics> {
  const grouped = await prisma.serialNo.groupBy({
    by: ["status"],
    _count: true,
  });
  const countFor = (s: string) =>
    grouped.find((g) => g.status === s)?._count ?? 0;
  return {
    total: grouped.reduce((n, g) => n + g._count, 0),
    inStock: countFor("IN_STOCK"),
    delivered: countFor("DELIVERED"),
    scrapped: countFor("SCRAPPED"),
  };
}

export async function getSerialById(id: string): Promise<Serial | null> {
  const r = await prisma.serialNo.findUnique({ where: { id }, include: INCLUDE });
  return r ? toDetail(r) : null;
}

export async function serialByBarcode(code: string): Promise<Serial | null> {
  const c = code.trim();
  if (!c) return null;
  const r = await prisma.serialNo.findFirst({
    where: {
      OR: [
        { barcode: { equals: c, mode: "insensitive" } },
        { serialNo: { equals: c, mode: "insensitive" } },
      ],
    },
    include: INCLUDE,
  });
  return r ? toDetail(r) : null;
}

export async function serialsForItem(itemId: string): Promise<SerialListItem[]> {
  const rows = await prisma.serialNo.findMany({
    where: { itemId },
    orderBy: { createdAt: "desc" },
    include: INCLUDE,
  });
  return rows.map(toListItem);
}

export async function createSerial(values: SerialFormValues): Promise<Serial> {
  const dupe = await prisma.serialNo.findFirst({
    where: { itemId: values.itemId, serialNo: values.serialNo.trim() },
  });
  if (dupe)
    throw new Error(
      `Serial "${values.serialNo.trim()}" already exists for this item`,
    );
  const item = await prisma.item.findUnique({
    where: { id: values.itemId },
    select: { itemCode: true },
  });
  const data = toData(values);
  if (!data.barcode && item)
    data.barcode = entityBarcode(item.itemCode, data.serialNo);
  const r = await prisma.serialNo.create({ data, include: INCLUDE });
  return toDetail(r);
}

export async function updateSerial(
  id: string,
  values: SerialFormValues,
): Promise<Serial> {
  const existing = await prisma.serialNo.findUnique({ where: { id } });
  if (!existing) throw new Error("Serial not found");
  const r = await prisma.serialNo.update({
    where: { id },
    data: toData(values),
    include: INCLUDE,
  });
  return toDetail(r);
}

export async function deleteSerial(id: string): Promise<void> {
  await prisma.serialNo.delete({ where: { id } });
}

// Auto-generate internal Unit IDs for an item when the supplier provides no
// serials — sequential, prefixed by the item code (e.g. MOTOR-X-000001), and
// guaranteed not to collide with serials already registered for the item.
export async function nextSerialNos(
  itemId: string,
  count: number,
): Promise<string[]> {
  const n = Math.max(0, Math.min(Math.round(count), 1000));
  if (n === 0) return [];
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: { itemCode: true, serialPrefix: true },
  });
  // Use the item's configured serial prefix, else a plain "U" unit marker — the
  // barcode already prepends the item code, so don't repeat it here.
  const prefix = item?.serialPrefix?.trim() || "U";
  const taken = new Set(
    (
      await prisma.serialNo.findMany({
        where: { itemId },
        select: { serialNo: true },
      })
    ).map((s) => s.serialNo),
  );
  const out: string[] = [];
  let seq = taken.size;
  while (out.length < n) {
    seq += 1;
    const id = `${prefix}-${String(seq).padStart(6, "0")}`;
    if (!taken.has(id)) {
      taken.add(id);
      out.push(id);
    }
  }
  return out;
}
