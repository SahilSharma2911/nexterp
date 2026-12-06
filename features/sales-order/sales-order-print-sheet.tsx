"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtMoney, fmtQty, fmtRate } from "@/lib/format";
import { Barcode } from "@/components/barcode";
import { COMPANY } from "@/lib/company";
import type { SalesOrderPrintData } from "@/lib/services/sales-order";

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

// Print-ready Sales Order confirmation. "Download PDF" → browser print → Save
// as PDF; the pro-forma a customer receives before delivery. Selling-side
// mirror of the Purchase Order document.
export function SalesOrderPrintSheet({ id, so }: { id: string; so: SalesOrderPrintData }) {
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
          <Link href={`/selling/sales-order/${id}`}>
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
          SALES ORDER
        </h1>

        {/* Company (seller) + meta */}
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
                  <td className="pr-3 font-semibold text-gray-600">SO No</td>
                  <td className="text-right font-medium">{so.name}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Date</td>
                  <td className="text-right">{dateStr(so.postingAt)}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Delivery by</td>
                  <td className="text-right">{dateStr(so.deliveryDate)}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Status</td>
                  <td className="text-right">{so.approvalStatus}</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-2 flex justify-end">
              <Barcode value={so.name} height={34} />
            </div>
          </div>
        </div>

        {/* Customer + ship-from */}
        <div className="mt-6 grid grid-cols-2 gap-6">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Customer
            </p>
            <p className="mt-0.5 font-semibold">{so.customer.name}</p>
            <Addr lines={[so.customer.address]} />
            {so.customer.phone && <p className="text-gray-600">{so.customer.phone}</p>}
            {so.customer.email && <p className="text-gray-600">{so.customer.email}</p>}
            {so.customer.gstin && (
              <p className="text-gray-600">GSTIN: {so.customer.gstin}</p>
            )}
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Fulfilled from
            </p>
            <p className="mt-0.5 font-semibold">{so.shipFrom.name}</p>
            <Addr lines={[so.shipFrom.address]} />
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
            {so.items.map((it) => (
              <tr key={it.id} className="border-b align-top">
                <td className="py-2.5">
                  <p className="font-semibold">{it.itemName}</p>
                  <p className="text-xs text-gray-500">{it.itemCode}</p>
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
                <td className="py-1 text-right tabular-nums">{fmtMoney(so.totalAmount)}</td>
              </tr>
              {so.discountAmount > 0 && (
                <tr>
                  <td className="py-1 text-gray-600">
                    Discount{so.discountPct ? ` (${so.discountPct}%)` : ""}
                  </td>
                  <td className="py-1 text-right tabular-nums">
                    −{fmtMoney(so.discountAmount)}
                  </td>
                </tr>
              )}
              {so.taxPercent != null && so.taxPercent > 0 && (
                <tr>
                  <td className="py-1 text-gray-600">Tax / VAT ({so.taxPercent}%)</td>
                  <td className="py-1 text-right tabular-nums">{fmtMoney(so.taxAmount)}</td>
                </tr>
              )}
              <tr className="bg-[#2f4b8f] text-white">
                <td className="px-2 py-1.5 font-semibold">Total</td>
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                  {fmtMoney(so.grandTotal)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {so.remarks && (
          <div className="pt-6">
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Notes / Terms
            </p>
            <p className="mt-0.5 text-gray-700">{so.remarks}</p>
          </div>
        )}

        <div className="mt-16 grid grid-cols-2 gap-8 text-xs text-gray-600">
          <div className="border-t pt-2">
            For {COMPANY.name}
            {so.approvedBy ? ` (${so.approvedBy})` : ""}
          </div>
          <div className="border-t pt-2">Customer acceptance</div>
        </div>
      </div>
    </div>
  );
}
