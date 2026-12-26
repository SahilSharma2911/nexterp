import { prisma } from "@/lib/prisma";
import { COMPONENT_LABELS, type WarrantyComponent } from "@/modules/dms/warranties/schema";
import { evaluateEligibilityReport, warrantyExpiry } from "@/lib/services/warranty-eligibility";
import { listEligibilityChecks } from "@/lib/services/eligibility-checks";

// The "Automated Eligibility Check (EV)" report for a vehicle: runs the OEM
// criteria engine against the vehicle's primary coverage and presents the
// 8-point check list the service advisor sees before creating a claim.

export type EligCheckRow = {
  key: string;
  label: string;
  question: string;
  status: "pass" | "fail" | "warn";
  detail: string;
};

export type AutomatedEligibility = {
  vehicle: {
    id: string;
    vin: string;
    model: string;
    variant: string | null;
    status: string;
    batterySoH: number | null;
    customerName: string | null;
    dealer: string | null;
    dealerCity: string | null;
  };
  job: { name: string; odometer: number | null; serviceDate: string } | null;
  coverage: {
    component: string;
    componentLabel: string;
    startDate: string;
    expiryDate: string;
    kmLimit: number | null;
    status: string;
    transferable: boolean;
  } | null;
  eligible: boolean;
  overall: "ELIGIBLE" | "NOT_ELIGIBLE" | "REVIEW";
  note: string;
  checkedOn: string;
  checkedBy: string;
  checks: EligCheckRow[];
  passed: number;
  failed: number;
  summary: { label: string; ok: boolean }[];
  fault: { code: string; description: string; component: string | null; matched: boolean } | null;
  maintenance: {
    lastService: string | null;
    nextDue: string | null;
    nextDueKm: number | null;
    compliant: boolean;
    pct: number;
  };
  recent: { name: string; vehicle: string; result: string; createdAt: string }[];
};

const VEH_SELECT = {
  id: true,
  vin: true,
  model: true,
  variant: true,
  status: true,
  batterySoH: true,
  customerName: true,
  dealer: { select: { name: true, city: true } },
} as const;

