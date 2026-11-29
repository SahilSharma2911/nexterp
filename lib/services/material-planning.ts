import { prisma } from "@/lib/prisma";

// Material planning for a BOM: explode to raw materials, net the requirement for
// a target quantity against available stock (on-hand − reserved), and report the
// buildable quantity + shortages. Read-only — no schema of its own.

const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

export type RequirementLine = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  perUnit: number; // required per 1 finished unit
  required: number; // perUnit × targetQty
  available: number; // on-hand − reserved
  shortage: number; // max(0, required − available)
  shortageValue: number; // shortage × valuation rate
};

export type BomRequirement = {
  bomId: string;
  bomName: string;
  finishedItemCode: string;
  finishedItemName: string;
  targetQty: number;
  buildable: number; // max finished units buildable from current stock
  anyShortage: boolean;
  totalShortageValue: number;
  lines: RequirementLine[];
};

export async function bomRequirement(
  bomId: string,
  targetQty: number,
  warehouseId?: string,
): Promise<BomRequirement> {
  const qty = targetQty > 0 ? targetQty : 1;
  const bom = await prisma.bom.findUnique({
    where: { id: bomId },
    include: {
      item: { select: { itemCode: true, itemName: true } },
      explosionItems: {
        include: {
          item: {
            select: { itemCode: true, itemName: true, stockUom: true, valuationRate: true },
          },
        },
      },
      items: {
        include: {
          item: {
            select: { itemCode: true, itemName: true, stockUom: true, valuationRate: true },
          },
        },
      },
    },
  });
  if (!bom) throw new Error("BOM not found");

  const base = bom.quantity || 1;
  // Prefer the fully-exploded raw materials; fall back to direct components for
  // BOMs that haven't been approved/exploded yet.
  const source = bom.explosionItems.length ? bom.explosionItems : bom.items;

  const matIds = Array.from(new Set(source.map((s) => s.itemId)));
  const bins = matIds.length
    ? await prisma.bin.groupBy({
        by: ["itemId"],
        where: {
          itemId: { in: matIds },
          ...(warehouseId ? { warehouseId } : {}),
        },
        _sum: { actualQty: true, reservedQty: true },
      })
    : [];
  const availOf = new Map(
    bins.map((b) => [
      b.itemId,
      (b._sum.actualQty ?? 0) - (b._sum.reservedQty ?? 0),
    ]),
  );

  let buildable = Infinity;
  let totalShortageValue = 0;

  const lines: RequirementLine[] = source.map((s) => {
    const perUnit = round6(s.qty / base);
    const required = round6(perUnit * qty);
    const available = round6(availOf.get(s.itemId) ?? 0);
    const shortage = Math.max(0, round6(required - available));
    const rate = Number(s.item.valuationRate);
    const shortageValue = round6(shortage * rate);
    totalShortageValue += shortageValue;
    if (perUnit > 0) {
      buildable = Math.min(buildable, Math.floor(available / perUnit));
    }
    return {
      itemId: s.itemId,
      itemCode: s.item.itemCode,
      itemName: s.item.itemName,
      uom: s.item.stockUom ?? "Nos",
      perUnit,
      required,
      available,
      shortage,
      shortageValue,
    };
  });

  return {
    bomId: bom.id,
    bomName: bom.name,
    finishedItemCode: bom.item.itemCode,
    finishedItemName: bom.item.itemName,
    targetQty: qty,
    buildable: Number.isFinite(buildable) ? Math.max(0, buildable) : 0,
    anyShortage: lines.some((l) => l.shortage > 0),
    totalShortageValue: Math.round(totalShortageValue * 100) / 100,
    lines: lines.sort((a, b) => b.shortage - a.shortage),
  };
}
