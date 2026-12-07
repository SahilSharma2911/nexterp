"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtMoney, fmtQty } from "@/lib/format";
import { Barcode } from "@/components/barcode";
import { COMPANY } from "@/lib/company";
import type { GrnPrintData } from "@/lib/services/purchase-receipt";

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

// Print-ready Goods Receipt Note (GRN). "Download PDF" → browser print → Save
// as PDF; this is the formal record the client stores of what physically
// arrived and how it was inspected. Data is fetched server-side and passed in.
export function ReceiptPrintSheet({ id, grn }: { id: string; grn: GrnPrintData }) {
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
          <Link href={`/buying/purchase-receipt/${id}`}>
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
          {grn.poName ? "GOODS RECEIPT NOTE" : "DIRECT PURCHASE RECEIPT"}
        </h1>

        {/* Company (receiver) + meta */}
        <div className="mt-4 flex justify-between gap-6">
          <div>
            <p className="font-semibold">{COMPANY.name}</p>
            <Addr lines={COMPANY.addressLines} />
            {COMPANY.phone && <p className="text-gray-600">{COMPANY.phone}</p>}
            {COMPANY.email && <p className="text-gray-600">{COMPANY.email}</p>}
            {COMPANY.gstin && <p className="text-gray-600">GSTIN: {COMPANY.gstin}</p>}
          </div>
          <div className="text-right">
            <table className="ml-auto text-xs">
              <tbody>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">GRN No</td>
                  <td className="text-right font-medium">{grn.name}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Date</td>
                  <td className="text-right">{dateStr(grn.postingAt)}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">
                    {grn.poName ? "Against PO" : "Type"}
                  </td>
                  <td className="text-right">{grn.poName || "Direct purchase"}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Status</td>
                  <td className="text-right">{grn.status}</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-2 flex justify-end">
              <Barcode value={grn.name} height={34} />
            </div>
          </div>
        </div>

        {/* Supplier + received into */}
        <div className="mt-6 grid grid-cols-2 gap-6">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Received from (supplier)
            </p>
            <p className="mt-0.5 font-semibold">{grn.supplier.name}</p>
            <Addr lines={[grn.supplier.address]} />
            {grn.supplier.phone && <p className="text-gray-600">{grn.supplier.phone}</p>}
            {grn.supplier.email && <p className="text-gray-600">{grn.supplier.email}</p>}
            {grn.supplier.gstin && (
              <p className="text-gray-600">GSTIN: {grn.supplier.gstin}</p>
            )}
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Received into
            </p>
            <p className="mt-0.5 font-semibold">{grn.receiveInto.name}</p>
            <Addr lines={[grn.receiveInto.address]} />
            {grn.quarantineWarehouse && (
              <p className="text-gray-600">
                Quarantine: {grn.quarantineWarehouse}
              </p>
            )}
          </div>
        </div>

        {/* Lines with QC breakdown */}
        <table className="mt-8 w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-[#2f4b8f] text-left text-xs text-gray-700">
              <th className="py-2 font-semibold">Item Details</th>
              <th className="py-2 text-right font-semibold">Ordered</th>
              <th className="py-2 text-right font-semibold">Accepted</th>
              <th className="py-2 text-right font-semibold">Rejected</th>
              <th className="py-2 text-right font-semibold">Quarantine</th>
            </tr>
          </thead>
          <tbody>
            {grn.items.map((it) => (
              <tr key={it.id} className="border-b align-top">
                <td className="py-2.5">
                  <p className="font-semibold">{it.itemName}</p>
                  <p className="text-xs text-gray-500">{it.itemCode}</p>
                  {(it.batchNo || it.serials) && (
                    <p className="text-xs text-gray-500">
                      {it.batchNo ? `Batch: ${it.batchNo}` : ""}
                      {it.batchNo && it.serials ? " · " : ""}
                      {it.serials ? `Serial: ${it.serials}` : ""}
                    </p>
                  )}
                </td>
                <td className="py-2.5 text-right tabular-nums text-gray-500">
                  {it.orderedQty != null ? fmtQty(it.orderedQty) : "—"}
                </td>
                <td className="py-2.5 text-right tabular-nums">
                  {fmtQty(it.accepted)} {it.uom}
                </td>
                <td className="py-2.5 text-right tabular-nums">
                  {it.rejected ? fmtQty(it.rejected) : "—"}
                </td>
                <td className="py-2.5 text-right tabular-nums">
                  {it.quarantine ? fmtQty(it.quarantine) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-4 flex justify-end">
          <table className="w-80 text-sm">
            <tbody>
              <tr>
                <td className="py-1 text-gray-600">Accepted qty</td>
                <td className="py-1 text-right tabular-nums">
                  {fmtQty(grn.totalAccepted)}
                </td>
              </tr>
              {grn.totalRejected > 0 && (
                <tr>
                  <td className="py-1 text-gray-600">Rejected qty</td>
                  <td className="py-1 text-right tabular-nums">
                    {fmtQty(grn.totalRejected)}
                  </td>
                </tr>
              )}
              {grn.totalQuarantine > 0 && (
                <tr>
                  <td className="py-1 text-gray-600">Quarantine qty</td>
                  <td className="py-1 text-right tabular-nums">
                    {fmtQty(grn.totalQuarantine)}
                  </td>
                </tr>
              )}
              {grn.totalDamaged > 0 && (
                <tr>
                  <td className="py-1 text-gray-600">Damaged qty</td>
                  <td className="py-1 text-right tabular-nums">
                    {fmtQty(grn.totalDamaged)}
                  </td>
                </tr>
              )}
              <tr className="bg-[#2f4b8f] text-white">
                <td className="px-2 py-1.5 font-semibold">Accepted Value</td>
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                  {fmtMoney(grn.totalAmount)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {grn.remarks && (
          <div className="pt-6">
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Remarks
            </p>
            <p className="mt-0.5 text-gray-700">{grn.remarks}</p>
          </div>
        )}

        <div className="mt-16 grid grid-cols-2 gap-8 text-xs text-gray-600">
          <div className="border-t pt-2">Received &amp; inspected by — {COMPANY.name}</div>
          <div className="border-t pt-2">Delivered by — {grn.supplier.name}</div>
        </div>
      </div>
    </div>
  );
}
