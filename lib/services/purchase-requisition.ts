import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";
import { createPurchaseOrder } from "@/lib/services/purchase-order";
import { getWorkOrder } from "@/lib/services/work-order";
import { visibleStoreIds } from "@/lib/services/production-stores";

// Material Purchase Request flow (manager feedback M-5/M-6). Material Planning
// raises a requisition from a plan's net shortages — it does NOT create POs.
// Purchasing reviews it, confirms suppliers, and converts it into draft POs.

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

async function nextReqName(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.purchaseRequisition.count();
  return `MR-${year}-${String(count + 1).padStart(5, "0")}`;
}

// ---- raise from a material-plan run ----

export async function createRequisitionFromPlanRun(
  runId: string,
  by?: string | null,
): Promise<{ id: string; name: string; itemCount: number }> {
  const run = await prisma.materialPlanRun.findUnique({
    where: { id: runId },
    include: { lines: true },
  });
  if (!run) throw new Error("Plan run not found");

  const shortLines = run.lines.filter((l) => l.netShortage > 0);
  if (shortLines.length === 0)
    throw new Error("Nothing to procure — no net shortages on this plan");

  const name = await nextReqName();
  const req = await prisma.purchaseRequisition.create({
    data: {
      name,
      status: "PENDING",
      warehouseId: run.warehouseId,
      planRunId: run.id,
      bomName: run.bomName,
      finishedItemCode: run.finishedItemCode,
      targetQty: run.targetQty,
      requiredBy: run.requiredBy,
      createdBy: by ?? null,
      remarks: `Raised from material plan for ${run.bomName} (${run.finishedItemCode})`,
      items: {
        create: shortLines.map((l) => ({
          itemId: l.itemId,
          qty: round6(l.netShortage),
          uom: l.uom,
          estRate:
            l.netShortage > 0 ? round6(l.netShortageValue / l.netShortage) : 0,
        })),
      },
    },
  });
  return { id: req.id, name: req.name, itemCount: shortLines.length };
}

// ---- raise directly from a production team (procurement request) ----

// Tag that distinguishes a team-raised material request from the auto-generated
// plan/work-order requisitions, so the Manufacturing tab can list just these.
export const MFG_REQUEST_TAG = "Production request";

export type ManufacturingRequisitionInput = {
  departmentId?: string | null;
  requiredBy?: string | null;
  remarks?: string | null;
  lines: { itemId: string; qty: number }[];
};

// A production team asks to procure materials. Creates a Purchase Requisition
// (status PENDING) that lands in Purchasing's inbox — the "buy it" path, as
// opposed to the independent internal transfer request via Approvals.
export async function createManufacturingRequisition(
  input: ManufacturingRequisitionInput,
  by?: string | null,
): Promise<{ id: string; name: string; itemCount: number }> {
  const lines = input.lines.filter((l) => l.itemId && Number(l.qty) > 0);
  if (lines.length === 0) throw new Error("Add at least one item with a quantity");

  let warehouseId: string | null = null;
  let teamName: string | null = null;
  if (input.departmentId) {
    const dept = await prisma.department.findUnique({
      where: { id: input.departmentId },
      select: { name: true, warehouseId: true },
    });
    warehouseId = dept?.warehouseId ?? null;
    teamName = dept?.name ?? null;
  }

  const note = input.remarks?.trim();
  const remarks =
    `${MFG_REQUEST_TAG}${teamName ? ` · ${teamName}` : ""}` +
    (note ? ` — ${note}` : "");

  const name = await nextReqName();
  const req = await prisma.purchaseRequisition.create({
    data: {
      name,
      status: "PENDING",
      warehouseId,
      requiredBy: input.requiredBy ? new Date(input.requiredBy) : null,
      createdBy: by ?? null,
      remarks,
      items: {
        create: lines.map((l) => ({
          itemId: l.itemId,
          qty: round6(Number(l.qty)),
          uom: "Nos",
          estRate: 0,
        })),
      },
    },
  });
  return { id: req.id, name: req.name, itemCount: lines.length };
}

