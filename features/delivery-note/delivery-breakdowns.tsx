import Link from "next/link";
import { Warehouse as WarehouseIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty } from "@/lib/format";
import type {
  DeliveryCustomerRow,
  DeliveryWarehouseRow,
} from "@/lib/services/delivery-note";

// Owner drill-downs on the Delivery Notes page: shipments by customer (each
// links to the customer record) and dispatched value by warehouse.
export function DeliveryBreakdowns({
  byCustomer,
  byWarehouse,
}: {
  byCustomer: DeliveryCustomerRow[];
  byWarehouse: DeliveryWarehouseRow[];
}) {
  return (
    <div className="mb-6 grid gap-4 lg:grid-cols-2">
      {/* Shipments by customer */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Shipments by customer</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Customer</th>
                <th className="p-3 text-right font-medium">Units</th>
                <th className="p-3 text-right font-medium">Value</th>
                <th className="p-3 text-right font-medium">Delivered</th>
              </tr>
            </thead>
            <tbody>
              {byCustomer.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-muted-foreground">
                    No shipments yet.
                  </td>
                </tr>
              )}
              {byCustomer.map((c) => (
                <tr key={c.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="p-3">
                    <Link
                      href={`/selling/customers/${c.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {c.name}
                    </Link>
                    <span className="ml-1 text-xs text-muted-foreground">
                      ({c.notes} DN)
                    </span>
                  </td>
                  <td className="p-3 text-right tabular-nums">{fmtQty(c.units)}</td>
                  <td className="p-3 text-right tabular-nums">{fmtMoney(c.value)}</td>
                  <td className="p-3 text-right tabular-nums text-emerald-600">
                    {c.delivered}/{c.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Dispatched from warehouse */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <WarehouseIcon className="size-4" /> Dispatched by warehouse
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {byWarehouse.length === 0 && (
            <p className="text-sm text-muted-foreground">Nothing dispatched yet.</p>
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
                {fmtQty(w.units)} units · {fmtMoney(w.value)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
