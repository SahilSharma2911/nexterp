import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import { recordAudit } from "@/lib/services/audit-log";
import { notify } from "@/lib/services/notifications";
import { approverLabelForArea } from "@/lib/services/rbac";
import {
  createApprovalRequest,
  resolveApprovalRequest,
} from "@/lib/services/approvals";
import type {
  BomDetail,
  BomFormValues,
  BomListItem,
  BomOption,
} from "@/features/bom/schema";
import type { BulkBomRow, BulkBomResult } from "@/features/bom/bulk-schema";

const SORTABLE = ["name", "quantity", "totalCost", "createdAt"] as const;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// Human label for an item's operational role (RAW_MATERIAL → "Raw Material").
const catLabel = (t: string | null) =>
  t ? t.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : null;

// ---- Owner BOM dashboard (manufacturing/bom page) ----

export type BomDashboard = {
  totalBoms: number;
  approvedBoms: number;
  draftPendingBoms: number;
  avgBomCost: number; // average material cost per product (approved recipes)
  plannedMaterialCost: number; // estimated cost of all planned production
  costVariance: number; // current component rates vs the BOM's costed rates
  costVariancePct: number | null;
  shortageComponents: number; // approved-BOM components with no stock available
  shortageNames: string[]; // first few, for the card sub-line
  bomsUsed: number; // approved BOMs referenced by a plan / work order
  bomUtilizationPct: number | null;
};

// The 8 metrics the owner asked for, each wired to real data. "Approved" is the
// production-ready set, so cost/variance/shortage/utilization are measured over
// approved BOMs; counts cover all live (non-cancelled) BOMs.
export async function getBomDashboard(): Promise<BomDashboard> {
  const boms = await prisma.bom.findMany({
    where: { status: { not: "CANCELLED" } },
    select: {
      id: true,
      approvalStatus: true,
      totalCost: true,
      quantity: true,
      items: { select: { itemId: true, qty: true, rate: true } },
      _count: { select: { workOrders: true, planItems: true } },
    },
  });

  const totalBoms = boms.length;
  const approved = boms.filter((b) => b.approvalStatus === "APPROVED");
  const approvedBoms = approved.length;
  const draftPendingBoms = boms.filter(
    (b) => b.approvalStatus === "DRAFT" || b.approvalStatus === "PENDING",
  ).length;

  // totalCost is the per-unit material cost (components are per finished unit).
  const perUnit = (b: { totalCost: Prisma.Decimal; quantity: number }) =>
    Number(b.totalCost);

  // average material cost per product (approved recipes; fall back to all live)
  const costBase = approved.length ? approved : boms;
  const avgBomCost = costBase.length
    ? round2(costBase.reduce((s, b) => s + perUnit(b), 0) / costBase.length)
    : 0;

  // estimated cost of all planned production (open production plans)
  const planItems = await prisma.productionPlanItem.findMany({
    where: { plan: { status: { not: "CANCELLED" } }, bomId: { not: null } },
    select: { bomId: true, qty: true },
  });
  const perUnitByBom = new Map(boms.map((b) => [b.id, perUnit(b)]));
  let plannedMaterialCost = 0;
  for (const pi of planItems) {
    const c = perUnitByBom.get(pi.bomId!);
    if (c != null) plannedMaterialCost += c * pi.qty;
  }

  // component current rate (Item.valuationRate) + availability (Bin) for the
  // approved BOMs — drives cost variance and material shortage
  const compIds = Array.from(
    new Set(approved.flatMap((b) => b.items.map((i) => i.itemId))),
  );
  const [items, bins] = await Promise.all([
    compIds.length
      ? prisma.item.findMany({
          where: { id: { in: compIds } },
          select: { id: true, itemName: true, valuationRate: true },
        })
      : Promise.resolve([] as { id: string; itemName: string; valuationRate: Prisma.Decimal }[]),
    compIds.length
      ? prisma.bin.groupBy({
          by: ["itemId"],
          where: { itemId: { in: compIds } },
          _sum: { actualQty: true, reservedQty: true, heldQty: true },
        })
      : Promise.resolve([] as { itemId: string; _sum: { actualQty: number | null; reservedQty: number | null; heldQty: number | null } }[]),
  ]);
  const rateById = new Map(items.map((i) => [i.id, Number(i.valuationRate)]));
  const nameById = new Map(items.map((i) => [i.id, i.itemName]));
  const availById = new Map(
    bins.map((b) => [
      b.itemId,
      (b._sum.actualQty ?? 0) - (b._sum.reservedQty ?? 0) - (b._sum.heldQty ?? 0),
    ]),
  );

  // cost variance: current component rate vs the rate stored on the BOM line.
  // Positive → component costs have risen since the BOM was costed.
  let storedCost = 0;
  let currentCost = 0;
  for (const b of approved) {
    for (const it of b.items) {
      const stored = Number(it.rate);
      const current = rateById.get(it.itemId) ?? stored;
      storedCost += it.qty * stored;
      currentCost += it.qty * current;
    }
  }
  const costVariance = round2(currentCost - storedCost);
  const costVariancePct =
    storedCost > 0 ? Math.round((costVariance / storedCost) * 100) : null;

  // material shortage: approved-BOM components with nothing available to issue
  const shortIds = compIds.filter((id) => (availById.get(id) ?? 0) <= 0);
  const shortageNames = shortIds.slice(0, 4).map((id) => nameById.get(id) ?? id);

  // utilization: approved BOMs actually referenced by a plan or work order
  const bomsUsed = approved.filter(
    (b) => b._count.workOrders > 0 || b._count.planItems > 0,
  ).length;
  const bomUtilizationPct =
    approvedBoms > 0 ? Math.round((bomsUsed / approvedBoms) * 100) : null;

  return {
    totalBoms,
    approvedBoms,
    draftPendingBoms,
    avgBomCost,
    plannedMaterialCost: round2(plannedMaterialCost),
    costVariance,
    costVariancePct,
    shortageComponents: shortIds.length,
    shortageNames,
    bomsUsed,
    bomUtilizationPct,
  };
}

