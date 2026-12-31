"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COMPANY } from "@/lib/company";
import type { PackingSlipData } from "@/lib/services/vehicles";

const date = (s: string | null) =>
  s ? new Date(s).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

// Printable packing slip / dispatch challan — travels with the unit to the
// dealer. "Download PDF" → browser print → Save as PDF (same pattern as the
// delivery challan / warranty certificate).
export function PackingSlipSheet({
  vin,
  data,
  backHref,
}: {
  vin: string;
  data: PackingSlipData;
  backHref: string;
}) {
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4 py-1">
      <span className="text-gray-500">{label}</span>
      <span className="text-right font-medium text-gray-900">{value || "—"}</span>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between gap-3 print:hidden">
        <Button asChild variant="outline" size="sm">
          <Link href={backHref}>
            <ArrowLeft className="size-4" /> Back
          </Link>
        </Button>
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="size-4" /> Download PDF
        </Button>
      </div>

      <div className="mx-auto max-w-3xl rounded-lg border bg-white p-10 text-sm text-black shadow-sm print:max-w-none print:border-0 print:p-0 print:shadow-none">
        {/* Header */}
        <div className="flex items-start justify-between gap-6 border-b pb-4">
          <div>
            <p className="text-lg font-bold">{COMPANY.name}</p>
            {COMPANY.addressLines.map((l, i) => (
              <p key={i} className="text-gray-600">{l}</p>
            ))}
            {COMPANY.gstin && <p className="text-gray-600">GSTIN: {COMPANY.gstin}</p>}
          </div>
          <div className="text-right">
            <p className="text-xl font-bold tracking-tight">PACKING SLIP</p>
            <p className="text-gray-600">Dispatch challan</p>
            <p className="mt-1 font-mono text-xs text-gray-500">PS-{vin}</p>
          </div>
        </div>

        {/* Ship-to + dispatch */}
        <div className="grid grid-cols-2 gap-6 border-b py-4">
          <div>
            <p className="mb-1 text-xs font-semibold tracking-wide text-gray-500 uppercase">
              Dispatched to
            </p>
            {data.dealer ? (
              <>
                <p className="font-medium">
                  {data.dealer.name}{" "}
                  <span className="font-mono text-xs text-gray-500">{data.dealer.code}</span>
                </p>
                {data.dealer.address.map((l, i) => (
                  <p key={i} className="text-gray-600">{l}</p>
                ))}
                {data.dealer.gstin && <p className="text-gray-600">GSTIN: {data.dealer.gstin}</p>}
              </>
            ) : (
              <p className="text-gray-500">—</p>
            )}
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold tracking-wide text-gray-500 uppercase">
              Dispatch details
            </p>
            {row("Dispatched on", date(data.dispatchedAt))}
            {row("Expected arrival", date(data.expectedArrival))}
            {row("Transporter", data.transporter)}
            {row("Vehicle / truck no.", data.dispatchVehicleNo)}
            {row("LR / docket no.", data.dispatchDocketNo)}
            {row("E-way bill no.", data.ewayBillNo)}
          </div>
        </div>

        {/* The unit */}
        <div className="border-b py-4">
          <p className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">Vehicle</p>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b text-xs text-gray-500">
                <th className="py-1.5 font-medium">Model</th>
                <th className="py-1.5 font-medium">Variant / colour</th>
                <th className="py-1.5 font-medium">VIN</th>
                <th className="py-1.5 font-medium">Chassis</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="py-2 font-medium">{data.model}</td>
                <td className="py-2">{[data.variant, data.color].filter(Boolean).join(" · ") || "—"}</td>
                <td className="py-2 font-mono text-xs">{data.vin}</td>
                <td className="py-2 font-mono text-xs">{data.chassisNo || "—"}</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-2 grid grid-cols-2 gap-x-6 text-xs text-gray-600">
            {data.motorSerial && <span>Motor serial: {data.motorSerial}</span>}
            {data.batterySerial && <span>Battery serial: {data.batterySerial}</span>}
          </div>
        </div>

        {/* Accessories */}
        <div className="py-4">
          <p className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">
            Fitted accessories
          </p>
          {data.accessories.length === 0 ? (
            <p className="text-gray-500">None</p>
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="border-b text-xs text-gray-500">
                  <th className="py-1.5 font-medium">Item</th>
                  <th className="py-1.5 text-right font-medium">Qty</th>
                </tr>
              </thead>
              <tbody>
                {data.accessories.map((a, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="py-1.5">{a.name}</td>
                    <td className="py-1.5 text-right tabular-nums">{a.qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Sign-off */}
        <div className="mt-8 grid grid-cols-2 gap-10 text-xs text-gray-500">
          <div className="border-t pt-2">Dispatched by (Seeka)</div>
          <div className="border-t pt-2">Received by (Dealer)</div>
        </div>
      </div>
    </div>
  );
}
