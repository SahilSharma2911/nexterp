"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AutomatedEligibility } from "@/lib/services/eligibility-report";

const d = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB") : "—";

const RESULT_TEXT: Record<AutomatedEligibility["overall"], string> = {
  ELIGIBLE: "ELIGIBLE",
  NOT_ELIGIBLE: "NOT ELIGIBLE",
  REVIEW: "REVIEW REQUIRED",
};

const STATUS_TEXT: Record<"pass" | "fail" | "warn", string> = {
  pass: "PASS",
  fail: "FAIL",
  warn: "REVIEW",
};

function Field({
  label,
  value,
  className,
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="text-[11px] tracking-wide text-gray-500 uppercase">{label}</p>
      <p className="mt-0.5 font-medium">{value}</p>
    </div>
  );
}

// Clean, print-ready warranty eligibility sheet — mirrors the BoM print sheet.
// Toolbar is hidden on print (globals `.no-print`); "Download PDF" opens the
// browser print dialog → Save as PDF.
export function EligibilityPrintSheet({ r }: { r: AutomatedEligibility }) {
  const printedOn = new Date().toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href={`/dms/warranties/eligibility?vehicle=${r.vehicle.id}`}>
            <ArrowLeft className="size-4" />
            Back
          </Link>
        </Button>
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="size-4" />
          Download PDF
        </Button>
      </div>

      <div className="mx-auto max-w-3xl rounded-lg border bg-white p-8 text-sm text-black shadow-sm print:max-w-none print:border-0 print:p-0 print:shadow-none">
        {/* Header */}
        <div className="flex items-start justify-between border-b pb-4">
          <div>
            <h1 className="text-xl font-bold">Warranty Eligibility Report</h1>
            <p className="text-gray-500">Seeka Motor</p>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono text-sm font-semibold">{r.vehicle.vin}</p>
            <p className="text-gray-500">
              Status:{" "}
              {r.vehicle.status === "IN_SERVICE" ? "In Service" : r.vehicle.status}
            </p>
            <p className="text-gray-500">Printed: {printedOn}</p>
          </div>
        </div>

        {/* Verdict */}
        <div className="mt-4 flex items-center justify-between rounded-md border px-4 py-3">
          <div>
            <p className="text-[11px] tracking-wide text-gray-500 uppercase">
              Overall eligibility
            </p>
            <p className="text-lg font-bold">{RESULT_TEXT[r.overall]}</p>
          </div>
          <div className="text-right text-xs text-gray-600">
            <p>
              {r.passed} passed · {r.failed} failed
            </p>
            <p>
              Checked {d(r.checkedOn)} · {r.checkedBy}
            </p>
          </div>
        </div>

        {/* Vehicle / coverage summary */}
        <div className="grid grid-cols-2 gap-4 py-4 sm:grid-cols-4">
          <Field label="Customer" value={r.vehicle.customerName ?? "—"} />
          <Field
            label="Dealer"
            value={r.vehicle.dealer ?? "—"}
          />
          <Field
            label="Model"
            value={`${r.vehicle.model}${r.vehicle.variant ? ` · ${r.vehicle.variant}` : ""}`}
            className="col-span-2"
          />
          <Field
            label="Coverage"
            value={r.coverage?.componentLabel ?? "—"}
          />
          <Field
            label="Valid until"
            value={r.coverage ? d(r.coverage.expiryDate) : "—"}
          />
          <Field
            label="Odometer"
            value={
              r.job?.odometer != null
                ? `${r.job.odometer.toLocaleString("en-IN")} km`
                : "—"
            }
          />
          <Field
            label="Battery SoH"
            value={r.vehicle.batterySoH != null ? `${r.vehicle.batterySoH}%` : "—"}
          />
        </div>

        {/* Check points */}
        <p className="mt-2 mb-1 text-xs font-semibold tracking-wide uppercase">
          Eligibility check points
        </p>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-y text-left text-xs text-gray-600">
              <th className="p-2 font-semibold">#</th>
              <th className="p-2 font-semibold">Check</th>
              <th className="p-2 font-semibold">Result</th>
              <th className="p-2 font-semibold">Detail</th>
            </tr>
          </thead>
          <tbody>
            {r.checks.map((c, i) => (
              <tr key={c.key} className="border-b align-top">
                <td className="p-2 text-gray-500">{i + 1}</td>
                <td className="p-2">
                  <p className="font-medium">{c.label}</p>
                  <p className="text-xs text-gray-500">{c.question}</p>
                </td>
                <td className="p-2 font-semibold whitespace-nowrap">
                  {STATUS_TEXT[c.status]}
                </td>
                <td className="p-2 text-xs text-gray-700">{c.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Fault code */}
        {r.fault && (
          <div className="pt-4">
            <p className="text-[11px] tracking-wide text-gray-500 uppercase">
              Fault code
            </p>
            <p className="mt-0.5">
              <span className="font-mono">{r.fault.code}</span> —{" "}
              {r.fault.description}
              {r.fault.component ? ` · ${r.fault.component}` : ""} ·{" "}
              {r.fault.matched ? "Matches coverage" : "Not matched"}
            </p>
          </div>
        )}

        {r.note && (
          <div className="pt-4">
            <p className="text-[11px] tracking-wide text-gray-500 uppercase">
              Note
            </p>
            <p className="mt-0.5">{r.note}</p>
          </div>
        )}

        {/* Sign-off */}
        <div className="mt-16 grid grid-cols-2 gap-8 text-xs text-gray-600">
          <div className="border-t pt-2">Checked by</div>
          <div className="border-t pt-2">Service Manager</div>
        </div>
      </div>
    </div>
  );
}
