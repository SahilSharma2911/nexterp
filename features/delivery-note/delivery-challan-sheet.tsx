"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtMoney, fmtQty } from "@/lib/format";
import { Barcode } from "@/components/barcode";
import { COMPANY } from "@/lib/company";
import type { DeliveryChallanData } from "@/lib/services/delivery-note";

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

// Print-ready Delivery Challan (dispatch note). "Download PDF" → browser print →
// Save as PDF; this is the document that travels with the goods to the customer.
// Selling-side mirror of the Goods Receipt Note.
export function DeliveryChallanSheet({
  id,
  dn,
}: {
  id: string;
  dn: DeliveryChallanData;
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
          <Link href={`/selling/delivery-note/${id}`}>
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
          DELIVERY CHALLAN
        </h1>

        {/* Company (consignor) + meta */}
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
                  <td className="pr-3 font-semibold text-gray-600">Challan No</td>
                  <td className="text-right font-medium">{dn.name}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Date</td>
                  <td className="text-right">{dateStr(dn.postingAt)}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Against SO</td>
                  <td className="text-right">{dn.soName || "—"}</td>
                </tr>
                <tr>
                  <td className="pr-3 font-semibold text-gray-600">Status</td>
                  <td className="text-right">{dn.deliveryStatus}</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-2 flex justify-end">
              <Barcode value={dn.name} height={34} />
            </div>
          </div>
        </div>

        {/* Consignee + ship-from */}
        <div className="mt-6 grid grid-cols-2 gap-6">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Deliver to (customer)
            </p>
            <p className="mt-0.5 font-semibold">{dn.customer.name}</p>
            <Addr lines={[dn.customer.address]} />
            {dn.customer.phone && <p className="text-gray-600">{dn.customer.phone}</p>}
            {dn.customer.gstin && (
              <p className="text-gray-600">GSTIN: {dn.customer.gstin}</p>
            )}
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Dispatched from
            </p>
            <p className="mt-0.5 font-semibold">{dn.shipFrom.name}</p>
            <Addr lines={[dn.shipFrom.address]} />
            {dn.destination && (
              <p className="text-gray-600">Destination: {dn.destination}</p>
            )}
          </div>
        </div>

        {/* Transport */}
        {(dn.transporter || dn.vehicleNo || dn.driverName) && (
          <div className="mt-4 flex flex-wrap gap-x-8 gap-y-1 rounded-md bg-gray-50 px-4 py-2 text-xs">
            {dn.transporter && (
              <span>
                <span className="text-gray-500">Transporter: </span>
                {dn.transporter}
              </span>
            )}
            {dn.vehicleNo && (
              <span>
                <span className="text-gray-500">Vehicle: </span>
                {dn.vehicleNo}
              </span>
            )}
            {dn.driverName && (
              <span>
                <span className="text-gray-500">Driver: </span>
                {dn.driverName}
              </span>
            )}
          </div>
        )}

        {/* Lines with per-unit identifiers */}
        <table className="mt-6 w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-[#2f4b8f] text-left text-xs text-gray-700">
              <th className="py-2 font-semibold">Item Details</th>
              <th className="py-2 text-right font-semibold">Qty</th>
              <th className="py-2 text-right font-semibold">Value</th>
            </tr>
          </thead>
          <tbody>
            {dn.items.map((it) => (
              <tr key={it.id} className="border-b align-top">
                <td className="py-2.5">
                  <p className="font-semibold">{it.itemName}</p>
                  <p className="text-xs text-gray-500">{it.itemCode}</p>
                  {(it.vin || it.motorSerial || it.batterySerial) && (
                    <p className="text-xs text-gray-500">
                      {[
                        it.vin ? `VIN: ${it.vin}` : null,
                        it.motorSerial ? `Motor: ${it.motorSerial}` : null,
                        it.batterySerial ? `Battery: ${it.batterySerial}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </td>
                <td className="py-2.5 text-right tabular-nums">
                  {fmtQty(it.qty)} {it.uom}
                </td>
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
                <td className="py-1 text-gray-600">Total Qty</td>
                <td className="py-1 text-right tabular-nums">{fmtQty(dn.totalQty)}</td>
              </tr>
              <tr className="bg-[#2f4b8f] text-white">
                <td className="px-2 py-1.5 font-semibold">Total Value</td>
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                  {fmtMoney(dn.totalAmount)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {dn.remarks && (
          <div className="pt-6">
            <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              Remarks
            </p>
            <p className="mt-0.5 text-gray-700">{dn.remarks}</p>
          </div>
        )}

        <div className="mt-16 grid grid-cols-2 gap-8 text-xs text-gray-600">
          <div className="border-t pt-2">Dispatched by — {COMPANY.name}</div>
          <div className="border-t pt-2">
            Received by — {dn.receivedBy || dn.customer.name}
          </div>
        </div>
      </div>
    </div>
  );
}
