import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import { recordAudit } from "@/lib/services/audit-log";
import type {
  BomDetail,
  BomFormValues,
  BomListItem,
  BomOption,
} from "@/features/bom/schema";
import type { BulkBomRow, BulkBomResult } from "@/features/bom/bulk-schema";

const SORTABLE = ["name", "quantity", "totalCost", "createdAt"] as const;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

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
    const rate = i.rate != null ? i.rate : Number(c?.valuationRate ?? 0);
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
    scrapFactor: Math.max(0, (items[i]?.scrapPct ?? 0) / 100),
    rate: r.rate,
    amount: r.amount,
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
      const factor = need / (childBom.quantity || 1);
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
    ...(p.search ? { name: { contains: p.search, mode: "insensitive" } } : {}),
    ...(filters.status ? { status: filters.status as never } : {}),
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

export async function getBom(id: string): Promise<BomDetail | null> {
  const b = await prisma.bom.findUnique({
    where: { id },
    include: {
      item: { select: { itemCode: true, itemName: true, stockUom: true } },
      items: {
        include: {
          item: { select: { itemCode: true, itemName: true } },
          alternatives: {
            include: { item: { select: { itemCode: true, itemName: true } } },
          },
        },
      },
      explosionItems: {
        include: { item: { select: { itemCode: true, itemName: true } } },
      },
    },
  });
  if (!b) return null;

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

  return {
    id: b.id,
    name: b.name,
    itemId: b.itemId,
    itemCode: b.item.itemCode,
    itemName: b.item.itemName,
    quantity: b.quantity,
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
    remarks: b.remarks,
    items: b.items.map((i) => ({
      id: i.id,
      itemId: i.itemId,
      itemCode: i.item.itemCode,
      itemName: i.item.itemName,
      qty: i.qty,
      uom: i.uom,
      scrapPct: Math.round((i.scrapFactor ?? 0) * 100 * 1e6) / 1e6,
      rate: Number(i.rate),
      amount: Number(i.amount),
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

  const bom = await prisma.bom.create({
    data: {
      name,
      itemId: input.itemId,
      quantity: Number(input.quantity),
      uom: item.stockUom,
      version: count + 1,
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
  await prisma.$transaction([
    prisma.bomItem.deleteMany({ where: { bomId: id } }),
    prisma.bom.update({
      where: { id },
      data: {
        itemId: input.itemId,
        quantity: Number(input.quantity),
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
export async function submitBomForApproval(id: string) {
  const bom = await prisma.bom.findUnique({ where: { id }, include: { items: true } });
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
}

// Reviewer approves & releases: explode, cost, activate as the default version,
// and supersede older active versions of the same finished item.
export async function approveBom(id: string, approver?: string) {
  await prisma.$transaction(async (tx) => {
    const bom = await tx.bom.findUnique({ where: { id }, include: { items: true } });
    if (!bom) throw new Error("BOM not found");
    if (bom.approvalStatus !== "PENDING")
      throw new Error("Only BOMs pending approval can be approved");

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
}

export async function rejectBom(id: string, reason?: string, by?: string) {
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
      status: "DRAFT",
      approvalStatus: "DRAFT",
      remarks: src.remarks,
      items: {
        create: src.items.map((i) => ({
          itemId: i.itemId,
          qty: i.qty,
          uom: i.uom,
          rate: i.rate,
          amount: i.amount,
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
  await prisma.bom.update({
    where: { id },
    data: { status: "CANCELLED", isActive: false, isDefault: false },
  });
}