// Team-raised material requests (procurement), newest first.
export async function listManufacturingRequisitions(
  storeIds: string[] | null,
): Promise<{
  id: string;
  name: string;
  status: string;
  teamName: string | null;
  itemCount: number;
  totalQty: number;
  createdBy: string | null;
  createdAt: string;
}[]> {
  if (storeIds !== null && storeIds.length === 0) return [];
  const rows = await prisma.purchaseRequisition.findMany({
    where: {
      remarks: { startsWith: MFG_REQUEST_TAG },
      ...(storeIds ? { warehouseId: { in: storeIds } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      name: true,
      status: true,
      createdBy: true,
      createdAt: true,
      warehouse: {
        select: { departments: { select: { name: true }, take: 1 } },
      },
      items: { select: { qty: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    teamName: r.warehouse?.departments[0]?.name ?? null,
    itemCount: r.items.length,
    totalQty: r.items.reduce((s, i) => s + i.qty, 0),
    createdBy: r.createdBy ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

// ---- raise from a work order's live shortage ----

// A work order can't build because a component is short → let the operator buy
// the missing quantities. Computes each component's shortfall the same way the
// WO screen does, and hands Purchasing a requisition that carries the full
// context (which work order, BoM, finished item and target qty).
export async function createRequisitionFromWorkOrder(
  workOrderId: string,
  by?: string | null,
): Promise<{ id: string; name: string; itemCount: number }> {
  const w = await getWorkOrder(workOrderId);
  if (!w) throw new Error("Work order not found");
  const remaining = Math.max(0, round6(w.qty - w.producedQty));
  if (remaining <= 0) throw new Error("This work order has nothing left to build");

  const shorts = w.items
    .map((it) => {
      const perUnit = w.qty > 0 ? it.requiredQty / w.qty : 0;
      const outstanding = Math.max(0, round6(it.requiredQty - it.issuedQty));
      const effAvail = it.available + it.reservedQty;
      const needed = Math.min(perUnit * remaining, outstanding);
      return { it, short: Math.max(0, round6(needed - effAvail)) };
    })
    .filter((x) => x.short > 1e-6);

  if (shorts.length === 0)
    throw new Error("No shortage to procure — stock covers this work order");

  const name = await nextReqName();
  const req = await prisma.purchaseRequisition.create({
    data: {
      name,
      status: "PENDING",
      warehouseId: w.sourceWarehouseId ?? null,
      bomName: w.bomName,
      finishedItemCode: w.itemCode,
      targetQty: remaining,
      createdBy: by ?? null,
      remarks: `Raised from Work Order ${w.name} — building ${remaining} × ${w.itemName} (BoM ${w.bomName})`,
      items: {
        create: shorts.map(({ it, short }) => ({
          itemId: it.itemId,
          qty: round6(short),
          uom: "Nos",
          estRate: round6(it.rate),
        })),
      },
    },
  });
  return { id: req.id, name: req.name, itemCount: shorts.length };
}

// ---- list (Purchasing inbox) ----

export type RequisitionListItem = {
  id: string;
  name: string;
  status: string;
  bomName: string | null;
  finishedItemCode: string | null;
  targetQty: number | null;
  warehouseName: string | null;
  itemCount: number;
  createdBy: string | null;
  createdAt: string;
};

export async function listRequisitions(): Promise<RequisitionListItem[]> {
  const rows = await prisma.purchaseRequisition.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      warehouse: { select: { warehouseName: true } },
      _count: { select: { items: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    bomName: r.bomName,
    finishedItemCode: r.finishedItemCode,
    targetQty: r.targetQty,
    warehouseName: r.warehouse?.warehouseName ?? null,
    itemCount: r._count.items,
    createdBy: r.createdBy,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function countPendingRequisitions(): Promise<number> {
  return prisma.purchaseRequisition.count({
    where: { status: { in: ["PENDING", "PARTIALLY_ORDERED"] } },
  });
}

// ---- detail ----

export type RequisitionDetail = {
  id: string;
  name: string;
  status: string;
  bomName: string | null;
  finishedItemCode: string | null;
  targetQty: number | null;
  warehouseName: string | null;
  requiredBy: string | null;
  remarks: string | null;
  createdBy: string | null;
  createdAt: string;
  items: {
    id: string;
    itemId: string;
    itemCode: string;
    itemName: string;
    qty: number;
    orderedQty: number;
    remaining: number;
    uom: string;
    estRate: number;
    estAmount: number;
  }[];
  // POs Purchasing generated from this request — the audit trail of what it became
  purchaseOrders: {
    id: string;
    name: string;
    supplier: string;
    status: string;
    approvalStatus: string;
    grandTotal: number;
    createdBy: string | null;
    createdAt: string;
  }[];
};

// Manufacturing-side read of a team's procurement request — same detail, but
// scoped (a production user only sees requisitions into their own store) and
// reachable without Buying access, so a team can track where it is in
// procurement without opening Stock Trade.
export async function getManufacturingRequisition(
  session: SessionUser | null,
  id: string,
): Promise<RequisitionDetail | null> {
  const scope = await visibleStoreIds(session);
  if (scope !== null) {
    if (scope.length === 0) return null;
    const r = await prisma.purchaseRequisition.findUnique({
      where: { id },
      select: { warehouseId: true },
    });
    if (!r?.warehouseId || !scope.includes(r.warehouseId)) return null;
  }
  return getRequisition(id);
}

export async function getRequisition(id: string): Promise<RequisitionDetail | null> {
  const r = await prisma.purchaseRequisition.findUnique({
    where: { id },
    include: {
      warehouse: { select: { warehouseName: true } },
      items: {
        include: { item: { select: { itemCode: true, itemName: true } } },
      },
      purchaseOrders: {
        orderBy: { createdAt: "asc" },
        include: { supplier: { select: { supplierName: true } } },
      },
    },
  });
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    status: r.status,
    bomName: r.bomName,
    finishedItemCode: r.finishedItemCode,
    targetQty: r.targetQty,
    warehouseName: r.warehouse?.warehouseName ?? null,
    requiredBy: r.requiredBy ? r.requiredBy.toISOString() : null,
    remarks: r.remarks,
    createdBy: r.createdBy,
    createdAt: r.createdAt.toISOString(),
    purchaseOrders: r.purchaseOrders.map((po) => ({
      id: po.id,
      name: po.name,
      supplier: po.supplier.supplierName,
      status: po.status,
      approvalStatus: po.approvalStatus,
      grandTotal: Number(po.grandTotal),
      createdBy: po.createdBy,
      createdAt: po.createdAt.toISOString(),
    })),
    items: r.items.map((it) => {
      const rate = Number(it.estRate);
      return {
        id: it.id,
        itemId: it.itemId,
        itemCode: it.item.itemCode,
        itemName: it.item.itemName,
        qty: it.qty,
        orderedQty: it.orderedQty,
        remaining: round6(Math.max(0, it.qty - it.orderedQty)),
        uom: it.uom,
        estRate: rate,
        estAmount: round2(it.qty * rate),
      };
    }),
  };
}

export async function cancelRequisition(id: string): Promise<void> {
  const r = await prisma.purchaseRequisition.findUnique({ where: { id } });
  if (!r) throw new Error("Requisition not found");
  if (r.status === "ORDERED")
    throw new Error("Cannot cancel — already converted to purchase orders");
  await prisma.purchaseRequisition.update({
    where: { id },
    data: { status: "CANCELLED" },
  });
}

// ---- Purchasing converts the requisition into draft POs ----

export type RequisitionPoResult = {
  created: {
    purchaseOrderId: string;
    name: string;
    supplierName: string;
    lineCount: number;
    totalQty: number;
  }[];
  skipped: { itemCode: string; itemName: string; qty: number; reason: string }[];
};

export async function generatePosFromRequisition(
  id: string,
  by?: string | null,
): Promise<RequisitionPoResult> {
  const req = await prisma.purchaseRequisition.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!req) throw new Error("Requisition not found");
  if (req.status === "CANCELLED") throw new Error("Requisition is cancelled");
  if (req.status === "ORDERED")
    throw new Error("Requisition has already been fully ordered");

  // only the not-yet-ordered balance of each line
  const remainingLines = req.items
    .map((it) => ({ ...it, remaining: round6(Math.max(0, it.qty - it.orderedQty)) }))
    .filter((it) => it.remaining > 0);

  const result: RequisitionPoResult = { created: [], skipped: [] };
  if (remainingLines.length === 0) return result;

  let warehouseId = req.warehouseId;
  if (!warehouseId) {
    const wh = await prisma.warehouse.findFirst({
      orderBy: { warehouseName: "asc" },
      select: { id: true },
    });
    if (!wh) throw new Error("No warehouse configured to raise a PO against");
    warehouseId = wh.id;
  }

  const items = await prisma.item.findMany({
    where: { id: { in: remainingLines.map((l) => l.itemId) } },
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
          supplier: { select: { approvalStatus: true, supplierName: true } },
        },
      },
    },
  });
  const itemById = new Map(items.map((i) => [i.id, i]));

  type Draft = {
    supplierName: string;
    lines: { itemId: string; qty: number; rate: number; reqItemId: string; reqQty: number }[];
  };
  const bySupplier = new Map<string, Draft>();

  for (const line of remainingLines) {
    const item = itemById.get(line.itemId);
    if (!item) continue;
    if (!item.canPurchase || item.lifecycleStatus !== "ACTIVE") {
      result.skipped.push({
        itemCode: item.itemCode,
        itemName: item.itemName,
        qty: line.remaining,
        reason: "Item is not purchasable",
      });
      continue;
    }
    const mapping = item.supplierItems.find(
      (m) => m.supplier.approvalStatus === "APPROVED",
    );
    if (!mapping) {
      result.skipped.push({
        itemCode: item.itemCode,
        itemName: item.itemName,
        qty: line.remaining,
        reason: "No approved supplier mapped",
      });
      continue;
    }
    const moq = mapping.minOrderQty ?? 0;
    const orderQty = round6(Math.max(line.remaining, moq));
    const rate =
      mapping.purchasePrice != null
        ? Number(mapping.purchasePrice)
        : Number(item.valuationRate);

    let draft = bySupplier.get(mapping.supplierId);
    if (!draft) {
      draft = { supplierName: mapping.supplier.supplierName, lines: [] };
      bySupplier.set(mapping.supplierId, draft);
    }
    draft.lines.push({
      itemId: line.itemId,
      qty: orderQty,
      rate,
      reqItemId: line.id,
      reqQty: line.remaining,
    });
  }

  const orderedReqItems: { id: string; add: number }[] = [];
  for (const [supplierId, draft] of bySupplier) {
    const po = await createPurchaseOrder(
      {
        supplierId,
        warehouseId,
        requiredBy: req.requiredBy ? req.requiredBy.toISOString() : null,
        requirementSource: "Material Plan",
        taxPercent: null,
        remarks: `From requisition ${req.name}${req.bomName ? ` (${req.bomName})` : ""}`,
        items: draft.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, rate: l.rate })),
      },
      by,
    );
    // structured back-link so the PO can be traced to this requisition and the
    // requisition can list the POs it produced
    await prisma.purchaseOrder.update({
      where: { id: po.id },
      data: { requisitionId: req.id },
    });
    result.created.push({
      purchaseOrderId: po.id,
      name: po.name,
      supplierName: draft.supplierName,
      lineCount: draft.lines.length,
      totalQty: round6(draft.lines.reduce((s, l) => s + l.qty, 0)),
    });
    for (const l of draft.lines) orderedReqItems.push({ id: l.reqItemId, add: l.reqQty });
  }

  // mark the ordered balance + roll up the requisition status
  await prisma.$transaction(async (tx) => {
    for (const o of orderedReqItems) {
      await tx.purchaseRequisitionItem.update({
        where: { id: o.id },
        data: { orderedQty: { increment: o.add } },
      });
    }
    const after = await tx.purchaseRequisition.findUnique({
      where: { id },
      include: { items: true },
    });
    if (after) {
      const fully = after.items.every((it) => it.orderedQty + 1e-6 >= it.qty);
      const anyOrdered = after.items.some((it) => it.orderedQty > 1e-6);
      await tx.purchaseRequisition.update({
        where: { id },
        data: { status: fully ? "ORDERED" : anyOrdered ? "PARTIALLY_ORDERED" : "PENDING" },
      });
    }
  });

  return result;
}

// ---- printable Material Purchase Request document ----

export type RequisitionPrintData = {
  name: string;
  status: string;
  createdAt: string;
  requiredBy: string | null;
  bomName: string | null;
  finishedItemCode: string | null;
  targetQty: number | null;
  warehouseName: string | null;
  remarks: string | null;
  createdBy: string | null;
  totalEstValue: number;
  items: {
    id: string;
    itemCode: string;
    itemName: string;
    qty: number;
    uom: string;
    estRate: number;
    estAmount: number;
  }[];
};

export async function getRequisitionForPrint(
  id: string,
): Promise<RequisitionPrintData | null> {
  const r = await getRequisition(id);
  if (!r) return null;
  const items = r.items.map((it) => ({
    id: it.id,
    itemCode: it.itemCode,
    itemName: it.itemName,
    qty: it.qty,
    uom: it.uom,
    estRate: it.estRate,
    estAmount: it.estAmount,
  }));
  return {
    name: r.name,
    status: r.status,
    createdAt: r.createdAt,
    requiredBy: r.requiredBy,
    bomName: r.bomName,
    finishedItemCode: r.finishedItemCode,
    targetQty: r.targetQty,
    warehouseName: r.warehouseName,
    remarks: r.remarks,
    createdBy: r.createdBy,
    totalEstValue: round2(items.reduce((s, it) => s + it.estAmount, 0)),
    items,
  };
}
