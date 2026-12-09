import type { Prisma, WarrantyComponent } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import {
  evaluateEligibilityReport,
  type EligibilityCheck as CheckItem,
} from "@/lib/services/warranty-eligibility";
import { faultCodeByCode } from "@/lib/services/fault-codes";
import type {
  RunEligibilityValues,
  EligibilityCheckRow,
  EligibilityRunResult,
} from "@/modules/dms/eligibility/schema";

async function nextName(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.eligibilityCheck.count();
  return `ELC-${year}-${String(count + 1).padStart(5, "0")}`;
}

function mapResult(
  report: { eligible: boolean; preQualified: boolean; checks: CheckItem[] },
  hasCoverage: boolean,
): "ELIGIBLE" | "ELIGIBLE_REVIEW" | "CONDITIONAL" | "NOT_ELIGIBLE" | "INSUFFICIENT" {
  if (!hasCoverage) return "NOT_ELIGIBLE";
  if (!report.eligible) return "NOT_ELIGIBLE";
  const warnings = report.checks.filter((c) => c.status === "warn").length;
  if (report.preQualified) return "ELIGIBLE_REVIEW";
  if (warnings >= 3) return "INSUFFICIENT";
  if (warnings > 0) return "ELIGIBLE_REVIEW";
  return "ELIGIBLE";
}

// Evaluate a vehicle/component against its coverage, persist the decision and
// the per-check breakdown (so the result and the data used are preserved).
export async function runAndSaveEligibility(
  v: RunEligibilityValues,
): Promise<EligibilityRunResult> {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: v.vehicleId },
    select: { id: true, vin: true, model: true, batterySoH: true },
  });
  if (!vehicle) throw new Error("Vehicle not found");

  const component = v.component as WarrantyComponent;
  const cover = await prisma.warranty.findFirst({
    where: { vehicleId: v.vehicleId, component },
    orderBy: { startDate: "desc" },
  });

  // Enrich with the fault-code master (advisory context).
  const fc = v.faultCode ? await faultCodeByCode(v.faultCode) : null;

  let report;
  if (!cover) {
    report = {
      eligible: false,
      preQualified: false,
      note: `No ${component} coverage registered for this vehicle.`,
      checks: [
        {
          key: "coverage",
          label: "Component coverage",
          status: "fail" as const,
          detail: `No ${component} warranty on record.`,
        },
      ],
    };
  } else {
    report = evaluateEligibilityReport({
      component,
      startDate: cover.startDate,
      months: cover.months,
      kmLimit: cover.kmLimit,
      soHThreshold: cover.soHThreshold,
      status: cover.status,
      vehicleSoH: v.batterySoH ?? vehicle.batterySoH,
      odometerKm: v.odometerKm ?? null,
      faultCode: v.faultCode ?? null,
    });
  }

  const result = mapResult(report, !!cover);
  const items = {
    note: report.note,
    preQualified: report.preQualified,
    checks: report.checks,
    faultCode: fc
      ? { code: fc.code, description: fc.description, oemResponsible: fc.oemResponsible }
      : null,
  };

  const name = await nextName();
  const saved = await prisma.eligibilityCheck.create({
    data: {
      name,
      vehicleId: v.vehicleId,
      warrantyId: cover?.id ?? null,
      component,
      faultCode: v.faultCode?.trim().toUpperCase() || null,
      odometer: v.odometerKm ?? null,
      batterySoH: v.batterySoH ?? vehicle.batterySoH,
      result,
      items: items as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    id: saved.id,
    name,
    result,
    note: report.note,
    checks: report.checks,
    vin: vehicle.vin,
    model: vehicle.model,
  };
}

type Row = Prisma.EligibilityCheckGetPayload<{
  include: { vehicle: { select: { vin: true; model: true } } };
}>;

export async function listEligibilityChecks(
  p: ListParams,
): Promise<ListResponse<EligibilityCheckRow>> {
  const where: Prisma.EligibilityCheckWhereInput = p.search
    ? {
        OR: [
          { name: { contains: p.search, mode: "insensitive" } },
          { vehicle: { vin: { contains: p.search, mode: "insensitive" } } },
        ],
      }
    : {};
  const orderBy = parseSort(p.sort, ["name", "createdAt"], {
    createdAt: "desc",
  });
  const [rows, total] = await Promise.all([
    prisma.eligibilityCheck.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: { vehicle: { select: { vin: true, model: true } } },
    }),
    prisma.eligibilityCheck.count({ where }),
  ]);
  return {
    rows: rows.map((r: Row) => ({
      id: r.id,
      name: r.name,
      vin: r.vehicle.vin,
      model: r.vehicle.model,
      component: r.component,
      faultCode: r.faultCode,
      result: r.result,
      createdAt: r.createdAt.toISOString(),
    })),
    total,
    page: p.page,
    limit: p.limit,
  };
}
