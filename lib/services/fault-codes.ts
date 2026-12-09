import type { Prisma, WarrantyComponent } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  FaultCode,
  FaultCodeFormValues,
  FaultSeverity,
} from "@/modules/dms/fault-codes/schema";

const SORTABLE = ["code", "severity", "active", "createdAt"] as const;

type Row = Prisma.FaultCodeGetPayload<object>;

function toFaultCode(r: Row): FaultCode {
  return {
    id: r.id,
    code: r.code,
    description: r.description,
    component: r.component,
    category: r.category,
    severity: r.severity as FaultSeverity,
    coverageCategory: r.coverageCategory,
    applicableModels: r.applicableModels,
    oemResponsible: r.oemResponsible,
    eligibilityNote: r.eligibilityNote,
    active: r.active,
    createdAt: r.createdAt.toISOString(),
  };
}

function toData(v: FaultCodeFormValues) {
  return {
    code: v.code.trim().toUpperCase(),
    description: v.description.trim(),
    component: (v.component || null) as WarrantyComponent | null,
    category: v.category?.trim() || null,
    severity: v.severity,
    coverageCategory: v.coverageCategory?.trim() || null,
    applicableModels: (v.applicableModels ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    oemResponsible: v.oemResponsible,
    eligibilityNote: v.eligibilityNote?.trim() || null,
    active: v.active,
  };
}

export async function listFaultCodes(
  p: ListParams,
): Promise<ListResponse<FaultCode>> {
  const where: Prisma.FaultCodeWhereInput = p.search
    ? {
        OR: [
          { code: { contains: p.search, mode: "insensitive" } },
          { description: { contains: p.search, mode: "insensitive" } },
        ],
      }
    : {};
  const orderBy = parseSort(p.sort, SORTABLE, { code: "asc" });
  const [rows, total] = await Promise.all([
    prisma.faultCode.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
    }),
    prisma.faultCode.count({ where }),
  ]);
  return { rows: rows.map(toFaultCode), total, page: p.page, limit: p.limit };
}

export async function getFaultCode(id: string): Promise<FaultCode | null> {
  const r = await prisma.faultCode.findUnique({ where: { id } });
  return r ? toFaultCode(r) : null;
}

// Lookup by code — used by the eligibility engine.
export async function faultCodeByCode(code: string): Promise<FaultCode | null> {
  const r = await prisma.faultCode.findUnique({
    where: { code: code.trim().toUpperCase() },
  });
  return r ? toFaultCode(r) : null;
}

export async function createFaultCode(
  v: FaultCodeFormValues,
): Promise<FaultCode> {
  const data = toData(v);
  const dupe = await prisma.faultCode.findUnique({ where: { code: data.code } });
  if (dupe) throw new Error(`Fault code "${data.code}" already exists`);
  const r = await prisma.faultCode.create({ data });
  return toFaultCode(r);
}

export async function updateFaultCode(
  id: string,
  v: FaultCodeFormValues,
): Promise<FaultCode> {
  const existing = await prisma.faultCode.findUnique({ where: { id } });
  if (!existing) throw new Error("Fault code not found");
  const data = toData(v);
  if (data.code !== existing.code) {
    const dupe = await prisma.faultCode.findUnique({ where: { code: data.code } });
    if (dupe) throw new Error(`Fault code "${data.code}" already exists`);
  }
  const r = await prisma.faultCode.update({ where: { id }, data });
  return toFaultCode(r);
}

export async function deleteFaultCode(id: string) {
  await prisma.faultCode.delete({ where: { id } });
}