type Filters = { status?: string };

function validate(input: BomFormValues) {
  if (!input.itemId) throw new Error("Finished item is required");
  if (!(Number(input.quantity) > 0)) throw new Error("Quantity must be positive");
  if (!input.items?.length) throw new Error("Add at least one component");
  for (const it of input.items) {
    if (!it.itemId) throw new Error("Every component row needs an item");
    if (!(Number(it.qty) > 0)) throw new Error("Component quantity must be positive");
    if (it.itemId === input.itemId)
      throw new Error("A BOM can't list its own finished item as a component");
  }
}

// Governance (PRD §8.5): the finished item must be a permitted BOM output and
// every component a permitted, active BOM component.
async function assertBomItemsAllowed(input: BomFormValues) {
  const fg = await prisma.item.findUnique({
    where: { id: input.itemId },
    select: { itemCode: true, disabled: true, lifecycleStatus: true, canBeBomOutput: true },
  });
  if (!fg) throw new Error("Finished item not found");
  if (fg.disabled || fg.lifecycleStatus !== "ACTIVE")
    throw new Error("The finished item is draft/inactive");
  if (!fg.canBeBomOutput)
    throw new Error(`${fg.itemCode} isn't flagged as a BOM output`);

  const compIds = Array.from(new Set(input.items.map((i) => i.itemId)));
  const comps = await prisma.item.findMany({
    where: { id: { in: compIds } },
    select: { itemCode: true, disabled: true, lifecycleStatus: true, canBeBomComponent: true },
  });
  const bad = comps.filter(
    (c) => c.disabled || c.lifecycleStatus !== "ACTIVE" || !c.canBeBomComponent,
  );
  if (bad.length)
    throw new Error(
      `These can't be used as BOM components (inactive or not flagged): ${bad
        .map((c) => c.itemCode)
        .join(", ")}`,
    );
}

