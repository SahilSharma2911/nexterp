import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import { createWorkOrder } from "@/lib/services/work-order";
import { bomRequirement } from "@/lib/services/material-planning";
import type {
  PlanDetail,
  PlanFormValues,
  PlanListItem,
} from "@/features/production-plans/schema";

const SORTABLE = ["name", "createdAt"] as const;
const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

export type ProductionPlanStats = {
  total: number;
  draft: number;
  released: number; // SUBMITTED
  convertedToWo: number; // has at least one line turned into a work order
};

// Headline KPIs across all production plans (list is paginated).
export async function productionPlanStats(): Promise<ProductionPlanStats> {
  const plans = await prisma.productionPlan.findMany({
    select: { status: true, items: { select: { workOrderId: true } } },
  });
  return {
    total: plans.length,
    draft: plans.filter((p) => p.status === "DRAFT").length,
    released: plans.filter((p) => p.status === "SUBMITTED").length,
    convertedToWo: plans.filter((p) => p.items.some((i) => i.workOrderId)).length,
  };
}

export async function listProductionPlans(
  p: ListParams,
): Promise<ListResponse<PlanListItem>> {
  const where: Prisma.ProductionPlanWhereInput = p.search
    ? { name: { contains: p.search, mode: "insensitive" } }
    : {};
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });
  const [rows, total] = await Promise.all([
    prisma.productionPlan.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: { items: { select: { workOrderId: true } } },
    }),
    prisma.productionPlan.count({ where }),
  ]);
  return {
    rows: rows.map((r) => ({
      id: r.id,
      name: r.name,
      status: r.status,
      lineCount: r.items.length,
      generatedCount: r.items.filter((i) => i.workOrderId).length,
      fromDate: r.fromDate ? r.fromDate.toISOString() : null,
      toDate: r.toDate ? r.toDate.toISOString() : null,
    })),
    total,
    page: p.page,
    limit: p.limit,
  };
}

export async function getProductionPlan(id: string): Promise<PlanDetail | null> {
  const plan = await prisma.productionPlan.findUnique({
    where: { id },
    include: {
      items: {
        include: {
          item: {
            select: { itemCode: true, itemName: true, stockUom: true, valuationRate: true },
          },
          bom: { select: { name: true } },
          workOrder: { select: { name: true } },
        },
      },
    },
  });
  if (!plan) return null;

  // Aggregate material requirements across every line (shared stock, so sum the
  // required and net against available once per material).
  const req = new Map<
    string,
    {
      itemCode: string;
      itemName: string;
      uom: string;
      required: number;
      available: number;
      rate: number;
    }
  >();
  for (const line of plan.items) {
    if (!line.bomId) continue;
    const r = await bomRequirement(line.bomId, line.qty);
    for (const l of r.lines) {
      const cur =
        req.get(l.itemId) ??
        {
          itemCode: l.itemCode,
          itemName: l.itemName,
          uom: l.uom,
          required: 0,
          available: l.available,
          rate: l.shortage > 0 && l.required > 0 ? l.shortageValue / l.shortage : 0,
        };
      cur.required = round6(cur.required + l.required);
      cur.available = l.available; // global availability (same each time)
      req.set(l.itemId, cur);
    }
  }

  let totalShortageValue = 0;
  const requirements = Array.from(req.entries())
    .map(([itemId, v]) => {
      const shortage = Math.max(0, round6(v.required - v.available));
      const shortageValue = round6(shortage * v.rate);
      totalShortageValue += shortageValue;
      return {
        itemId,
        itemCode: v.itemCode,
        itemName: v.itemName,
        uom: v.uom,
        required: v.required,
        available: v.available,
        shortage,
        shortageValue,
      };
    })
    .sort((a, b) => b.shortage - a.shortage);

  return {
    id: plan.id,
    name: plan.name,
    status: plan.status,
    fromDate: plan.fromDate ? plan.fromDate.toISOString() : null,
    toDate: plan.toDate ? plan.toDate.toISOString() : null,
    remarks: plan.remarks,
    items: plan.items.map((i) => ({
      id: i.id,
      itemId: i.itemId,
      itemCode: i.item.itemCode,
      itemName: i.item.itemName,
      bomId: i.bomId,
      bomName: i.bom?.name ?? null,
      qty: i.qty,
      workOrderId: i.workOrderId,
      workOrderName: i.workOrder?.name ?? null,
    })),
    requirements,
    anyShortage: requirements.some((r) => r.shortage > 0),
    totalShortageValue: Math.round(totalShortageValue * 100) / 100,
    generatedCount: plan.items.filter((i) => i.workOrderId).length,
    totalLines: plan.items.length,
  };
}

function toHeader(v: PlanFormValues) {
  return {
    fromDate: v.fromDate ? new Date(v.fromDate) : null,
    toDate: v.toDate ? new Date(v.toDate) : null,
    remarks: v.remarks?.trim() || null,
  };
}

// Fill each line's BOM from the finished item's active approved BOM when the
// caller didn't pick one explicitly.
async function resolveLines(items: PlanFormValues["items"]) {
  const out: { itemId: string; bomId: string | null; qty: number }[] = [];
  for (const l of items) {
    let bomId = l.bomId?.trim() || null;
    if (!bomId) {
      const bom = await prisma.bom.findFirst({
        where: {
          itemId: l.itemId,
          status: "SUBMITTED",
          isActive: true,
          approvalStatus: "APPROVED",
        },
        orderBy: { isDefault: "desc" },
        select: { id: true },
      });
      bomId = bom?.id ?? null;
    }
    out.push({ itemId: l.itemId, bomId, qty: Number(l.qty) });
  }
  return out;
}

