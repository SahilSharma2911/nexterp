"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtMoney } from "@/lib/format";
import { COMPANY } from "@/lib/company";
import { useSalesInvoice } from "./queries";

// A clean, print-ready Tax Invoice. The toolbar is hidden on print (globals
// @media print) and "Download PDF" opens the browser print dialog → Save as
// PDF. Give the resulting sheet to the customer.
export function InvoicePrintSheet({ id }: { id: string }) {
  const { data: inv, isLoading } = useSalesInvoice(id);
  if (isLoading || !inv) return <Skeleton className="h-96 w-full" />;

  const printedOn = new Date().toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const fmtDate = (s: string | null) =>
    s
      ? new Date(s).toLocaleDateString("en-IN", {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "—";
  const paid = inv.total - inv.outstanding;

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href={`/accounts/sales-invoice/${inv.id}`}>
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
        {/* Header: company (left) + invoice meta (right) */}
        <div className="flex items-start justify-between border-b pb-4">
          <div>
            <h1 className="text-lg font-bold">{COMPANY.name}</h1>
            {COMPANY.addressLines.map((l, i) => (
              <p key={i} className="text-xs text-gray-500">
                {l}
              </p>
            ))}
            <p className="mt-1 text-xs text-gray-500">
              {COMPANY.phone} · {COMPANY.email}
            </p>
            {COMPANY.gstin && (
              <p className="text-xs text-gray-500">GSTIN: {COMPANY.gstin}</p>
            )}
          </div>
          <div className="text-right">
            <h2 className="text-xl font-bold tracking-wide">TAX INVOICE</h2>
            <p className="text-base font-semibold">{inv.name}</p>
            <p className="text-xs text-gray-500">Date: {fmtDate(inv.postingAt)}</p>
            {inv.dueDate && (
              <p className="text-xs text-gray-500">Due: {fmtDate(inv.dueDate)}</p>
            )}
            <p className="text-xs text-gray-500">Status: {inv.status}</p>
          </div>
        </div>

        {/* Bill to */}
        <div className="py-4">
          <p className="text-[11px] tracking-wide text-gray-500 uppercase">
            Bill To
          </p>
          <p className="mt-0.5 text-base font-medium">{inv.customer}</p>
        </div>

        {/* Line items */}
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-y text-left text-xs text-gray-600">
              <th className="p-2 font-semibold">#</th>
              <th className="p-2 font-semibold">Item Code</th>
              <th className="p-2 font-semibold">Description</th>
              <th className="p-2 text-right font-semibold">Qty</th>
              <th className="p-2 text-right font-semibold">Rate</th>
              <th className="p-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {inv.items.map((it, i) => (
              <tr key={it.id} className="border-b">
                <td className="p-2 text-gray-500">{i + 1}</td>
                <td className="p-2 font-mono text-xs">{it.itemCode}</td>
                <td className="p-2">{it.itemName}</td>
                <td className="p-2 text-right tabular-nums">{it.qty}</td>
                <td className="p-2 text-right tabular-nums">{fmtMoney(it.rate)}</td>
                <td className="p-2 text-right tabular-nums">
                  {fmtMoney(it.amount)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 font-semibold">
              <td className="p-2" colSpan={5}>
                Total
              </td>
              <td className="p-2 text-right tabular-nums">
                {fmtMoney(inv.total)}
              </td>
            </tr>
            {paid > 0 && (
              <tr>
                <td className="p-2 text-gray-500" colSpan={5}>
                  Paid
                </td>
                <td className="p-2 text-right tabular-nums text-gray-500">
                  {fmtMoney(paid)}
                </td>
              </tr>
            )}
            <tr className="font-semibold">
              <td className="p-2" colSpan={5}>
                Amount Due
              </td>
              <td className="p-2 text-right tabular-nums">
                {fmtMoney(inv.outstanding)}
              </td>
            </tr>
          </tfoot>
        </table>

        {inv.remarks && (
          <p className="mt-4 text-xs text-gray-500">
            <span className="font-semibold">Remarks:</span> {inv.remarks}
          </p>
        )}

        <div className="mt-8 flex items-end justify-between">
          <p className="text-[11px] text-gray-400">Printed: {printedOn}</p>
          <div className="text-right">
            <div className="mt-6 border-t pt-1 text-xs text-gray-500">
              Authorised Signatory
            </div>
          </div>
        </div>
        <p className="mt-6 text-center text-[11px] text-gray-400">
          This is a computer-generated invoice.
        </p>
      </div>
    </div>
  );
}