async function buildRows(items: BomFormValues["items"]) {
  const ids = Array.from(new Set(items.map((i) => i.itemId)));
  const comps = await prisma.item.findMany({
    where: { id: { in: ids } },
    select: { id: true, stockUom: true, valuationRate: true },
  });
  const byId = new Map(comps.map((c) => [c.id, c]));
  return items.map((i) => {
    const c = byId.get(i.itemId);
    // Blank OR zero rate → fall back to the component's current cost (the form
    // sends 0, not null, when left empty — so a 0 must trigger the fallback too).
    const rate = i.rate ? i.rate : Number(c?.valuationRate ?? 0);
    return {
      itemId: i.itemId,
      qty: Number(i.qty),
      uom: c?.stockUom ?? "Nos",
      rate,
      amount: round2(Number(i.qty) * rate),
    };
  });
}

// Build the nested BomItem create payload, attaching approved alternatives per
// component (deduped, excluding the component itself).
function buildItemsCreate(
  rows: Awaited<ReturnType<typeof buildRows>>,
  items: BomFormValues["items"],
) {
  return rows.map((r, i) => ({
    itemId: r.itemId,
    qty: r.qty,
    uom: r.uom,
    scrapFactor: 0, // scrap % removed from the BOM; column kept at 0
    rate: r.rate,
    amount: r.amount,
    warehouseId: items[i]?.warehouseId || null,
    remarks: items[i]?.remarks?.trim() || null,
    alternatives: {
      create: Array.from(
        new Set(
          (items[i]?.alternativeItemIds ?? []).filter(
            (id) => id && id !== r.itemId,
          ),
        ),
      ).map((itemId) => ({ itemId })),
    },
  }));
}

// Recursively explode into leaf raw materials (ERPNext BOM Explosion Item).
async function explode(
  tx: Prisma.TransactionClient,
  items: { itemId: string; qty: number; rate: number }[],
  multiplier: number,
  acc: Map<string, { qty: number; rate: number }>,
  visited: Set<string>,
  depth: number,
) {
  if (depth > 20) throw new Error("BOM is nested too deep (possible cycle)");
  for (const it of items) {
    const need = it.qty * multiplier;
    const childBom =
      (await tx.bom.findFirst({
        where: { itemId: it.itemId, status: "SUBMITTED", isActive: true, isDefault: true },
      })) ||
      (await tx.bom.findFirst({
        where: { itemId: it.itemId, status: "SUBMITTED", isActive: true },
      }));
    if (childBom && !visited.has(childBom.id)) {
      const childItems = await tx.bomItem.findMany({ where: { bomId: childBom.id } });
      // Child components are per unit of the child's output, so making `need`
      // units of it needs child.qty × need (childBom.quantity is a display scale).
      const factor = need;
      await explode(
        tx,
        childItems.map((c) => ({ itemId: c.itemId, qty: c.qty, rate: Number(c.rate) })),
        factor,
        acc,
        new Set([...visited, childBom.id]),
        depth + 1,
      );
    } else {
      const cur = acc.get(it.itemId) ?? { qty: 0, rate: it.rate };
      cur.qty += need;
      if (it.rate) cur.rate = it.rate;
      acc.set(it.itemId, cur);
    }
  }
}

