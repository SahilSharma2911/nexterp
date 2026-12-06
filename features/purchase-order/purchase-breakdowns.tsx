import Link from "next/link";
import { Warehouse as WarehouseIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  SupplierBreakdownRow,
  WarehouseBreakdownRow,
} from "@/lib/services/purchase-order";

// Owner drill-downs on the Purchase Orders page: value by supplier (each links
// to that supplier's page — POs, receipts, payments) and which warehouse holds
// which PO's received goods.
export function PurchaseBreakdowns({
  bySupplier,
  byWarehouse,
}: {
  bySupplier: SupplierBreakdownRow[];
  byWarehouse: WarehouseBreakdownRow[];
}) {
  return (
    <div className="mb-6 grid gap-4 lg:grid-cols-2">
      {/* By supplier */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Purchases by supplier</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Supplier</th>
                <th className="p-3 text-right font-medium">Orders</th>
                <th className="p-3 text-right font-medium">Value</th>
                <th className="p-3 text-right font-medium">Received</th>
                <th className="p-3 text-right font-medium">Pending</th>
              </tr>
            </thead>
            <tbody>
              {bySupplier.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-muted-foreground">
                    No purchase orders yet.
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
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {s.orders}
                    {s.open > 0 && (
                      <span className="ml-1 text-xs text-amber-600">({s.open} open)</span>
                    )}
                  </td>
                  <td className="p-3 text-right tabular-nums">{fmtMoney(s.totalValue)}</td>
                  <td className="p-3 text-right tabular-nums text-emerald-600">
                    {fmtMoney(s.received)}
                  </td>
                  <td
                    className={cn(
                      "p-3 text-right tabular-nums",
                      s.pending > 0 && "text-amber-700",
                    )}
                  >
                    {fmtMoney(s.pending)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* By warehouse */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <WarehouseIcon className="size-4" /> Received goods by warehouse
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {byWarehouse.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nothing received into stock yet.
            </p>
          )}
          {byWarehouse.map((w) => (
            <div key={w.id}>
              <div className="flex items-center justify-between">
                <Link
                  href={`/stock/warehouses/${w.id}`}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  {w.name}
                </Link>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {fmtMoney(w.totalValue)}
                </span>
              </div>
              <ul className="mt-1 divide-y rounded-md border">
                {w.pos.map((p) => (
                  <li
                    key={`${w.id}-${p.id ?? "standalone"}`}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm"
                  >
                    {p.id ? (
                      <Link
                        href={`/buying/purchase-order/${p.id}`}
                        className="truncate font-mono text-xs text-primary hover:underline"
                      >
                        {p.name}
                      </Link>
                    ) : (
                      <span className="truncate font-mono text-xs text-muted-foreground">
                        {p.name}
                      </span>
                    )}
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {fmtQty(p.qty)} units · {fmtMoney(p.value)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