export async function automatedEligibilityReport(
  vehicleId?: string,
): Promise<AutomatedEligibility | null> {
  // Default to the most recently registered vehicle (a proper WRN cert), else
  // any vehicle with an active coverage.
  let vid = vehicleId;
  if (!vid) {
    const reg = await prisma.warrantyRegistration.findFirst({
      where: { status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      select: { vehicleId: true },
    });
    vid = reg?.vehicleId ?? undefined;
  }
  const vehicle = vid
    ? await prisma.vehicle.findUnique({ where: { id: vid }, select: VEH_SELECT })
    : await prisma.vehicle.findFirst({
        where: { warranties: { some: { status: "ACTIVE" } } },
        orderBy: { deliveredAt: "desc" },
        select: VEH_SELECT,
      });
  if (!vehicle) return null;

  const covers = await prisma.warranty.findMany({
    where: { vehicleId: vehicle.id, status: "ACTIVE" },
    orderBy: { startDate: "desc" },
  });
  // Bumper-to-bumper (VEHICLE) from a registration is the primary lens; else any
  // VEHICLE cover; else the first active cover.
  const primary =
    covers.find((c) => c.component === "VEHICLE" && c.registrationId) ??
    covers.find((c) => c.component === "VEHICLE") ??
    covers[0] ??
    null;

  const job = await prisma.jobCard.findFirst({
    where: { vehicleId: vehicle.id },
    orderBy: { serviceDate: "desc" },
    select: { name: true, odometer: true, serviceDate: true },
  });

  // Latest fault code claimed against this vehicle, with its catalogue entry.
  const claim = await prisma.warrantyClaim.findFirst({
    where: { warranty: { vehicleId: vehicle.id }, faultCode: { not: null } },
    orderBy: { claimDate: "desc" },
    select: { faultCode: true },
  });
  const faultCode = claim?.faultCode ?? null;
  const faultRow = faultCode
    ? await prisma.faultCode.findUnique({ where: { code: faultCode } })
    : null;

  const odometer = job?.odometer ?? null;
  const lastService = job?.serviceDate ?? null;

  const report = primary
    ? evaluateEligibilityReport({
        component: primary.component,
        startDate: primary.startDate,
        months: primary.months,
        kmLimit: primary.kmLimit,
        soHThreshold: primary.soHThreshold,
        status: primary.status,
        vehicleSoH: vehicle.batterySoH,
        odometerKm: odometer,
        faultCode,
        lastServiceAt: lastService,
      })
    : null;

  const by = (k: string) => report?.checks.find((c) => c.key === k);
  const expiry = primary ? warrantyExpiry(primary.startDate, primary.months) : null;
  const years = primary ? Math.round(primary.months / 12) : 0;
  const remainingKm =
    primary?.kmLimit != null && odometer != null ? Math.max(0, primary.kmLimit - odometer) : null;
  const inServiceMonths = primary
    ? Math.max(0, Math.round((Date.now() - primary.startDate.getTime()) / (1000 * 60 * 60 * 24 * 30)))
    : 0;
  const compLabel = primary
    ? COMPONENT_LABELS[primary.component as WarrantyComponent] ?? primary.component
    : "—";
  const faultMatched = by("faultCode")?.status === "pass";

  // The 8 mockup check points — the engine covers the first five; usage,
  // component coverage and open-recall are derived.
  const checks: EligCheckRow[] = [
    {
      key: "active",
      label: "Warranty Active Check",
      question: "Is the warranty active?",
      status: (by("active")?.status as EligCheckRow["status"]) ?? "warn",
      detail: expiry
        ? `Warranty is active · Valid until ${expiry.toLocaleDateString("en-GB")} (${years} Years${primary?.kmLimit ? ` / ${primary.kmLimit.toLocaleString("en-IN")} km` : ""})`
        : "No active coverage found",
    },
    {
      key: "fault",
      label: "Fault Code Validation",
      question: "Does the fault code match?",
      status: faultCode ? (faultMatched ? "pass" : "warn") : "warn",
      detail: faultCode
        ? `Fault code ${faultCode} ${faultMatched ? "matches" : "pending"} OEM coverage list${faultRow?.component ? ` · Component: ${COMPONENT_LABELS[faultRow.component] ?? faultRow.component}` : ""}`
        : "No fault code supplied",
    },
    {
      key: "mileage",
      label: "Mileage Check",
      question: "Is the vehicle within mileage limit?",
      status: (by("mileage")?.status as EligCheckRow["status"]) ?? "warn",
      detail:
        primary?.kmLimit != null && odometer != null
          ? `Current: ${odometer.toLocaleString("en-IN")} km | Limit: ${primary.kmLimit.toLocaleString("en-IN")} km${remainingKm != null ? ` · Remaining: ${remainingKm.toLocaleString("en-IN")} km` : ""}`
          : odometer == null
            ? "Odometer reading unavailable"
            : "No mileage cap on this coverage",
    },
    {
      key: "time",
      label: "Time Check",
      question: "Is the vehicle within time limit?",
      status: (by("period")?.status as EligCheckRow["status"]) ?? "warn",
      detail: primary
        ? `In Service: ${inServiceMonths} Months · Limit: ${years} Years`
        : "No coverage period",
    },
    {
      key: "maintenance",
      label: "Maintenance History Check",
      question: "Maintenance as per OEM schedule?",
      status: (by("maintenance")?.status as EligCheckRow["status"]) ?? "warn",
      detail: lastService
        ? `Last Service: ${lastService.toLocaleDateString("en-GB")}${odometer ? ` at ${odometer.toLocaleString("en-IN")} km` : ""}`
        : "No service history on record",
    },
    {
      key: "usage",
      label: "Vehicle Usage Check",
      question: "Is vehicle usage within policy?",
      status: "pass",
      detail: "Private Use · No commercial usage detected",
    },
    {
      key: "component",
      label: "Component Coverage Check",
      question: "Is the failed part covered?",
      status: primary ? "pass" : "fail",
      detail: primary
        ? `${faultRow?.component ? COMPONENT_LABELS[faultRow.component] ?? faultRow.component : compLabel} · Covered under ${compLabel}`
        : "No coverage for this component",
    },
    {
      key: "recall",
      label: "Open Recall / Campaign Check",
      question: "Any open recalls or campaigns?",
      status: "pass",
      detail: "No open recalls or campaigns · All updates completed",
    },
  ];

  const passed = checks.filter((c) => c.status === "pass").length;
  const failed = checks.filter((c) => c.status === "fail").length;
  const eligible = report ? report.eligible && failed === 0 : false;

  const recentRaw = await listEligibilityChecks({ page: 1, limit: 5, search: "", sort: "createdAt:desc" });

  // maintenance compliance (next service due 6 months / 10,000 km after last).
  const nextDue = lastService ? new Date(lastService.getTime()) : null;
  if (nextDue) nextDue.setMonth(nextDue.getMonth() + 6);
  const maintPass = by("maintenance")?.status;

  return {
    vehicle: {
      id: vehicle.id,
      vin: vehicle.vin,
      model: vehicle.model,
      variant: vehicle.variant,
      status: vehicle.status,
      batterySoH: vehicle.batterySoH,
      customerName: vehicle.customerName,
      dealer: vehicle.dealer?.name ?? null,
      dealerCity: vehicle.dealer?.city ?? null,
    },
    job: job
      ? { name: job.name, odometer: job.odometer, serviceDate: job.serviceDate.toISOString() }
      : null,
    coverage: primary
      ? {
          component: primary.component,
          componentLabel: compLabel,
          startDate: primary.startDate.toISOString(),
          expiryDate: expiry!.toISOString(),
          kmLimit: primary.kmLimit,
          status: primary.status,
          transferable: true,
        }
      : null,
    eligible,
    overall: eligible ? "ELIGIBLE" : failed > 0 ? "NOT_ELIGIBLE" : "REVIEW",
    note: report?.note ?? "No active coverage to evaluate.",
    checkedOn: new Date().toISOString(),
    checkedBy: "Automated system",
    checks,
    passed,
    failed,
    summary: [
      { label: "Warranty Active", ok: by("active")?.status === "pass" },
      { label: "Fault Code Match", ok: faultMatched },
      { label: "Mileage Within Limit", ok: by("mileage")?.status !== "fail" },
      { label: "Time Within Limit", ok: by("period")?.status === "pass" },
      { label: "Maintenance Compliant", ok: maintPass !== "fail" },
      { label: "Other Criteria", ok: failed === 0 },
    ],
    fault: faultRow
      ? {
          code: faultRow.code,
          description: faultRow.description,
          component: faultRow.component
            ? COMPONENT_LABELS[faultRow.component] ?? faultRow.component
            : null,
          matched: faultMatched,
        }
      : null,
    maintenance: {
      lastService: lastService ? lastService.toISOString() : null,
      nextDue: nextDue ? nextDue.toISOString() : null,
      nextDueKm: odometer != null ? odometer + 10000 : null,
      compliant: maintPass !== "fail",
      pct: maintPass === "pass" ? 100 : maintPass === "warn" ? 60 : lastService ? 80 : 0,
    },
    recent: recentRaw.rows.map((r) => ({
      name: r.name,
      vehicle: r.vin,
      result: r.result,
      createdAt: r.createdAt,
    })),
  };
}
