import { prisma } from "@/lib/prisma";

export type ItemLabelRow = {
  id: string;
  itemCode: string;
  itemName: string;
  code: string; // item-level barcode value (custom barcode, else item code)
  stockUom: string;
  onHand: number;
  hasSerialNo: boolean;
  // Per-piece barcodes: every in-stock serial of the item.
  units: { serialNo: string; code: string }[];
};

const MAX_ITEMS = 500;
const MAX_UNITS_PER_ITEM = 1000;

// Barcode data for bulk label printing. Each item has one master barcode
// (e.g. BAT-1234); serialised items also get one barcode per physical unit.
export async function getItemLabels(ids: string[]): Promise<ItemLabelRow[]> {
  const items = await prisma.item.findMany({
    where: ids.length
      ? { id: { in: ids } }
      : { disabled: false, isStockItem: true },
    orderBy: { itemCode: "asc" },
    take: MAX_ITEMS,
    select: {
      id: true,
      itemCode: true,
      itemName: true,
      barcode: true,
      stockUom: true,
      hasSerialNo: true,
    },
  });
  if (!items.length) return [];
  const itemIds = items.map((i) => i.id);
  const [bins, serials] = await Promise.all([
    prisma.bin.groupBy({
      by: ["itemId"],
      where: { itemId: { in: itemIds } },
      _sum: { actualQty: true },
    }),
    prisma.serialNo.findMany({
      where: { itemId: { in: itemIds }, status: "IN_STOCK" },
      orderBy: { serialNo: "asc" },
      select: { itemId: true, serialNo: true, barcode: true },
    }),
  ]);
  const onHand = new Map(bins.map((b) => [b.itemId, b._sum.actualQty ?? 0]));
  const units = new Map<string, { serialNo: string; code: string }[]>();
  for (const s of serials) {
    const list = units.get(s.itemId) ?? [];
    if (list.length < MAX_UNITS_PER_ITEM)
      list.push({ serialNo: s.serialNo, code: s.barcode || s.serialNo });
    units.set(s.itemId, list);
  }
  return items.map((i) => ({
    id: i.id,
    itemCode: i.itemCode,
    itemName: i.itemName,
    code: i.barcode || i.itemCode,
    stockUom: i.stockUom,
    onHand: onHand.get(i.id) ?? 0,
    hasSerialNo: i.hasSerialNo,
    units: units.get(i.id) ?? [],
  }));
}
