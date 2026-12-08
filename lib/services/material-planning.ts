import { prisma } from "@/lib/prisma";

// Material planning for a BOM (PRD §9.3). Explodes the BOM to its materials and,
// for a target output qty, nets the gross requirement against:
//   • eligible available stock  = on-hand − held (excludes QI/blocked/damaged/
//     scrap) − reservations → what can be committed now
//   • confirmed supply due      = open approved-PO quantity (Bin.orderedQty)
// Net shortage = gross − available − expected receipts. Physical-now (available)
// is shown separately from expected-future (receipts), and no term is double-
// counted (reservations are already netted out of `available`). Read-only.

const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

export type SuggestedAction = "Available" | "Await receipt" | "Purchase";

export type RequirementLine = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  perUnit: number; // required per 1 finished unit
  required: number; // gross = perUnit × targetQty × (1 + scrap)
  eligibleOnHand: number; // usable physical stock (on-hand − held)
  reserved: number; // committed to other demand
  held: number; // in a non-available status (QI/blocked/damaged/scrap)
  available: number; // eligibleOnHand − reserved → committable now
  expectedReceipts: number; // open approved-PO supply (confirmed, incoming)
  shortage: number; // max(0, required − available) → short right now
  netShortage: number; // max(0, required − available − expectedReceipts) → must procure
  shortageValue: number; // shortage × valuation rate
  netShortageValue: number; // netShortage × valuation rate
  suggestedAction: SuggestedAction;
  requiredBy: string | null;
};

export type BomRequirement = {
  bomId: string;
  bomName: string;
  finishedItemCode: string;
  finishedItemName: string;
  targetQty: number;
  buildable: number; // max finished units buildable from stock available now
  anyShortage: boolean; // any component short right now
  anyNetShortage: boolean; // any component still short after incoming supply
  totalShortageValue: number;
  totalNetShortageValue: number; // value still to procure after incoming
  requiredBy: string | null;
  lines: RequirementLine[];
};

