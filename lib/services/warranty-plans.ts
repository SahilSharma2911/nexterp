import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  WarrantyPlan,
  WarrantyPlanCoverage,
  WarrantyPlanFormValues,
} from "@/modules/dms/warranty-plans/schema";

const SORTABLE = ["code", "name", "active", "createdAt"] as const;

type Row = Prisma.WarrantyPlanGetPayload<{ include: { coverages: true } }>;

function toCoverage(c: Row["coverages"][number]): WarrantyPlanCoverage {
  return {
    id: c.id,
    component: c.component,
    months: c.months,
    kmLimit: c.kmLimit,
    soHThreshold: c.soHThreshold,
    claimablePct: c.claimablePct,
    transferable: c.transferable,
    notes: c.notes,
  };
}

function toPlan(r: Row, withCoverages = false): WarrantyPlan {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    active: r.active,
    coverageCount: r.coverages.length,
    coverages: withCoverages ? r.coverages.map(toCoverage) : undefined,
    createdAt: r.createdAt.toISOString(),
  };
}

function coverageCreate(values: WarrantyPlanFormValues) {
  return values.coverages.map((c) => ({
    component: c.component,
    months: c.months,
    kmLimit: c.kmLimit ?? null,
    soHThreshold: c.soHThreshold ?? null,
    claimablePct: c.claimablePct,
    transferable: c.transferable,
    notes: c.notes?.trim() || null,
  }));
}

export async function listWarrantyPlans(
  p: ListParams,
  filters: { active?: string } = {},
): Promise<ListResponse<WarrantyPlan>> {
  const where: Prisma.WarrantyPlanWhereInput = {};
  if (filters.active === "active") where.active = true;
  else if (filters.active === "inactive") where.active = false;
  if (p.search)
    where.OR = [
      { code: { contains: p.search, mode: "insensitive" } },
      { name: { contains: p.search, mode: "insensitive" } },
    ];
  const orderBy = parseSort(p.sort, SORTABLE, { code: "asc" });

  const [rows, total] = await Promise.all([
    prisma.warrantyPlan.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: { coverages: true },
    }),
    prisma.warrantyPlan.count({ where }),
  ]);
  return {
    rows: rows.map((r) => toPlan(r, true)),
    total,
    page: p.page,
    limit: p.limit,
  };
}

export async function getWarrantyPlan(id: string): Promise<WarrantyPlan | null> {
  const r = await prisma.warrantyPlan.findUnique({
    where: { id },
    include: { coverages: true },
  });
  return r ? toPlan(r, true) : null;
}

export async function warrantyPlanOptions() {
  const rows = await prisma.warrantyPlan.findMany({
    where: { active: true },
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true },
  });
  return rows;
}

export async function createWarrantyPlan(
  values: WarrantyPlanFormValues,
): Promise<WarrantyPlan> {
  const code = values.code.trim();
  const dupe = await prisma.warrantyPlan.findUnique({ where: { code } });
  if (dupe) throw new Error(`A plan with code "${code}" already exists`);
  const r = await prisma.warrantyPlan.create({
    data: {
      code,
      name: values.name.trim(),
      description: values.description?.trim() || null,
      active: values.active,
      coverages: { create: coverageCreate(values) },
    },
    include: { coverages: true },
  });
  return toPlan(r, true);
}

export async function updateWarrantyPlan(
  id: string,
  values: WarrantyPlanFormValues,
): Promise<WarrantyPlan> {
  const existing = await prisma.warrantyPlan.findUnique({ where: { id } });
  if (!existing) throw new Error("Plan not found");
  const code = values.code.trim();
  if (code !== existing.code) {
    const dupe = await prisma.warrantyPlan.findUnique({ where: { code } });
    if (dupe) throw new Error(`A plan with code "${code}" already exists`);
  }
  const r = await prisma.$transaction(async (tx) => {
    await tx.warrantyPlanCoverage.deleteMany({ where: { planId: id } });
    return tx.warrantyPlan.update({
      where: { id },
      data: {
        code,
        name: values.name.trim(),
        description: values.description?.trim() || null,
        active: values.active,
        coverages: { create: coverageCreate(values) },
      },
      include: { coverages: true },
    });
  });
  return toPlan(r, true);
}

export async function deleteWarrantyPlan(id: string) {
  await prisma.warrantyPlan.delete({ where: { id } });
}
