"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtQty } from "@/lib/format";
import { COMPANY } from "@/lib/company";
import { useStockEntry } from "./queries";

const TITLE: Record<string, string> = {
  MATERIAL_TRANSFER: "Stock Transfer Note",
  MATERIAL_ISSUE: "Material Issue Slip",
  MATERIAL_RECEIPT: "Goods Receipt Note",
  MANUFACTURE: "Production Entry",
  REPACK: "Repack Note",
};

// Print-ready movement slip for a Stock Entry — a transfer note / material
// issue slip to send or sign off with the goods. "Download PDF" → browser
// print → Save as PDF; toolbar hidden on print.
export function StockEntrySlip({ id }: { id: string }) {
  const { data: e, isLoading } = useStockEntry(id);
  if (isLoading || !e) return <Skeleton className="h-96 w-full" />;

  const title = TITLE[e.purpose] ?? "Stock Entry";
  const printedOn = new Date().toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const postedOn = new Date(e.postingAt).toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const totalQty = e.items.reduce((s, i) => s + i.qty, 0);
  const isTransfer = e.purpose === "MATERIAL_TRANSFER";

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href={`/stock/stock-entry/${e.id}`}>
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
            <h1 className="text-lg font-bold">{COMPANY.name}</h1>
            {COMPANY.addressLines.map((l, i) => (
              <p key={i} className="text-xs text-gray-500">
                {l}
              </p>
            ))}
            {COMPANY.gstin && (
              <p className="mt-1 text-xs text-gray-500">GSTIN: {COMPANY.gstin}</p>
            )}
          </div>
          <div className="text-right">
            <h2 className="text-xl font-bold tracking-wide">{title}</h2>
            <p className="text-base font-semibold">{e.name}</p>
            <p className="text-xs text-gray-500">Date: {postedOn}</p>
            <p className="text-xs text-gray-500">Status: {e.status}</p>
          </div>
        </div>

        {/* From / To + reference */}
        <div className="grid grid-cols-2 gap-4 py-4">
          <div>
            <p className="text-[11px] tracking-wide text-gray-500 uppercase">
              {isTransfer ? "From warehouse" : "Issued from"}
            </p>
            <p className="mt-0.5 font-medium">{e.fromWarehouse ?? "—"}</p>
          </div>
          <div>
            <p className="text-[11px] tracking-wide text-gray-500 uppercase">
              {isTransfer ? "To warehouse" : "Purpose"}
            </p>
            <p className="mt-0.5 font-medium">
              {isTransfer ? (e.toWarehouse ?? "—") : (e.remarks ?? title)}
            </p>
          </div>
          {e.referenceNo && (
            <div>
              <p className="text-[11px] tracking-wide text-gray-500 uppercase">
                Reference
              </p>
              <p className="mt-0.5 font-medium">{e.referenceNo}</p>
            </div>
          )}
        </div>

        {/* Items */}
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-y text-left text-xs text-gray-600">
              <th className="p-2 font-semibold">#</th>
              <th className="p-2 font-semibold">Item Code</th>
              <th className="p-2 font-semibold">Description</th>
              <th className="p-2 font-semibold">Batch / note</th>
              <th className="p-2 text-right font-semibold">Qty</th>
              <th className="p-2 font-semibold">UOM</th>
            </tr>
          </thead>
          <tbody>
            {e.items.map((it, i) => (
              <tr key={it.id} className="border-b">
                <td className="p-2 text-gray-500">{i + 1}</td>
                <td className="p-2 font-mono text-xs">{it.itemCode}</td>
                <td className="p-2">{it.itemName}</td>
                <td className="p-2 text-xs text-gray-500">
                  {it.batchNo || it.note || "—"}
                </td>
                <td className="p-2 text-right tabular-nums">{fmtQty(it.qty)}</td>
                <td className="p-2">{it.uom}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 font-semibold">
              <td className="p-2" colSpan={4}>
                Total
              </td>
              <td className="p-2 text-right tabular-nums">{fmtQty(totalQty)}</td>
              <td className="p-2" />
            </tr>
          </tfoot>
        </table>

        {/* Signatures */}
        <div className="mt-10 grid grid-cols-2 gap-8">
          <div className="border-t pt-1 text-xs text-gray-500">
            Issued by
          </div>
          <div className="border-t pt-1 text-right text-xs text-gray-500">
            Received by
          </div>
        </div>
        <p className="mt-6 text-center text-[11px] text-gray-400">
          Printed: {printedOn} · computer-generated document
        </p>
      </div>
    </div>
  );
}