export async function bomRequirement(
  bomId: string,
  targetQty: number,
  warehouseId?: string,
  requiredBy?: string | null,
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
  // Per-component scrap factor (from the direct BOM lines), applied to gross.
  const scrapOf = new Map(bom.items.map((i) => [i.itemId, i.scrapFactor ?? 0]));

  const matIds = Array.from(new Set(source.map((s) => s.itemId)));
  const bins = matIds.length
    ? await prisma.bin.groupBy({
        by: ["itemId"],
        where: {
          itemId: { in: matIds },
          ...(warehouseId ? { warehouseId } : {}),
        },
        _sum: {
          actualQty: true,
          reservedQty: true,
          heldQty: true,
          orderedQty: true,
        },
      })
    : [];
  const supplyOf = new Map(
    bins.map((b) => [
      b.itemId,
      {
        onHand: b._sum.actualQty ?? 0,
        reserved: b._sum.reservedQty ?? 0,
        held: b._sum.heldQty ?? 0,
        ordered: b._sum.orderedQty ?? 0,
      },
    ]),
  );

  let buildable = Infinity;
  let totalShortageValue = 0;
  let totalNetShortageValue = 0;

  const lines: RequirementLine[] = source.map((s) => {
    const perUnit = round6(s.qty / base);
    const scrap = scrapOf.get(s.itemId) ?? 0;
    const required = round6(perUnit * qty * (1 + scrap));

    const sup = supplyOf.get(s.itemId) ?? {
      onHand: 0,
      reserved: 0,
      held: 0,
      ordered: 0,
    };
    const eligibleOnHand = round6(sup.onHand - sup.held);
    const available = round6(eligibleOnHand - sup.reserved);
    const expectedReceipts = round6(sup.ordered);

    const shortage = Math.max(0, round6(required - available));
    const netShortage = Math.max(
      0,
      round6(required - available - expectedReceipts),
    );
    const rate = Number(s.item.valuationRate);
    const shortageValue = round6(shortage * rate);
    const netShortageValue = round6(netShortage * rate);
    totalShortageValue += shortageValue;
    totalNetShortageValue += netShortageValue;

    const suggestedAction: SuggestedAction =
      netShortage > 0 ? "Purchase" : shortage > 0 ? "Await receipt" : "Available";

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
      eligibleOnHand,
      reserved: round6(sup.reserved),
      held: round6(sup.held),
      available,
      expectedReceipts,
      shortage,
      netShortage,
      shortageValue,
      netShortageValue,
      suggestedAction,
      requiredBy: requiredBy ?? null,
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
    anyNetShortage: lines.some((l) => l.netShortage > 0),
    totalShortageValue: Math.round(totalShortageValue * 100) / 100,
    totalNetShortageValue: Math.round(totalNetShortageValue * 100) / 100,
    requiredBy: requiredBy ?? null,
    // procurement-first: biggest net shortages at the top
    lines: lines.sort(
      (a, b) => b.netShortage - a.netShortage || b.shortage - a.shortage,
    ),
  };
}

// ---- persisted plan-run snapshots (PRD §9.3) ----

export type PlanRunSummary = {
  id: string;
  bomId: string;
  bomName: string;
  finishedItemCode: string;
  finishedItemName: string;
  targetQty: number;
  warehouseName: string | null;
  buildable: number;
  anyShortage: boolean;
  anyNetShortage: boolean;
  totalNetShortageValue: number;
  runBy: string | null;
  note: string | null;
  createdAt: string;
};

// Compute the live requirement and freeze it to a MaterialPlanRun + lines.
export async function saveMaterialPlanRun(input: {
  bomId: string;
  targetQty: number;
  warehouseId?: string | null;
  requiredBy?: string | null;
  runBy?: string | null;
  note?: string | null;
}): Promise<{ id: string }> {
  const req = await bomRequirement(
    input.bomId,
    input.targetQty,
    input.warehouseId ?? undefined,
    input.requiredBy ?? null,
  );
  const warehouse = input.warehouseId
    ? await prisma.warehouse.findUnique({
        where: { id: input.warehouseId },
        select: { warehouseName: true },
      })
    : null;

  const run = await prisma.materialPlanRun.create({
    data: {
      bomId: req.bomId,
      bomName: req.bomName,
      finishedItemCode: req.finishedItemCode,
      finishedItemName: req.finishedItemName,
      targetQty: req.targetQty,
      warehouseId: input.warehouseId ?? null,
      warehouseName: warehouse?.warehouseName ?? null,
      buildable: req.buildable,
      anyShortage: req.anyShortage,
      anyNetShortage: req.anyNetShortage,
      totalShortageValue: req.totalShortageValue,
      totalNetShortageValue: req.totalNetShortageValue,
      requiredBy: input.requiredBy ? new Date(input.requiredBy) : null,
      runBy: input.runBy ?? null,
      note: input.note?.trim() || null,
      lines: {
        create: req.lines.map((l) => ({
          itemId: l.itemId,
          itemCode: l.itemCode,
          itemName: l.itemName,
          uom: l.uom,
          perUnit: l.perUnit,
          required: l.required,
          available: l.available,
          expectedReceipts: l.expectedReceipts,
          shortage: l.shortage,
          netShortage: l.netShortage,
          netShortageValue: l.netShortageValue,
          suggestedAction: l.suggestedAction,
        })),
      },
    },
  });
  return { id: run.id };
}

export type MaterialPlanningStats = {
  totalPlans: number;
  bomsPlanned: number;
  canBuild: number; // no shortage at all
  coveredByIncoming: number; // short, but incoming POs cover it
  mustProcure: number; // net shortage — must buy
  valueToProcure: number; // ₹ of net shortage across plans
};

// Roll up saved plan runs into headline KPIs for the Material Planning pages.
export function summarisePlanRuns(runs: PlanRunSummary[]): MaterialPlanningStats {
  return {
    totalPlans: runs.length,
    bomsPlanned: new Set(runs.map((r) => r.bomId)).size,
    canBuild: runs.filter((r) => !r.anyShortage).length,
    coveredByIncoming: runs.filter((r) => r.anyShortage && !r.anyNetShortage).length,
    mustProcure: runs.filter((r) => r.anyNetShortage).length,
    valueToProcure: runs.reduce((s, r) => s + r.totalNetShortageValue, 0),
  };
}

export async function listMaterialPlanRuns(
  limit = 100,
): Promise<PlanRunSummary[]> {
  const runs = await prisma.materialPlanRun.findMany({
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, 300),
  });
  return runs.map((r) => ({
    id: r.id,
    bomId: r.bomId,
    bomName: r.bomName,
    finishedItemCode: r.finishedItemCode,
    finishedItemName: r.finishedItemName,
    targetQty: r.targetQty,
    warehouseName: r.warehouseName,
    buildable: r.buildable,
    anyShortage: r.anyShortage,
    anyNetShortage: r.anyNetShortage,
    totalNetShortageValue: r.totalNetShortageValue,
    runBy: r.runBy,
    note: r.note,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getMaterialPlanRun(id: string) {
  const run = await prisma.materialPlanRun.findUnique({
    where: { id },
    include: {
      lines: {
        orderBy: [{ netShortage: "desc" }, { shortage: "desc" }],
      },
    },
  });
  if (!run) return null;
  return {
    id: run.id,
    bomId: run.bomId,
    bomName: run.bomName,
    finishedItemCode: run.finishedItemCode,
    finishedItemName: run.finishedItemName,
    targetQty: run.targetQty,
    warehouseName: run.warehouseName,
    buildable: run.buildable,
    anyShortage: run.anyShortage,
    anyNetShortage: run.anyNetShortage,
    totalShortageValue: run.totalShortageValue,
    totalNetShortageValue: run.totalNetShortageValue,
    requiredBy: run.requiredBy ? run.requiredBy.toISOString() : null,
    runBy: run.runBy,
    note: run.note,
    createdAt: run.createdAt.toISOString(),
    lines: run.lines.map((l) => ({
      itemId: l.itemId,
      itemCode: l.itemCode,
      itemName: l.itemName,
      uom: l.uom,
      perUnit: l.perUnit,
      required: l.required,
      available: l.available,
      expectedReceipts: l.expectedReceipts,
      shortage: l.shortage,
      netShortage: l.netShortage,
      netShortageValue: l.netShortageValue,
      suggestedAction: l.suggestedAction,
    })),
  };
}