// Next PLAN-<year>-NNNN from the highest existing name for the year — robust to
// deleted/cancelled plans (a plain row count would reuse a freed number and
// collide on the unique name).
async function nextPlanName(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `PLAN-${year}-`;
  const last = await prisma.productionPlan.findFirst({
    where: { name: { startsWith: prefix } },
    orderBy: { name: "desc" },
    select: { name: true },
  });
  const seq = last ? parseInt(last.name.slice(prefix.length), 10) || 0 : 0;
  return `${prefix}${String(seq + 1).padStart(4, "0")}`;
}

// "Proceed to production" from a material-plan run: start a Production Plan for
// the planned finished item + target qty, so the sufficient-stock branch of the
// planning flow has a one-click path to production (mirrors Raise-Requisition).
export async function createProductionPlanFromRun(runId: string) {
  const run = await prisma.materialPlanRun.findUnique({ where: { id: runId } });
  if (!run) throw new Error("Plan run not found");
  const bom = await prisma.bom.findUnique({
    where: { id: run.bomId },
    select: { itemId: true },
  });
  if (!bom) throw new Error("BOM not found for this plan");
  return createProductionPlan({
    fromDate: null,
    toDate: null,
    remarks: `From material plan for ${run.bomName} (${run.finishedItemCode})`,
    items: [{ itemId: bom.itemId, bomId: run.bomId, qty: run.targetQty }],
  });
}

export async function createProductionPlan(values: PlanFormValues) {
  if (!values.items.length) throw new Error("Add at least one line");
  const header = toHeader(values);
  const items = await resolveLines(values.items);
  // Retry a few times in case two plans are created at the same instant.
  for (let attempt = 0; ; attempt++) {
    try {
      const plan = await prisma.productionPlan.create({
        data: { name: await nextPlanName(), ...header, items: { create: items } },
      });
      return { id: plan.id, name: plan.name };
    } catch (e) {
      if (
        attempt < 4 &&
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002"
      )
        continue;
      throw e;
    }
  }
}

export async function updateProductionPlan(id: string, values: PlanFormValues) {
  const plan = await prisma.productionPlan.findUnique({ where: { id } });
  if (!plan) throw new Error("Plan not found");
  if (plan.status !== "DRAFT")
    throw new Error("Only draft plans can be edited");
  const header = toHeader(values);
  const items = await resolveLines(values.items);
  await prisma.$transaction([
    prisma.productionPlanItem.deleteMany({ where: { planId: id } }),
    prisma.productionPlan.update({
      where: { id },
      data: { ...header, items: { create: items } },
    }),
  ]);
  return { id, name: plan.name };
}

export async function deleteProductionPlan(id: string) {
  const plan = await prisma.productionPlan.findUnique({ where: { id } });
  if (!plan) throw new Error("Plan not found");
  if (plan.status !== "DRAFT")
    throw new Error("Only draft plans can be deleted");
  await prisma.productionPlan.delete({ where: { id } });
}

export async function cancelProductionPlan(id: string) {
  const plan = await prisma.productionPlan.findUnique({ where: { id } });
  if (!plan) throw new Error("Plan not found");
  await prisma.productionPlan.update({
    where: { id },
    data: { status: "CANCELLED" },
  });
}

// Generate a Work Order per line that has a BOM and no WO yet.
export async function generateWorkOrders(
  id: string,
): Promise<{ created: number; errors: string[] }> {
  const plan = await prisma.productionPlan.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!plan) throw new Error("Plan not found");
  if (plan.status === "CANCELLED")
    throw new Error("This plan is cancelled");

  // Work Orders build only from a Production store (a WIP warehouse). Resolve a
  // default one for the generated orders — materials are granted into it before
  // the build. If none exists, generation can't proceed.
  const productionStore = await prisma.warehouse.findFirst({
    where: {
      disabled: false,
      warehouseType: { in: ["Work In Progress", "WIP"] },
    },
    orderBy: { warehouseName: "asc" },
    select: { id: true },
  });
  if (!productionStore)
    throw new Error(
      "No production store found — create a warehouse with type 'Work In Progress' before generating work orders.",
    );

  let created = 0;
  const errors: string[] = [];
  for (const line of plan.items) {
    if (line.workOrderId) continue;
    if (!line.bomId) {
      errors.push("A line has no BOM — set one first.");
      continue;
    }
    try {
      const wo = await createWorkOrder({
        bomId: line.bomId,
        qty: line.qty,
        sourceWarehouseId: productionStore.id,
        useMultiLevelBom: true,
      });
      await prisma.productionPlanItem.update({
        where: { id: line.id },
        data: { workOrderId: wo.id },
      });
      created++;
    } catch (e) {
      errors.push(e instanceof Error ? e.message : "Work order failed");
    }
  }
  if (created > 0 && plan.status === "DRAFT") {
    await prisma.productionPlan.update({
      where: { id },
      data: { status: "SUBMITTED" },
    });
  }
  return { created, errors };
}
