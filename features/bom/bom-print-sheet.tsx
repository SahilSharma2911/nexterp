"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtMoney, fmtQty, fmtRate } from "@/lib/format";
import { useBom } from "./queries";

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

// A clean, print-ready Bill of Materials sheet. The toolbar is hidden on print
// (globals @media print) and "Download PDF" opens the browser print dialog →
// Save as PDF. Give the resulting sheet to the production manager.
export function BomPrintSheet({ bomId }: { bomId: string }) {
  const { data: b, isLoading } = useBom(bomId);

  if (isLoading || !b) return <Skeleton className="h-96 w-full" />;

  const printedOn = new Date().toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  // Components are stored per finished unit — scale the printed bill to the
  // BoM quantity so the sheet is the material list to produce that quantity.
  const q = b.quantity || 1;
  const componentsTotal = b.items.reduce((s, i) => s + i.amount * q, 0);

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href={`/manufacturing/bom/${b.id}`}>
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
            <h1 className="text-xl font-bold">Bill of Materials</h1>
            <p className="text-gray-500">Seeka Motor</p>
          </div>
          <div className="text-right text-xs">
            <p className="text-base font-semibold">{b.name}</p>
            <p className="text-gray-500">Status: {b.status}</p>
            <p className="text-gray-500">Printed: {printedOn}</p>
          </div>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-2 gap-4 py-4 sm:grid-cols-4">
          <Field
            label="Finished Product"
            value={`${b.itemCode} — ${b.itemName}`}
            className="col-span-2"
          />
          <Field label="Produces" value={`${fmtQty(b.quantity)} ${b.uom}`} />
          <Field label="Cost / unit" value={fmtMoney(b.totalCost)} />
          <Field label="Total Cost" value={fmtMoney(b.totalCost * q)} />
        </div>

        {/* Components */}
        <p className="mt-2 mb-1 text-xs font-semibold tracking-wide uppercase">
          Components
        </p>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-y text-left text-xs text-gray-600">
              <th className="p-2 font-semibold">#</th>
              <th className="p-2 font-semibold">Item Code</th>
              <th className="p-2 font-semibold">Component</th>
              <th className="p-2 text-right font-semibold">Qty</th>
              <th className="p-2 font-semibold">UOM</th>
              <th className="p-2 text-right font-semibold">Rate</th>
              <th className="p-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {b.items.map((it, i) => (
              <tr key={it.id} className="border-b">
                <td className="p-2 text-gray-500">{i + 1}</td>
                <td className="p-2 font-mono text-xs">{it.itemCode}</td>
                <td className="p-2">{it.itemName}</td>
                <td className="p-2 text-right tabular-nums">{fmtQty(it.qty * q)}</td>
                <td className="p-2">{it.uom}</td>
                <td className="p-2 text-right tabular-nums">{fmtRate(it.rate)}</td>
                <td className="p-2 text-right tabular-nums">
                  {fmtMoney(it.amount * q)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 font-semibold">
              <td className="p-2" colSpan={6}>
                Total
              </td>
              <td className="p-2 text-right tabular-nums">
                {fmtMoney(componentsTotal)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Exploded raw materials (if submitted) */}
        {b.explosionItems.length > 0 && (
          <>
            <p className="mt-6 mb-1 text-xs font-semibold tracking-wide uppercase">
              Raw Materials (fully exploded)
            </p>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-gray-600">
                  <th className="p-2 font-semibold">Item Code</th>
                  <th className="p-2 font-semibold">Material</th>
                  <th className="p-2 text-right font-semibold">Qty</th>
                  <th className="p-2 text-right font-semibold">Rate</th>
                  <th className="p-2 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {b.explosionItems.map((it) => (
                  <tr key={it.id} className="border-b">
                    <td className="p-2 font-mono text-xs">{it.itemCode}</td>
                    <td className="p-2">{it.itemName}</td>
                    <td className="p-2 text-right tabular-nums">
                      {fmtQty(it.qty * q)}
                    </td>
                    <td className="p-2 text-right tabular-nums">
                      {fmtRate(it.rate)}
                    </td>
                    <td className="p-2 text-right tabular-nums">
                      {fmtMoney(it.amount * q)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {b.remarks && (
          <div className="pt-4">
            <p className="text-[11px] tracking-wide text-gray-500 uppercase">
              Remarks
            </p>
            <p className="mt-0.5">{b.remarks}</p>
          </div>
        )}

        {/* Sign-off */}
        <div className="mt-16 grid grid-cols-2 gap-8 text-xs text-gray-600">
          <div className="border-t pt-2">Prepared by</div>
          <div className="border-t pt-2">Production Manager</div>
        </div>
      </div>
    </div>
  );
}
