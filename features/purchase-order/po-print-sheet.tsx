"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtMoney, fmtQty, fmtRate } from "@/lib/format";
import { Barcode } from "@/components/barcode";
import { COMPANY } from "@/lib/company";
import type { PoPrintData } from "@/lib/services/purchase-order";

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

// Print-ready Purchase Order document styled like a standard PO template.
// "Download PDF" → browser print → Save as PDF; the admin team emails it to the
// supplier. Data is fetched server-side and passed in.
export function PoPrintSheet({ id, po }: { id: string; po: PoPrintData }) {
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
          <Link href={`/buying/purchase-order/${id}`}>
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
          PURCHASE ORDER
        </h1>

        {/* Company + meta */}
        <div className="mt-4 flex justify-between gap-6">
          <div>
            <p className="font-semibold">{COMPANY.name}</p>
            <Addr lines={COMPANY.addressLines} />
            {COMPANY.phone && <p className="text-gray-600">{COMPANY.phone}</p>}
            {COMPANY.email && <p className="text-gray-600">{COMPANY.email}</p>}
            {COMPANY.website && <p className="text-gray-600">{COMPANY.website}</p>}
            {COMPANY.gstin && <p className="text-gray-600">GSTIN: {COMPANY.gstin}</p>}
          </div>
          <div className="text-right">
            <table className="ml-auto text-xs">
              <tbody>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">PO No</td>
                  <td className="text-right font-medium">{po.name}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Date</td>
                  <td className="text-right">{dateStr(po.postingAt)}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Required by</td>
                  <td className="text-right">{dateStr(po.requiredBy)}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Delivery terms</td>
                  <td className="text-right">{po.supplier.deliveryTerms || "—"}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Payment terms</td>
                  <td className="text-right">{po.supplier.paymentTerms || "—"}</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-2 flex justify-end">
              <Barcode value={po.name} height={34} />
            </div>
          </div>
        </div>

        {/* Vendor + ship-to */}
        <div className="mt-6 grid grid-cols-2 gap-6">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Vendor
            </p>
            <p className="mt-0.5 font-semibold">{po.supplier.name}</p>
            <Addr lines={[po.supplier.address]} />
            {po.supplier.phone && <p className="text-gray-600">{po.supplier.phone}</p>}
            {po.supplier.email && <p className="text-gray-600">{po.supplier.email}</p>}
            {po.supplier.gstin && <p className="text-gray-600">GSTIN: {po.supplier.gstin}</p>}
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Ship to
            </p>
            <p className="mt-0.5 font-semibold">{po.shipTo.name}</p>
            <Addr lines={[po.shipTo.address]} />
            {po.shipTo.phone && <p className="text-gray-600">{po.shipTo.phone}</p>}
          </div>
        </div>

        {/* Lines */}
        <table className="mt-8 w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-[#2f4b8f] text-left text-xs text-gray-700">
              <th className="py-2 font-semibold">Item Details</th>
              <th className="py-2 text-right font-semibold">Qty</th>
              <th className="py-2 text-right font-semibold">Unit Price</th>
              <th className="py-2 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {po.items.map((it) => (
              <tr key={it.id} className="border-b align-top">
                <td className="py-2.5">
                  <p className="font-semibold">{it.itemName}</p>
                  <p className="text-xs text-gray-500">
                    {it.itemCode}
                    {it.description ? ` · ${it.description}` : ""}
                  </p>
                </td>
                <td className="py-2.5 text-right tabular-nums">{fmtQty(it.qty)}</td>
                <td className="py-2.5 text-right tabular-nums">{fmtRate(it.rate)}</td>
                <td className="py-2.5 text-right tabular-nums">{fmtMoney(it.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-4 flex justify-end">
          <table className="w-72 text-sm">
            <tbody>
              <tr>
                <td className="py-1 text-gray-600">Sub Total</td>
                <td className="py-1 text-right tabular-nums">{fmtMoney(po.totalAmount)}</td>
              </tr>
              {po.taxPercent != null && po.taxPercent > 0 && (
                <tr>
                  <td className="py-1 text-gray-600">Tax / VAT ({po.taxPercent}%)</td>
                  <td className="py-1 text-right tabular-nums">{fmtMoney(po.taxAmount)}</td>
                </tr>
              )}
              <tr className="bg-[#2f4b8f] text-white">
                <td className="px-2 py-1.5 font-semibold">Total</td>
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                  {fmtMoney(po.grandTotal)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {po.remarks && (
          <div className="pt-6">
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Notes / Terms
            </p>
            <p className="mt-0.5 text-gray-700">{po.remarks}</p>
          </div>
        )}

        <div className="mt-16 grid grid-cols-2 gap-8 text-xs text-gray-600">
          <div className="border-t pt-2">
            Authorised signatory — {COMPANY.name}
            {po.approvedBy ? ` (${po.approvedBy})` : ""}
          </div>
          <div className="border-t pt-2">Supplier acknowledgement</div>
        </div>
      </div>
    </div>
  );
}
