"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtMoney, fmtQty, fmtRate } from "@/lib/format";
import { Barcode } from "@/components/barcode";
import { COMPANY } from "@/lib/company";
import type { RequisitionPrintData } from "@/lib/services/purchase-requisition";

function Addr({ lines }: { lines: (string | null | undefined)[] }) {
  return (
    <>
      {lines
        .map((l) => l?.trim())
        .filter(Boolean)
        .map((l, i) => (
          <p key={i} className="text-gray-600">
            {l}
          </p>
        ))}
    </>
  );
}

// Print-ready Material Purchase Request — the internal document Material
// Planning hands to Purchasing (M-5). Estimated rates are indicative; Purchasing
// confirms suppliers and pricing when raising the PO.
export function RequisitionPrintSheet({
  id,
  req,
}: {
  id: string;
  req: RequisitionPrintData;
}) {
  const dateStr = (s: string | null) =>
    s
      ? new Date(s).toLocaleDateString("en-IN", {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "—";

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href={`/buying/purchase-requisition/${id}`}>
            <ArrowLeft className="size-4" />
            Back
          </Link>
        </Button>
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="size-4" />
          Download PDF
        </Button>
      </div>

      <div className="mx-auto max-w-3xl rounded-lg border bg-white p-10 text-sm text-black shadow-sm print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <h1 className="text-3xl font-extrabold tracking-tight text-[#2f4b8f]">
          MATERIAL PURCHASE REQUEST
        </h1>

        <div className="mt-4 flex justify-between gap-6">
          <div>
            <p className="font-semibold">{COMPANY.name}</p>
            <Addr lines={COMPANY.addressLines} />
            <p className="mt-1 text-gray-600">Raised by Material Planning</p>
          </div>
          <div className="text-right">
            <table className="ml-auto text-xs">
              <tbody>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Request No</td>
                  <td className="text-right font-medium">{req.name}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Date</td>
                  <td className="text-right">{dateStr(req.createdAt)}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Required by</td>
                  <td className="text-right">{dateStr(req.requiredBy)}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Status</td>
                  <td className="text-right">{req.status}</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-2 flex justify-end">
              <Barcode value={req.name} height={34} />
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-6">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              For manufacturing
            </p>
            <p className="mt-0.5 font-semibold">{req.bomName ?? "—"}</p>
            {req.finishedItemCode && (
              <p className="text-gray-600">{req.finishedItemCode}</p>
            )}
            {req.targetQty != null && (
              <p className="text-gray-600">{fmtQty(req.targetQty)} unit(s)</p>
            )}
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Deliver to
            </p>
            <p className="mt-0.5 font-semibold">{req.warehouseName ?? "—"}</p>
          </div>
        </div>

        <table className="mt-8 w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-[#2f4b8f] text-left text-xs text-gray-700">
              <th className="py-2 font-semibold">Item Details</th>
              <th className="py-2 text-right font-semibold">Qty</th>
              <th className="py-2 text-right font-semibold">Est. Rate</th>
              <th className="py-2 text-right font-semibold">Est. Value</th>
            </tr>
          </thead>
          <tbody>
            {req.items.map((it) => (
              <tr key={it.id} className="border-b align-top">
                <td className="py-2.5">
                  <p className="font-semibold">{it.itemName}</p>
                  <p className="text-xs text-gray-500">{it.itemCode}</p>
                </td>
                <td className="py-2.5 text-right tabular-nums">
                  {fmtQty(it.qty)} {it.uom}
                </td>
                <td className="py-2.5 text-right tabular-nums">{fmtRate(it.estRate)}</td>
                <td className="py-2.5 text-right tabular-nums">{fmtMoney(it.estAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-end">
          <table className="w-72 text-sm">
            <tbody>
              <tr className="bg-[#2f4b8f] text-white">
                <td className="px-2 py-1.5 font-semibold">Est. Total</td>
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                  {fmtMoney(req.totalEstValue)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-xs text-gray-500">
          Estimated rates are indicative. Purchasing confirms suppliers and final
          pricing when raising the purchase order.
        </p>

        <div className="mt-16 grid grid-cols-2 gap-8 text-xs text-gray-600">
          <div className="border-t pt-2">
            Raised by — Material Planning
            {req.createdBy ? ` (${req.createdBy})` : ""}
          </div>
          <div className="border-t pt-2">Approved by — Purchasing</div>
        </div>
      </div>
    </div>
  );
}
