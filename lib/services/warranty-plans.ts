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

// Plan + how it's being used: registrations issued under it, vehicles covered,
// claims traced back through those registrations, and a 6-month trend. Powers
// the plan detail page.
export type WarrantyPlanDetail = WarrantyPlan & {
  usage: {
    registrations: number;
    active: number;
    voided: number;
    vehicles: number;
    thisMonth: number;
    coverages: number; // component coverages activated under this plan
    claims: number; // claims on coverages from this plan's registrations
    claimValue: number;
    trend: { name: string; value: number }[]; // registrations/month, 6mo
    topModels: { name: string; value: number }[];
    recent: {
      id: string;
      certNo: string;
      vehicle: string;
      model: string;
      customerName: string | null;
      deliveryDate: string;
      status: string;
    }[];
  };
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export async function getWarrantyPlanDetail(
  id: string,
): Promise<WarrantyPlanDetail | null> {
  const plan = await prisma.warrantyPlan.findUnique({
    where: { id },
    include: { coverages: true },
  });
  if (!plan) return null;

  const regs = await prisma.warrantyRegistration.findMany({
    where: { planId: id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      certNo: true,
      status: true,
      deliveryDate: true,
      createdAt: true,
      customerName: true,
      vehicleId: true,
      vehicle: { select: { vin: true, model: true } },
      _count: { select: { coverages: true } },
    },
  });

  const regIds = regs.map((r) => r.id);
  const [claimAgg, coverageCount] = await Promise.all([
    regIds.length
      ? prisma.warrantyClaim.findMany({
          where: { warranty: { registrationId: { in: regIds } } },
          select: { claimAmount: true },
        })
      : Promise.resolve([]),
    // No registrations → no coverages. (Can't pass a bogus "-" to a uuid `in`
    // filter: Postgres rejects it as invalid uuid syntax.)
    regIds.length
      ? prisma.warranty.count({ where: { registrationId: { in: regIds } } })
      : Promise.resolve(0),
  ]);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const buckets: { key: string; name: string; value: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({ key: `${d.getFullYear()}-${d.getMonth()}`, name: MONTHS[d.getMonth()], value: 0 });
  }
  const bucketOf = new Map(buckets.map((b, i) => [b.key, i]));
  const modelAgg = new Map<string, number>();
  for (const r of regs) {
    const k = `${r.createdAt.getFullYear()}-${r.createdAt.getMonth()}`;
    const bi = bucketOf.get(k);
    if (bi != null) buckets[bi].value += 1;
    const m = r.vehicle.model || "—";
    modelAgg.set(m, (modelAgg.get(m) ?? 0) + 1);
  }

  return {
    ...toPlan(plan, true),
    usage: {
      registrations: regs.length,
      active: regs.filter((r) => r.status === "ACTIVE").length,
      voided: regs.filter((r) => r.status === "VOID").length,
      vehicles: new Set(regs.map((r) => r.vehicleId)).size,
      thisMonth: regs.filter((r) => r.createdAt >= monthStart).length,
      coverages: coverageCount,
      claims: claimAgg.length,
      claimValue: Math.round(claimAgg.reduce((s, c) => s + Number(c.claimAmount), 0)),
      trend: buckets.map((b) => ({ name: b.name, value: b.value })),
      topModels: [...modelAgg.entries()]
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6),
      recent: regs.slice(0, 8).map((r) => ({
        id: r.id,
        certNo: r.certNo,
        vehicle: r.vehicle.vin,
        model: r.vehicle.model,
        customerName: r.customerName,
        deliveryDate: r.deliveryDate.toISOString(),
        status: r.status,
      })),
    },
  };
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
