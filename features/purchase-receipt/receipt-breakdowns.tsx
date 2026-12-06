import Link from "next/link";
import { Warehouse as WarehouseIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  ReceiptSupplierRow,
  ReceiptWarehouseRow,
} from "@/lib/services/purchase-receipt";

// Owner drill-downs on the Purchase Receipt page: supplier delivery quality &
// completeness (each links to the supplier's record) and where the received
// material is physically stored.
export function ReceiptBreakdowns({
  bySupplier,
  byWarehouse,
}: {
  bySupplier: ReceiptSupplierRow[];
  byWarehouse: ReceiptWarehouseRow[];
}) {
  return (
    <div className="mb-6 grid gap-4 lg:grid-cols-2">
      {/* Supplier delivery quality & completeness */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Supplier delivery quality</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Supplier</th>
                <th className="p-3 text-right font-medium">Accepted</th>
                <th className="p-3 text-right font-medium">Rejected</th>
                <th className="p-3 text-right font-medium">Quarantine</th>
                <th className="p-3 text-right font-medium">Short</th>
              </tr>
            </thead>
            <tbody>
              {bySupplier.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-muted-foreground">
                    No goods received yet.
                  </td>
                </tr>
              )}
              {bySupplier.map((s) => (
                <tr key={s.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="p-3">
                    <Link
                      href={`/buying/suppliers/${s.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {s.name}
                    </Link>
                    <span className="ml-1 text-xs text-muted-foreground">
                      ({s.receipts} GRN)
                    </span>
                  </td>
                  <td className="p-3 text-right tabular-nums text-emerald-600">
                    {fmtQty(s.accepted)}
                  </td>
                  <td
                    className={cn(
                      "p-3 text-right tabular-nums",
                      s.rejected > 0 && "text-red-600",
                    )}
                  >
                    {fmtQty(s.rejected)}
                    {s.rejectionRate != null && s.rejectionRate > 0 && (
                      <span className="ml-1 text-xs">({s.rejectionRate}%)</span>
                    )}
                  </td>
                  <td
                    className={cn(
                      "p-3 text-right tabular-nums",
                      s.quarantine > 0 && "text-amber-700",
                    )}
                  >
                    {fmtQty(s.quarantine)}
                  </td>
                  <td
                    className={cn(
                      "p-3 text-right tabular-nums",
                      s.shortQty > 0 && "text-amber-700",
                    )}
                  >
                    {s.shortQty > 0 ? fmtQty(s.shortQty) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {bySupplier.some((s) => s.shortQty > 0) && (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              Short = quantity ordered on open POs not yet received (incomplete
              deliveries).
            </p>
          )}
        </CardContent>
      </Card>

      {/* Where received material is stored */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <WarehouseIcon className="size-4" /> Received material by warehouse
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {byWarehouse.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nothing received into stock yet.
            </p>
          )}
          {byWarehouse.map((w) => (
            <div key={w.id} className="flex items-center justify-between">
              <Link
                href={`/stock/warehouses/${w.id}`}
                className="text-sm font-medium text-primary hover:underline"
              >
                {w.name}
              </Link>
              <span className="text-xs tabular-nums text-muted-foreground">
                {fmtQty(w.acceptedQty)} units · {fmtMoney(w.value)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
