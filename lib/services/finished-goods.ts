import { prisma } from "@/lib/prisma";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type FinishedGoodRow = {
  itemId: string;
  itemCode: string;
  itemName: string;
  variantOf: string | null;
  salesRate: number;
  totalAvailable: number;
  warehouses: { warehouseId: string; name: string; available: number }[];
};

// Finished Goods catalog ("finished product navigation"): every manufactured
// product — items flagged FINISHED_GOOD or produced by a BOM — with its selling
// price and where it is available (per-warehouse free stock = on-hand − reserved).
export async function getFinishedGoods(): Promise<FinishedGoodRow[]> {
  const [bomFg, typedFg] = await Promise.all([
    prisma.bom.findMany({
      where: { status: { not: "CANCELLED" } },
      select: { itemId: true },
      distinct: ["itemId"],
    }),
    prisma.item.findMany({
      where: { operationalType: "FINISHED_GOOD", disabled: false },
      select: { id: true },
    }),
  ]);
  const fgIds = Array.from(
    new Set([...bomFg.map((b) => b.itemId), ...typedFg.map((i) => i.id)]),
  );
  if (fgIds.length === 0) return [];

  const [items, bins] = await Promise.all([
    prisma.item.findMany({
      where: { id: { in: fgIds }, disabled: false },
      select: {
        id: true,
        itemCode: true,
        itemName: true,
        salesRate: true,
        variantOf: { select: { itemName: true } },
      },
    }),
    prisma.bin.groupBy({
      by: ["itemId", "warehouseId"],
      where: { itemId: { in: fgIds } },
      _sum: { actualQty: true, reservedQty: true, heldQty: true },
    }),
  ]);

  const whIds = Array.from(new Set(bins.map((b) => b.warehouseId)));
  const whs = whIds.length
    ? await prisma.warehouse.findMany({
        where: { id: { in: whIds } },
        select: { id: true, warehouseName: true },
      })
    : [];
  const whName = new Map(whs.map((w) => [w.id, w.warehouseName]));

  // per-item warehouse availability (only locations with free stock)
  const byItem = new Map<string, { warehouseId: string; name: string; available: number }[]>();
  for (const b of bins) {
    const available =
      (b._sum.actualQty ?? 0) - (b._sum.reservedQty ?? 0) - (b._sum.heldQty ?? 0);
    if (available <= 0) continue;
    const list = byItem.get(b.itemId) ?? [];
    list.push({
      warehouseId: b.warehouseId,
      name: whName.get(b.warehouseId) ?? "—",
      available: round2(available),
    });
    byItem.set(b.itemId, list);
  }

  return items
    .map((i) => {
      const warehouses = (byItem.get(i.id) ?? []).sort(
        (a, b) => b.available - a.available,
      );
      return {
        itemId: i.id,
        itemCode: i.itemCode,
        itemName: i.itemName,
        variantOf: i.variantOf?.itemName ?? null,
        salesRate: Number(i.salesRate),
        totalAvailable: round2(warehouses.reduce((s, w) => s + w.available, 0)),
        warehouses,
      };
    })
    .sort(
      (a, b) =>
        b.totalAvailable - a.totalAvailable || a.itemName.localeCompare(b.itemName),
    );
}
