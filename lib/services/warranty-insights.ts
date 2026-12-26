import { prisma } from "@/lib/prisma";
import { COMPONENT_LABELS } from "@/modules/dms/warranties/schema";
import type { WarrantyInsights } from "@/modules/dms/warranties/schema";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const NOMINAL_BATTERY_CLAIM = 150_000; // fallback liability per at-risk battery

// EV-specific warranty analytics: claim frequency by model/dealer, rejection
// rate, top fault codes, cost forecast, and a battery-SoH fleet liability view.
export async function warrantyInsights(): Promise<WarrantyInsights> {
  const [claims, batteryWarranties, batteryClaims, fleet, oemRows, faultCatalog] = await Promise.all([
    prisma.warrantyClaim.findMany({
      select: {
        status: true,
        faultCode: true,
        rootCause: true,
        claimAmount: true,
        approvedAmount: true,
        claimDate: true,
        warranty: {
          select: {
            component: true,
            vehicle: { select: { model: true, dealer: { select: { name: true } } } },
          },
        },
      },
    }),
    prisma.warranty.findMany({
      where: { component: "BATTERY", status: "ACTIVE" },
      select: { soHThreshold: true, vehicle: { select: { batterySoH: true } } },
    }),
    prisma.warrantyClaim.findMany({
      where: {
        status: { in: ["APPROVED", "SETTLED"] },
        warranty: { component: "BATTERY" },
      },
      select: { approvedAmount: true },
    }),
    prisma.vehicle.findMany({
      where: { batterySoH: { not: null } },
      select: { batterySoH: true },
    }),
    prisma.oemClaim.findMany({
      select: {
        status: true,
        submittedValue: true,
        approvedValue: true,
        reimbursedValue: true,
        supplier: { select: { supplierName: true } },
      },
    }),
    prisma.faultCode.findMany({ select: { code: true, description: true } }),
  ]);
  const faultDesc = new Map(faultCatalog.map((f) => [f.code, f.description]));

  const total = claims.length;
  const decided = claims.filter((c) =>
    ["APPROVED", "REJECTED", "SETTLED"].includes(c.status),
  ).length;
  const rejected = claims.filter((c) => c.status === "REJECTED").length;
  const approved = claims.filter((c) =>
    ["APPROVED", "SETTLED"].includes(c.status),
  ).length;
  const pending = claims.filter((c) => c.status === "SUBMITTED").length;
  const underReview = claims.filter((c) => c.status === "DRAFT").length;
  const totalCost = round2(claims.reduce((s, c) => s + Number(c.claimAmount), 0));

  const tally = (key: (c: (typeof claims)[number]) => string | null) => {
    const m = new Map<string, number>();
    for (const c of claims) {
      const k = key(c);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  };

  // Cost per month (claimed value) over the last 6 months + a simple forecast.
  const now = new Date();
  const months: { key: string; name: string; value: number; count: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${d.getMonth()}`,
      name: d.toLocaleDateString("en-IN", { month: "short" }),
      value: 0,
      count: 0,
    });
  }
  for (const c of claims) {
    const d = c.claimDate;
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const m = months.find((x) => x.key === key);
    if (m) {
      m.value = round2(m.value + Number(c.claimAmount));
      m.count += 1;
    }
  }
  // Forecast = average of the last 3 months with any activity.
  const last3 = months.slice(-3).map((m) => m.value);
  const costForecast = round2(last3.reduce((s, v) => s + v, 0) / 3);

  // Cost forecast: 6 actual months + 6 forecast months (gentle trend off the
  // recent run-rate). Projected 12-month cost = sum of the 6 actuals'
  // run-rate × 12. Confidence scales with how much history we have.
  const monthlyAvg = costForecast || (totalCost && 0);
  const forecastSeries: { name: string; actual: number | null; forecast: number | null }[] =
    months.map((m) => ({ name: m.name, actual: m.value, forecast: null }));
  // bridge the last actual into the forecast line so it connects
  if (forecastSeries.length)
    forecastSeries[forecastSeries.length - 1].forecast =
      months[months.length - 1].value;
  for (let i = 1; i <= 6; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    forecastSeries.push({
      name: d.toLocaleDateString("en-IN", { month: "short" }),
      actual: null,
      forecast: round2(monthlyAvg * (1 + i * 0.03)), // ~3% drift per month
    });
  }
  const projected12m = round2(monthlyAvg * 12 * 1.08);
  const monthsWithData = months.filter((m) => m.count > 0).length;
  const confidence = Math.min(95, 60 + monthsWithData * 6);

  // Battery fleet SoH distribution + at-risk liability.
  const soHs = fleet.map((v) => v.batterySoH as number);
  const avgSoH = soHs.length
    ? round2(soHs.reduce((s, v) => s + v, 0) / soHs.length)
    : 0;
  const buckets = [
    { name: "≥ 90%", lo: 90, hi: Infinity },
    { name: "80–89%", lo: 80, hi: 89.9999 },
    { name: "70–79%", lo: 70, hi: 79.9999 },
    { name: "< 70%", lo: -Infinity, hi: 69.9999 },
  ].map((b) => ({
    name: b.name,
    value: soHs.filter((s) => s >= b.lo && s <= b.hi).length,
  }));

  const below80 = soHs.filter((s) => s < 80).length;
  const atRisk = batteryWarranties.filter((w) => {
    const soh = w.vehicle.batterySoH;
    return soh != null && soh < (w.soHThreshold ?? 70);
  }).length;
  const avgBatteryClaim = batteryClaims.length
    ? round2(
        batteryClaims.reduce((s, c) => s + Number(c.approvedAmount), 0) /
          batteryClaims.length,
      )
    : NOMINAL_BATTERY_CLAIM;

  // OEM performance — submitted / approved / reimbursed / outstanding per OEM.
  const oemMap = new Map<
    string,
    { claims: number; submitted: number; approved: number; reimbursed: number; rejected: number; decided: number }
  >();
  for (const o of oemRows) {
    const name = o.supplier.supplierName;
    const cur =
      oemMap.get(name) ?? { claims: 0, submitted: 0, approved: 0, reimbursed: 0, rejected: 0, decided: 0 };
    cur.claims += 1;
    cur.submitted += Number(o.submittedValue);
    cur.approved += Number(o.approvedValue);
    cur.reimbursed += Number(o.reimbursedValue);
    if (["APPROVED", "PARTIAL", "REJECTED", "REIMBURSED", "CLOSED"].includes(o.status)) cur.decided += 1;
    if (o.status === "REJECTED") cur.rejected += 1;
    oemMap.set(name, cur);
  }
  const oemPerf = [...oemMap.entries()]
    .map(([name, v]) => ({
      name,
      claims: v.claims,
      submitted: round2(v.submitted),
      approved: round2(v.approved),
      reimbursed: round2(v.reimbursed),
      outstanding: Math.max(0, round2(v.approved - v.reimbursed)),
      rejectionRate: v.decided ? round2((v.rejected / v.decided) * 100) : 0,
    }))
    .sort((a, b) => b.submitted - a.submitted);

  // Top fault codes — count, catalogue description, and share of all claims.
  const topFaultCodes = tally((c) => c.faultCode)
    .slice(0, 8)
    .map((f) => ({
      code: f.name,
      description: faultDesc.get(f.name) ?? "—",
      value: f.value,
      pct: total ? round2((f.value / total) * 100) : 0,
    }));

  // Rejection reasons — grouped from the recorded root cause on rejected claims.
  const rejReason = new Map<string, number>();
  for (const c of claims)
    if (c.status === "REJECTED") {
      const k = c.rootCause?.trim() || "Reason not recorded";
      rejReason.set(k, (rejReason.get(k) ?? 0) + 1);
    }
  const rejectionReasons = [...rejReason.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  return {
    totalClaims: total,
    totalCost,
    openClaims: pending + underReview,
    rejectionRate: decided ? round2((rejected / decided) * 100) : 0,
    approvalRate: decided ? round2((approved / decided) * 100) : 0,
    avgClaimValue: total
      ? round2(claims.reduce((s, c) => s + Number(c.claimAmount), 0) / total)
      : 0,
    claimCountMonthly: months.map((m) => ({ name: m.name, value: m.count })),
    claimStatus: [
      { name: "Approved", value: approved },
      { name: "Rejected", value: rejected },
      { name: "Pending", value: pending },
      { name: "Under Review", value: underReview },
    ],
    claimsByModel: tally((c) => c.warranty.vehicle.model).slice(0, 8),
    claimsByComponent: tally(
      (c) => COMPONENT_LABELS[c.warranty.component] ?? c.warranty.component,
    ),
    claimsByDealer: tally((c) => c.warranty.vehicle.dealer?.name ?? null).slice(0, 8),
    topFaultCodes,
    rejectionReasons,
    oemPerformance: oemPerf,
    costMonthly: months.map((m) => ({ name: m.name, value: m.value })),
    costForecast,
    forecast: { projected12m, confidence, series: forecastSeries },
    battery: {
      buckets,
      totalVehicles: fleet.length,
      atRisk,
      below80,
      avgSoH,
      estimatedLiability: round2(atRisk * avgBatteryClaim),
    },
  };
}
