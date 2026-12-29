import Link from "next/link";
import {
  ShieldCheck,
  ShieldAlert,
  CalendarCheck,
  ListChecks,
  CalendarClock,
  UserCheck,
  CarFront,
  Printer,
  Plus,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { AutomatedEligibility, EligCheckRow } from "@/lib/services/eligibility-report";

const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB") : "—");

// A compact SVG progress ring for the summary / maintenance donuts.
function Ring({ pct, label, tone = "#10b981" }: { pct: number; label: string; tone?: string }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const off = c - (Math.min(100, Math.max(0, pct)) / 100) * c;
  return (
    <div className="relative flex size-24 shrink-0 items-center justify-center">
      <svg width="96" height="96" viewBox="0 0 96 96" className="-rotate-90">
        <circle cx="48" cy="48" r={r} fill="none" stroke="currentColor" strokeWidth="9" className="text-muted/40" />
        <circle cx="48" cy="48" r={r} fill="none" stroke={tone} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} />
      </svg>
      <div className="absolute text-center">
        <p className="text-lg font-bold tabular-nums">{pct}%</p>
        <p className="text-[10px] text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

const STATUS_ICON: Record<EligCheckRow["status"], { icon: LucideIcon; cls: string }> = {
  pass: { icon: CheckCircle2, cls: "text-emerald-600" },
  warn: { icon: AlertTriangle, cls: "text-amber-500" },
  fail: { icon: XCircle, cls: "text-rose-600" },
};

export function EligibilityReport({
  r,
  canWrite,
  basePath = "/dms/warranties",
  basePathLabel = "Warranty Management",
  newCheckHref = "/dms/warranties/eligibility",
  printHref,
  vehicleHref,
  registrationHref,
}: {
  r: AutomatedEligibility;
  canWrite: boolean;
  // Path overrides so the same report works on the staff + dealer-portal pages.
  basePath?: string;
  basePathLabel?: string;
  newCheckHref?: string;
  // Pass null to hide the PDF button (e.g. no print route on the portal).
  printHref?: string | null;
  vehicleHref?: string;
  // When set, shows a "View warranty certificate" link to the registration.
  registrationHref?: string;
}) {
  const eligible = r.overall === "ELIGIBLE";
  const _print = printHref === undefined ? `/dms/warranties/eligibility/${r.vehicle.id}/print` : printHref;
  const _vehicle = vehicleHref ?? `/dms/vehicles/${r.vehicle.id}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <p className="text-xs text-muted-foreground">
          <Link href={basePath} className="hover:underline">{basePathLabel}</Link>{" "}
          <ArrowRight className="inline size-3" /> Automated Eligibility Check (EV)
        </p>
        <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Automated Eligibility Check (EV)</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              System validates warranty eligibility based on multiple OEM criteria before claim creation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {registrationHref && (
              <Button asChild variant="outline">
                <Link href={registrationHref}>
                  <ShieldCheck className="size-4" /> View warranty registration
                </Link>
              </Button>
            )}
            {_print && (
              <Button asChild variant="outline">
                <Link href={_print}>
                  <Printer className="size-4" /> Download PDF
                </Link>
              </Button>
            )}
            {canWrite && (
              <Button asChild>
                <Link href={newCheckHref}><Plus className="size-4" /> New Eligibility Check</Link>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Vehicle banner */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-4 p-4">
          <div className="flex items-center gap-4">
            <div className="relative flex size-16 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900">
              <CarFront className="size-8 text-slate-500" />
              <span className="absolute bottom-1 left-1 rounded bg-emerald-500 px-1 text-[9px] font-bold text-white">EV</span>
            </div>
            <div>
              <p className="flex items-center gap-2 text-base font-bold">
                {r.vehicle.model}
                <Badge variant="secondary" className="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                  {r.vehicle.status === "IN_SERVICE" ? "In Progress" : r.vehicle.status}
                </Badge>
              </p>
              <p className="text-xs text-muted-foreground">{r.vehicle.variant ?? "—"}</p>
              <p className="font-mono text-xs text-muted-foreground">VIN: {r.vehicle.vin}</p>
            </div>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
            <Field label="Customer" value={r.vehicle.customerName} />
            <Field label="Job Card" value={r.job?.name} />
            <Field label="Odometer" value={r.job?.odometer != null ? `${r.job.odometer.toLocaleString("en-IN")} km` : null} />
            <Field label="Dealer" value={[r.vehicle.dealer, r.vehicle.dealerCity].filter(Boolean).join(", ") || null} />
            <Field label="Checked On" value={new Date(r.checkedOn).toLocaleString("en-GB")} />
          </div>
        </CardContent>
      </Card>

      {/* 6 stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Stat icon={eligible ? ShieldCheck : ShieldAlert} tone={eligible ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10" : "text-rose-600 bg-rose-50 dark:bg-rose-500/10"} label="Overall Eligibility" value={eligible ? "Eligible" : r.overall === "REVIEW" ? "Review" : "Not Eligible"} sub={eligible ? "All criteria satisfied" : "See results"} />
        <Stat icon={ShieldCheck} tone="text-blue-600 bg-blue-50 dark:bg-blue-500/10" label="Warranty Status" value={r.coverage?.status === "ACTIVE" ? "Active" : "—"} sub={r.coverage ? `Valid until ${d(r.coverage.expiryDate)}` : "—"} />
        <Stat icon={ListChecks} tone="text-violet-600 bg-violet-50 dark:bg-violet-500/10" label="Coverage Type" value={r.coverage?.componentLabel ?? "—"} sub="Primary coverage" />
        <Stat icon={CheckCircle2} tone="text-sky-600 bg-sky-50 dark:bg-sky-500/10" label="Total Check Points" value={String(r.checks.length)} sub={`${r.passed} Passed | ${r.failed} Failed`} />
        <Stat icon={CalendarClock} tone="text-amber-600 bg-amber-50 dark:bg-amber-500/10" label="Eligibility Checked On" value={d(r.checkedOn)} sub={new Date(r.checkedOn).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} />
        <Stat icon={UserCheck} tone="text-slate-600 bg-slate-100 dark:bg-slate-500/10" label="Checked By" value={r.checkedBy} sub="Warranty engine" />
      </div>

      {/* Results + summary */}
      <div className="grid gap-4 xl:grid-cols-3">
        {/* Check results table */}
        <Card className="xl:col-span-2">
          <CardContent className="p-0">
            <h2 className="p-4 pb-2 text-sm font-semibold">Eligibility Check Results</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/30 text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Check Point</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Details</th>
                    <th className="px-4 py-2 text-center font-medium">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {r.checks.map((c) => {
                    const S = STATUS_ICON[c.status];
                    return (
                      <tr key={c.key} className="border-b last:border-0 align-top">
                        <td className="px-4 py-3">
                          <p className="font-medium">{c.label}</p>
                          <p className="text-xs text-muted-foreground">{c.question}</p>
                        </td>
                        <td className="px-3 py-3">
                          <Badge
                            variant="secondary"
                            className={
                              c.status === "pass"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                                : c.status === "warn"
                                  ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                                  : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                            }
                          >
                            {c.status === "pass" ? "Passed" : c.status === "warn" ? "Review" : "Failed"}
                          </Badge>
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">{c.detail}</td>
                        <td className="px-4 py-3 text-center">
                          <S.icon className={`mx-auto size-5 ${S.cls}`} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Summary column */}
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <h2 className="mb-3 text-sm font-semibold">Eligibility Summary</h2>
              <div className="flex items-center gap-4">
                <Ring pct={Math.round((r.passed / r.checks.length) * 100)} label="Eligible" tone={eligible ? "#10b981" : "#f59e0b"} />
                <ul className="flex-1 space-y-1.5">
                  {r.summary.map((s) => (
                    <li key={s.label} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className={`size-4 ${s.ok ? "text-emerald-600" : "text-muted-foreground/40"}`} />
                        {s.label}
                      </span>
                      <span className={s.ok ? "font-medium text-emerald-600" : "text-muted-foreground"}>
                        {s.ok ? "Yes" : "No"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div
                className={
                  "mt-3 flex items-start gap-2 rounded-lg border p-3 text-sm " +
                  (eligible
                    ? "border-emerald-300 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                    : "border-amber-300 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10")
                }
              >
                {eligible ? <CheckCircle2 className="mt-0.5 size-4 text-emerald-600" /> : <AlertTriangle className="mt-0.5 size-4 text-amber-600" />}
                <div>
                  <p className="font-medium">
                    {eligible
                      ? `This claim is eligible under ${r.coverage?.componentLabel ?? "warranty"}.`
                      : "This claim needs review before proceeding."}
                  </p>
                  <p className="text-xs text-muted-foreground">{r.note}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {r.fault && (
            <Card>
              <CardContent className="p-4">
                <h2 className="mb-3 text-sm font-semibold">Fault Code Validation</h2>
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 dark:bg-violet-500/10">
                    <AlertTriangle className="size-5 text-violet-600" />
                  </span>
                  <div className="min-w-0 space-y-1.5 text-sm">
                    <p className="flex items-center gap-2">
                      <span className="font-mono font-bold">{r.fault.code}</span>
                      <Badge variant="secondary" className={r.fault.matched ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-amber-100 text-amber-700"}>
                        {r.fault.matched ? "Match" : "Review"}
                      </Badge>
                    </p>
                    <Field label="Description" value={r.fault.description} />
                    <Field label="Component" value={r.fault.component} />
                    <Field label="Coverage" value={r.coverage?.componentLabel} />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-0">
              <h2 className="p-4 pb-2 text-sm font-semibold">Recent Checks</h2>
              {r.recent.length === 0 ? (
                <p className="px-4 pb-4 text-sm text-muted-foreground">No recent eligibility checks.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-y bg-muted/30 text-left text-xs text-muted-foreground">
                      <th className="px-4 py-2 font-medium">Check</th>
                      <th className="px-3 py-2 font-medium">Vehicle</th>
                      <th className="px-3 py-2 font-medium">On</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.recent.map((c) => (
                      <tr key={c.name} className="border-b last:border-0">
                        <td className="px-4 py-2 font-mono text-xs">{c.name}</td>
                        <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{c.vehicle}</td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">{d(c.createdAt)}</td>
                        <td className="px-4 py-2">
                          <Badge variant="secondary" className={c.result === "ELIGIBLE" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : c.result === "NOT_ELIGIBLE" ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" : "bg-amber-100 text-amber-700"}>
                            {c.result === "ELIGIBLE" ? "Eligible" : c.result === "NOT_ELIGIBLE" ? "Not Eligible" : "Review"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Bottom info cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Vehicle &amp; Job Information</h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Field label="Model" value={r.vehicle.model} />
              <Field label="VIN" value={r.vehicle.vin} />
              <Field label="Job Card" value={r.job?.name} />
              <Field label="Customer" value={r.vehicle.customerName} />
              <Field label="Odometer" value={r.job?.odometer != null ? `${r.job.odometer.toLocaleString("en-IN")} km` : null} />
              <Field label="Battery SoH" value={r.vehicle.batterySoH != null ? `${r.vehicle.batterySoH}%` : null} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Warranty Coverage</h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Field label="Coverage Type" value={r.coverage?.componentLabel} />
              <Field label="Status" value={r.coverage?.status} />
              <Field label="Start Date" value={r.coverage ? d(r.coverage.startDate) : null} />
              <Field label="End Date / KM" value={r.coverage ? `${d(r.coverage.expiryDate)}${r.coverage.kmLimit ? ` or ${r.coverage.kmLimit.toLocaleString("en-IN")} km` : ""}` : null} />
              <Field label="Transferable" value={r.coverage?.transferable ? "Yes" : "No"} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Maintenance Compliance</h2>
            <div className="flex items-center gap-4">
              <Ring pct={r.maintenance.pct} label="Compliant" tone={r.maintenance.compliant ? "#10b981" : "#f59e0b"} />
              <div className="flex-1 space-y-2 text-sm">
                <Field label="Last Service" value={r.maintenance.lastService ? d(r.maintenance.lastService) : null} />
                <Field label="Next Due" value={r.maintenance.nextDue ? `${d(r.maintenance.nextDue)}${r.maintenance.nextDueKm ? ` or ${r.maintenance.nextDueKm.toLocaleString("en-IN")} km` : ""}` : null} />
              </div>
            </div>
            <Button variant="outline" size="sm" className="mt-3 w-full" asChild>
              <Link href={_vehicle}>View Service History</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="truncate text-sm font-medium">{value ?? "—"}</p>
    </div>
  );
}

function Stat({ icon: Icon, tone, label, value, sub }: { icon: LucideIcon; tone: string; label: string; value: string; sub: string }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">{label}</p>
          <p className="truncate text-base font-bold">{value}</p>
          <p className="truncate text-[11px] text-muted-foreground">{sub}</p>
        </div>
      </CardContent>
    </Card>
  );
}
