"use client";

import { Printer, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COMPONENT_LABELS, type WarrantyComponent } from "@/modules/dms/warranties/schema";
import type { WarrantyRegistrationDetail } from "./schema";

function day(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export function WarrantyCertificateSheet({
  r,
  hideToolbar,
}: {
  r: WarrantyRegistrationDetail;
  // Hide the built-in heading + Print button (e.g. when the page provides its
  // own Print action at the top).
  hideToolbar?: boolean;
}) {
  const label = (c: string) => COMPONENT_LABELS[c as WarrantyComponent] ?? c;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {!hideToolbar && (
        <div className="flex items-center justify-between print:hidden">
          <h1 className="text-lg font-semibold">Warranty Certificate</h1>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-4" /> Print / Save PDF
          </Button>
        </div>
      )}

      <div className="rounded-xl border bg-card p-8 shadow-sm print:border-0 print:shadow-none">
        <div className="flex items-start justify-between border-b pb-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="size-8 text-primary" />
            <div>
              <p className="text-base font-bold">Seeka Motors</p>
              <p className="text-xs text-muted-foreground">
                Warranty &amp; Guarantee Certificate
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-mono text-sm font-bold">{r.certNo}</p>
            <p className="text-xs text-muted-foreground">Issued {day(r.deliveryDate)}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 py-5 text-sm sm:grid-cols-3">
          <Cell label="Customer" value={r.customerName} />
          <Cell label="Selling dealer" value={r.dealer} />
          <Cell label="Plan" value={r.planName ?? "Factory warranty (standard)"} />
          <Cell label="Model" value={`${r.vehicle.model}${r.vehicle.variant ? " · " + r.vehicle.variant : ""}`} />
          <Cell label="VIN / chassis" value={r.vehicle.vin} />
          <Cell label="Colour" value={r.vehicle.color} />
          <Cell label="Battery serial" value={r.vehicle.batterySerial} />
          <Cell label="Motor serial" value={r.vehicle.motorSerial} />
          <Cell label="Controller serial" value={r.vehicle.controllerSerial} />
        </div>

        <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Coverage summary
        </p>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y text-left text-xs text-muted-foreground">
              <th className="py-2 font-medium">Component</th>
              <th className="py-2 font-medium">Start</th>
              <th className="py-2 font-medium">Expiry</th>
              <th className="py-2 text-right font-medium">Km limit</th>
            </tr>
          </thead>
          <tbody>
            {r.coverages.map((c) => (
              <tr key={c.id} className="border-b last:border-0">
                <td className="py-2 font-medium">{label(c.component)}</td>
                <td className="py-2">{day(c.startDate)}</td>
                <td className="py-2">{day(c.expiryDate)}</td>
                <td className="py-2 text-right tabular-nums">
                  {c.kmLimit ? c.kmLimit.toLocaleString("en-IN") : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-6 flex items-end justify-between border-t pt-4 text-xs text-muted-foreground">
          <p className="max-w-md">
            Coverage is subject to the plan&apos;s terms, exclusions and usage
            conditions. Retain this certificate for any warranty claim.
          </p>
          <div className="text-right">
            <p className="mb-6">For Seeka Motors</p>
            <p className="border-t pt-1">Authorised signatory</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Cell({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="font-medium">{value || "—"}</p>
    </div>
  );
}