export async function listBoms(
  p: ListParams,
  filters: Filters = {},
): Promise<ListResponse<BomListItem>> {
  const where: Prisma.BomWhereInput = {
    // Match the BOM name OR the finished product's code / name, so you can
    // filter to a specific vehicle (e.g. "S230") not just the BOM's own name.
    ...(p.search
      ? {
          OR: [
            { name: { contains: p.search, mode: "insensitive" } },
            { item: { itemCode: { contains: p.search, mode: "insensitive" } } },
            { item: { itemName: { contains: p.search, mode: "insensitive" } } },
          ],
        }
      : {}),
    // A cancelled BOM is retired — keep it out of the list unless someone
    // explicitly filters to CANCELLED.
    ...(filters.status
      ? { status: filters.status as never }
      : { status: { not: "CANCELLED" } }),
  };
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });

  const [rows, total] = await Promise.all([
    prisma.bom.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        item: { select: { itemCode: true, itemName: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.bom.count({ where }),
  ]);

  return {
    rows: rows.map((b) => ({
      id: b.id,
      name: b.name,
      itemCode: b.item.itemCode,
      itemName: b.item.itemName,
      quantity: b.quantity,
      version: b.version,
      status: b.status,
      approvalStatus: b.approvalStatus,
      isDefault: b.isDefault,
      isActive: b.isActive,
      componentCount: b._count.items,
      totalCost: Number(b.totalCost),
    })),
    total,
    page: p.page,
    limit: p.limit,
  };
}

// The components of a product's current (default/active) BoM — used to pre-fill
// a NEW BoM when that product is picked, so the "recipe" carries over and is
// then editable. Returns [] if the product has no active BoM yet.
export type DefaultBomComponent = {
  itemId: string;
  qty: number;
  rate: number;
  warehouseId: string;
  remarks: string;
  alternativeItemIds: string[];
};

export async function getDefaultBomComponents(
  itemId: string,
): Promise<DefaultBomComponent[]> {
  // Source = the product's associated items (ProductComponent), defined on the
  // product itself — not an existing BoM. Rate defaults to each item's cost.
  const comps = await prisma.productComponent.findMany({
    where: { productId: itemId },
    include: { item: { select: { valuationRate: true } } },
    orderBy: { createdAt: "asc" },
  });
  return comps.map((c) => ({
    itemId: c.itemId,
    qty: c.qty,
    rate: Number(c.item.valuationRate),
    warehouseId: "",
    remarks: "",
    alternativeItemIds: [],
  }));
}

export async function getBom(id: string): Promise<BomDetail | null> {
  const b = await prisma.bom.findUnique({
    where: { id },
    include: {
      item: { select: { itemCode: true, itemName: true, stockUom: true } },
      items: {
        include: {
          item: { select: { itemCode: true, itemName: true, operationalType: true } },
          warehouse: { select: { warehouseName: true } },
          alternatives: {
            include: { item: { select: { itemCode: true, itemName: true } } },
          },
        },
      },
      explosionItems: {
        include: { item: { select: { itemCode: true, itemName: true } } },
      },
      // Production history — every work order built from this BOM.
      workOrders: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true, name: true, qty: true, producedQty: true,
          rejectedQty: true, status: true, createdAt: true,
        },
      },
      // Production plans that scheduled this BOM.
      planItems: {
        orderBy: { plan: { createdAt: "desc" } },
        select: {
          qty: true,
          plan: { select: { id: true, name: true, status: true, createdAt: true } },
        },
      },
    },
  });
  if (!b) return null;

  // Material planning runs for this BOM (loose ref — no back-relation on Bom).
  const materialRuns = await prisma.materialPlanRun.findMany({
    where: { bomId: id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true, targetQty: true, buildable: true, anyShortage: true,
      anyNetShortage: true, runBy: true, createdAt: true,
    },
  });

  // Which component items are themselves manufactured (have an approved BOM)?
  const compIds = b.items.map((i) => i.itemId);
  const subBoms = compIds.length
    ? await prisma.bom.findMany({
        where: {
          itemId: { in: compIds },
          status: "SUBMITTED",
          isActive: true,
          approvalStatus: "APPROVED",
        },
        select: { id: true, itemId: true },
      })
    : [];
  const subBomOf = new Map(subBoms.map((s) => [s.itemId, s.id]));

  // Who may approve a BoM — derived live from the Role Access matrix (the
  // Approve rights for Manufacturing), in access-level words.
  const approverLabel = await approverLabelForArea("manufacturing");

  return {
    id: b.id,
    name: b.name,
    itemId: b.itemId,
    itemCode: b.item.itemCode,
    itemName: b.item.itemName,
    quantity: b.quantity,
    approverLabel,
    uom: b.uom,
    version: b.version,
    status: b.status,
    approvalStatus: b.approvalStatus,
    approvedBy: b.approvedBy,
    approvedAt: b.approvedAt ? b.approvedAt.toISOString() : null,
    rejectedReason: b.rejectedReason,
    isDefault: b.isDefault,
    isActive: b.isActive,
    totalCost: Number(b.totalCost),
    effectiveFrom: b.effectiveFrom ? b.effectiveFrom.toISOString() : null,
    effectiveUntil: b.effectiveUntil ? b.effectiveUntil.toISOString() : null,
    remarks: b.remarks,
    items: b.items.map((i) => ({
      id: i.id,
      itemId: i.itemId,
      itemCode: i.item.itemCode,
      itemName: i.item.itemName,
      category: catLabel(i.item.operationalType),
      qty: i.qty,
      uom: i.uom,
      rate: Number(i.rate),
      amount: Number(i.amount),
      warehouseId: i.warehouseId,
      warehouseName: i.warehouse?.warehouseName ?? null,
      remarks: i.remarks,
      alternatives: i.alternatives.map((a) => ({
        itemId: a.itemId,
        itemCode: a.item.itemCode,
        itemName: a.item.itemName,
      })),
      subBomId: subBomOf.get(i.itemId) ?? null,
    })),
    explosionItems: b.explosionItems.map((i) => ({
      id: i.id,
      itemId: i.itemId,
      itemCode: i.item.itemCode,
      itemName: i.item.itemName,
      qty: i.qty,
      rate: Number(i.rate),
      amount: Number(i.amount),
    })),
    workOrders: b.workOrders.map((w) => ({
      id: w.id,
      name: w.name,
      qty: w.qty,
      producedQty: w.producedQty,
      rejectedQty: w.rejectedQty,
      status: w.status,
      createdAt: w.createdAt.toISOString(),
    })),
    productionPlans: b.planItems.map((p) => ({
      id: p.plan.id,
      name: p.plan.name,
      status: p.plan.status,
      qty: p.qty,
      createdAt: p.plan.createdAt.toISOString(),
    })),
    materialPlanRuns: materialRuns.map((r) => ({
      id: r.id,
      targetQty: r.targetQty,
      buildable: r.buildable,
      shortage: r.anyShortage || r.anyNetShortage,
      runBy: r.runBy,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function bomOptions(): Promise<BomOption[]> {
  const rows = await prisma.bom.findMany({
    where: { status: "SUBMITTED", isActive: true },
    orderBy: { name: "asc" },
    include: { item: { select: { itemCode: true, itemName: true } } },
  });
  return rows.map((b) => ({
    id: b.id,
    name: b.name,
    itemCode: b.item.itemCode,
    itemName: b.item.itemName,
    quantity: b.quantity,
  }));
}

export async function createBom(input: BomFormValues) {
  validate(input);
  await assertBomItemsAllowed(input);
  const item = await prisma.item.findUnique({ where: { id: input.itemId } });
  if (!item) throw new Error("Finished item not found");
  const count = await prisma.bom.count({ where: { itemId: input.itemId } });
  const name = `BOM-${item.itemCode}-${String(count + 1).padStart(3, "0")}`;
  const rows = await buildRows(input.items);
  const totalCost = round2(rows.reduce((s, r) => s + r.amount, 0));

  const bom = await prisma.bom.create({
    data: {
      name,
      itemId: input.itemId,
      quantity: Number(input.quantity),
      uom: item.stockUom,
      version: count + 1,
      totalCost,
      effectiveFrom: input.effectiveFrom ? new Date(input.effectiveFrom) : null,
      effectiveUntil: input.effectiveUntil ? new Date(input.effectiveUntil) : null,
      remarks: input.remarks?.trim() || null,
      status: "DRAFT",
      items: { create: buildItemsCreate(rows, input.items) },
    },
  });
  return { id: bom.id, name };
}

export async function updateBom(id: string, input: BomFormValues) {
  validate(input);
  const bom = await prisma.bom.findUnique({ where: { id } });
  if (!bom) throw new Error("BOM not found");
  if (bom.approvalStatus === "PENDING")
    throw new Error("Can't edit while pending approval — reject it first");
  if (bom.status !== "DRAFT")
    throw new Error("Only draft BOMs can be edited — revise to a new version instead");
  const rows = await buildRows(input.items);
  const totalCost = round2(rows.reduce((s, r) => s + r.amount, 0));
  await prisma.$transaction([
    prisma.bomItem.deleteMany({ where: { bomId: id } }),
    prisma.bom.update({
      where: { id },
      data: {
        itemId: input.itemId,
        quantity: Number(input.quantity),
        totalCost,
        effectiveFrom: input.effectiveFrom ? new Date(input.effectiveFrom) : null,
        effectiveUntil: input.effectiveUntil ? new Date(input.effectiveUntil) : null,
        remarks: input.remarks?.trim() || null,
        items: { create: buildItemsCreate(rows, input.items) },
      },
    }),
  ]);
  return { id, name: bom.name };
}

export async function deleteBom(id: string) {
  const bom = await prisma.bom.findUnique({ where: { id } });
  if (!bom) throw new Error("BOM not found");
  if (bom.status !== "DRAFT") throw new Error("Only draft BOMs can be deleted");
  await prisma.bom.delete({ where: { id } });
}

// Draft/Rejected → submit for review (Pending). Stays editable-as-draft until a
// reviewer acts; a BOM Engineer does this.
export async function submitBomForApproval(
  id: string,
  opts?: {
    assigneeUserId?: string | null;
    requestedById?: string | null;
    requestedByName?: string | null;
  },
) {
  const bom = await prisma.bom.findUnique({
    where: { id },
    include: { items: true, item: { select: { itemName: true } } },
  });
  if (!bom) throw new Error("BOM not found");
  if (bom.approvalStatus === "PENDING")
    throw new Error("Already pending approval");
  if (bom.approvalStatus === "APPROVED")
    throw new Error("This BOM is already approved — revise it to change it");
  if (bom.items.length === 0)
    throw new Error("Add at least one component before submitting");
  await prisma.bom.update({
    where: { id },
    data: { approvalStatus: "PENDING", rejectedReason: null },
  });
  await notify({
    area: "manufacturing",
    event: "BOM_SUBMITTED",
    title: "BOM awaiting approval",
    message: `${bom.name} was submitted for approval`,
    severity: "ACTION",
    entityType: "Bom",
    entityId: id,
    href: `/manufacturing/bom/${id}`,
  });
  await createApprovalRequest({
    docType: "Bom",
    docId: id,
    docLabel: bom.name,
    title: bom.item.itemName,
    area: "manufacturing",
    href: `/manufacturing/bom/${id}`,
    requestedById: opts?.requestedById ?? null,
    requestedByName: opts?.requestedByName ?? null,
    assigneeUserId: opts?.assigneeUserId ?? null,
  });
}

// Reviewer approves & releases: explode, cost, activate as the default version,
// and supersede older active versions of the same finished item.
export async function approveBom(
  id: string,
  approver?: string,
  actor?: { id?: string | null; name?: string | null },
) {
  let bomName = "";
  await prisma.$transaction(async (tx) => {
    const bom = await tx.bom.findUnique({ where: { id }, include: { items: true } });
    if (!bom) throw new Error("BOM not found");
    if (bom.approvalStatus !== "PENDING")
      throw new Error("Only BOMs pending approval can be approved");
    bomName = bom.name;

    const acc = new Map<string, { qty: number; rate: number }>();
    await explode(
      tx,
      bom.items.map((i) => ({ itemId: i.itemId, qty: i.qty, rate: Number(i.rate) })),
      1,
      acc,
      new Set([bom.id]),
      0,
    );
    let total = 0;
    const explosionRows = Array.from(acc.entries()).map(([itemId, v]) => {
      const amount = round2(v.qty * v.rate);
      total += amount;
      return { bomId: bom.id, itemId, qty: v.qty, rate: v.rate, amount };
    });

    // This becomes the active default; older active versions step down.
    await tx.bom.updateMany({
      where: { itemId: bom.itemId, id: { not: bom.id }, isActive: true },
      data: { isDefault: false, isActive: false },
    });
    await tx.bomExplosionItem.deleteMany({ where: { bomId: bom.id } });
    if (explosionRows.length)
      await tx.bomExplosionItem.createMany({ data: explosionRows });
    await tx.bom.update({
      where: { id: bom.id },
      data: {
        approvalStatus: "APPROVED",
        status: "SUBMITTED",
        approvedBy: approver ?? null,
        approvedAt: new Date(),
        submittedAt: new Date(),
        totalCost: round2(total),
        isActive: true,
        isDefault: true,
        rejectedReason: null,
      },
    });
    await recordAudit(tx, {
      entity: "Bom",
      entityId: bom.id,
      entityLabel: bom.name,
      action: "APPROVED",
      actor: approver,
    });
  });
  await notify({
    area: "manufacturing",
    event: "BOM_APPROVED",
    title: "BOM approved & released",
    message: `${bomName} is now the active bill of materials`,
    severity: "SUCCESS",
    entityType: "Bom",
    entityId: id,
    href: `/manufacturing/bom/${id}`,
  });
  await resolveApprovalRequest({
    docType: "Bom",
    docId: id,
    status: "APPROVED",
    decidedById: actor?.id ?? null,
    decidedByName: actor?.name ?? approver ?? null,
  });
}

export async function rejectBom(
  id: string,
  reason?: string,
  by?: string,
  actor?: { id?: string | null; name?: string | null },
) {
  const bom = await prisma.bom.findUnique({ where: { id } });
  if (!bom) throw new Error("BOM not found");
  if (bom.approvalStatus !== "PENDING")
    throw new Error("Only BOMs pending approval can be rejected");
  await prisma.$transaction(async (tx) => {
    await tx.bom.update({
      where: { id },
      data: {
        approvalStatus: "REJECTED",
        status: "DRAFT",
        rejectedReason: reason?.trim() || null,
      },
    });
    await recordAudit(tx, {
      entity: "Bom",
      entityId: id,
      entityLabel: bom.name,
      action: "REJECTED",
      actor: by,
      reason,
    });
  });
  await resolveApprovalRequest({
    docType: "Bom",
    docId: id,
    status: "REJECTED",
    decidedById: actor?.id ?? null,
    decidedByName: actor?.name ?? by ?? null,
    note: reason?.trim() || null,
  });
}

// Clone a BOM as a new DRAFT version (version+1) of the same finished item.
export async function reviseBom(id: string): Promise<{ id: string; name: string }> {
  const src = await prisma.bom.findUnique({
    where: { id },
    include: {
      items: { include: { alternatives: true } },
      item: { select: { itemCode: true } },
    },
  });
  if (!src) throw new Error("BOM not found");
  const count = await prisma.bom.count({ where: { itemId: src.itemId } });
  const version = count + 1;
  const name = `BOM-${src.item.itemCode}-${String(version).padStart(3, "0")}`;
  const bom = await prisma.bom.create({
    data: {
      name,
      itemId: src.itemId,
      quantity: src.quantity,
      uom: src.uom,
      version,
      totalCost: src.totalCost,
      status: "DRAFT",
      approvalStatus: "DRAFT",
      effectiveFrom: src.effectiveFrom,
      effectiveUntil: src.effectiveUntil,
      remarks: src.remarks,
      items: {
        create: src.items.map((i) => ({
          itemId: i.itemId,
          qty: i.qty,
          uom: i.uom,
          scrapFactor: 0,
          rate: i.rate,
          amount: i.amount,
          warehouseId: i.warehouseId,
          remarks: i.remarks,
          alternatives: {
            create: i.alternatives.map((a) => ({ itemId: a.itemId })),
          },
        })),
      },
    },
  });
  return { id: bom.id, name };
}

// Bulk-create BOMs from flat CSV rows. Rows are grouped by finished item code;
// each group becomes one BOM. Unknown item codes and per-BOM failures are
// collected and reported rather than aborting the whole batch.
export async function bulkCreateBoms(
  rows: BulkBomRow[],
): Promise<BulkBomResult> {
  // Resolve item codes (case-insensitive) to ids + valuation rates.
  const allItems = await prisma.item.findMany({
    select: { id: true, itemCode: true, valuationRate: true },
  });
  const byCode = new Map(
    allItems.map((i) => [i.itemCode.trim().toLowerCase(), i]),
  );
  const lookup = (code: string) => byCode.get(code.trim().toLowerCase());

  // Group rows by finished item code (preserve first-seen order).
  const groups = new Map<string, BulkBomRow[]>();
  for (const r of rows) {
    const key = r.finishedCode.trim().toLowerCase();
    const list = groups.get(key);
    if (list) list.push(r);
    else groups.set(key, [r]);
  }

  const names: string[] = [];
  const errors: string[] = [];

  for (const [, groupRows] of groups) {
    const finishedCode = groupRows[0].finishedCode.trim();
    const finished = lookup(finishedCode);
    if (!finished) {
      errors.push(`${finishedCode}: finished item code not found`);
      continue;
    }

    const items: BomFormValues["items"] = [];
    let bad = false;
    for (const r of groupRows) {
      const comp = lookup(r.componentCode);
      if (!comp) {
        errors.push(
          `${finishedCode}: component code "${r.componentCode.trim()}" not found`,
        );
        bad = true;
        break;
      }
      items.push({
        itemId: comp.id,
        qty: Number(r.qty),
        rate: r.rate != null ? Number(r.rate) : Number(comp.valuationRate),
      });
    }
    if (bad) continue;

    try {
      const { name } = await createBom({
        itemId: finished.id,
        quantity: Number(groupRows[0].finishedQty),
        remarks: "",
        items,
      });
      names.push(name);
    } catch (e) {
      errors.push(
        `${finishedCode}: ${e instanceof Error ? e.message : "could not create BOM"}`,
      );
    }
  }

  return { created: names.length, names, errors };
}

export async function cancelBom(id: string) {
  const bom = await prisma.bom.findUnique({ where: { id } });
  if (!bom) throw new Error("BOM not found");
  if (bom.status !== "SUBMITTED")
    throw new Error("Only submitted BOMs can be cancelled");
  const openWo = await prisma.workOrder.count({
    where: { bomId: id, status: { in: ["NOT_STARTED", "IN_PROCESS"] } },
  });
  if (openWo > 0)
    throw new Error("Open work orders use this BOM — close them first");

  // Client wants a cancelled BOM gone, not archived. If it was never used in a
  // work order, delete it outright (components & explosion cascade). If finished
  // work orders still reference it, we can't hard-delete without losing that
  // history — fall back to CANCELLED (which the list hides anyway).
  const usedByWo = await prisma.workOrder.count({ where: { bomId: id } });
  if (usedByWo === 0) {
    try {
      // Unlink any production-plan items (nullable ref) first, then delete.
      await prisma.productionPlanItem.updateMany({
        where: { bomId: id },
        data: { bomId: null },
      });
      await prisma.bom.delete({ where: { id } });
      return;
    } catch {
      /* something still references it — archive instead */
    }
  }
  await prisma.bom.update({
    where: { id },
    data: { status: "CANCELLED", isActive: false, isDefault: false },
  });
}
