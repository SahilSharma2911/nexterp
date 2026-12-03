import { prisma } from "@/lib/prisma";

// Stock units per 1 of the given UOM for an item (PRD §4.2). Returns 1 when the
// UOM is the item's stock UOM, is blank, or has no configured conversion — so
// documents entered in the stock UOM are unaffected.
export async function stockFactor(
  itemId: string,
  uom: string | null | undefined,
): Promise<number> {
  const u = uom?.trim();
  if (!u) return 1;
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: { stockUom: true },
  });
  if (!item || u === item.stockUom) return 1;
  const iu = await prisma.itemUom.findUnique({
    where: { itemId_uom: { itemId, uom: u } },
  });
  return iu && iu.conversionFactor > 0 ? iu.conversionFactor : 1;
}

// Resolve factors for several (itemId, uom) pairs at once.
export async function stockFactors(
  lines: { itemId: string; uom?: string | null }[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const l of lines) out.set(l.itemId, await stockFactor(l.itemId, l.uom));
  return out;
}
