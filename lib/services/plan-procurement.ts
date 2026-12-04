import { prisma } from "@/lib/prisma";
import { createPurchaseOrder } from "@/lib/services/purchase-order";

// Shortage → PO-draft handoff (PRD §9.3 → §6). Turns the net shortages of a
// saved material-plan run into DRAFT purchase orders, grouped by each item's
// preferred (approved) supplier. Items that can't be auto-ordered — not
// purchasable, no approved supplier mapping — are returned in `skipped` so the
// planner can see exactly what still needs a manual decision. Nothing is
// submitted: the drafts enter the normal maker-checker PO flow.

const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

export type PoDraftResult = {
  created: {
    purchaseOrderId: string;
    name: string;
    supplierName: string;
    lineCount: number;
    totalQty: number;
  }[];
  skipped: { itemCode: string; itemName: string; qty: number; reason: string }[];
};

export async function createPoDraftsFromPlanRun(
  runId: string,
  by?: string | null,
): Promise<PoDraftResult> {
  const run = await prisma.materialPlanRun.findUnique({
    where: { id: runId },
    include: { lines: true },
  });
  if (!run) throw new Error("Plan run not found");

  const shortLines = run.lines.filter((l) => l.netShortage > 0);
  const result: PoDraftResult = { created: [], skipped: [] };
  if (shortLines.length === 0) return result;

  // A PO targets one warehouse. Use the run's warehouse, else the first one.
  let warehouseId = run.warehouseId;
  if (!warehouseId) {
    const wh = await prisma.warehouse.findFirst({
      orderBy: { warehouseName: "asc" },
      select: { id: true },
    });
    if (!wh) throw new Error("No warehouse configured to raise a PO against");
    warehouseId = wh.id;
  }

  // Load governance + supplier mappings for every short item in one go.
  const items = await prisma.item.findMany({
    where: { id: { in: shortLines.map((l) => l.itemId) } },
    select: {
      id: true,
      itemCode: true,
      itemName: true,
      canPurchase: true,
      lifecycleStatus: true,
      valuationRate: true,
      supplierItems: {
        orderBy: [{ preferred: "desc" }, { purchasePrice: "asc" }],
        select: {
          supplierId: true,
          purchasePrice: true,
          minOrderQty: true,
          supplier: {
            select: { approvalStatus: true, supplierName: true },
          },
        },
      },
    },
  });
  const itemById = new Map(items.map((i) => [i.id, i]));

  // Bucket qualifying lines per supplier.
  type Draft = {
    supplierName: string;
    rate: Map<string, number>;
    lines: { itemId: string; qty: number; rate: number }[];
  };
  const bySupplier = new Map<string, Draft>();

  for (const line of shortLines) {
    const item = itemById.get(line.itemId);
    if (!item) continue;
    if (!item.canPurchase || item.lifecycleStatus !== "ACTIVE") {
      result.skipped.push({
        itemCode: line.itemCode,
        itemName: line.itemName,
        qty: line.netShortage,
        reason: "Item is not purchasable",
      });
      continue;
    }
    const mapping = item.supplierItems.find(
      (m) => m.supplier.approvalStatus === "APPROVED",
    );
    if (!mapping) {
      result.skipped.push({
        itemCode: line.itemCode,
        itemName: line.itemName,
        qty: line.netShortage,
        reason: "No approved supplier mapped",
      });
      continue;
    }
    const moq = mapping.minOrderQty ?? 0;
    const qty = round6(Math.max(line.netShortage, moq));
    const rate =
      mapping.purchasePrice != null
        ? Number(mapping.purchasePrice)
        : Number(item.valuationRate);

    let draft = bySupplier.get(mapping.supplierId);
    if (!draft) {
      draft = { supplierName: mapping.supplier.supplierName, rate: new Map(), lines: [] };
      bySupplier.set(mapping.supplierId, draft);
    }
    draft.lines.push({ itemId: line.itemId, qty, rate });
  }

  // One DRAFT PO per supplier.
  for (const [supplierId, draft] of bySupplier) {
    const po = await createPurchaseOrder(
      {
        supplierId,
        warehouseId,
        requiredBy: run.requiredBy ? run.requiredBy.toISOString() : null,
        requirementSource: "Material Plan",
        taxPercent: null,
        remarks: `Auto-drafted from material plan ${run.bomName} (${run.finishedItemCode})`,
        items: draft.lines,
      },
      by,
    );
    result.created.push({
      purchaseOrderId: po.id,
      name: po.name,
      supplierName: draft.supplierName,
      lineCount: draft.lines.length,
      totalQty: round6(draft.lines.reduce((s, l) => s + l.qty, 0)),
    });
  }

  return result;
}
