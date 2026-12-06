import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SalesCustomerRow } from "@/lib/services/sales-order";

// Owner drill-down on the Sales Orders page: value by customer (each links to
// that customer's record — orders, deliveries, receivables).
export function SalesBreakdowns({ byCustomer }: { byCustomer: SalesCustomerRow[] }) {
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="text-sm">Sales by customer</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y text-left text-xs text-muted-foreground">
              <th className="p-3 font-medium">Customer</th>
              <th className="p-3 text-right font-medium">Orders</th>
              <th className="p-3 text-right font-medium">Value</th>
              <th className="p-3 text-right font-medium">Delivered</th>
              <th className="p-3 text-right font-medium">Pending</th>
            </tr>
          </thead>
          <tbody>
            {byCustomer.length === 0 && (
              <tr>
                <td colSpan={5} className="p-4 text-center text-muted-foreground">
                  No sales orders yet.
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
                </td>
                <td className="p-3 text-right tabular-nums">
                  {c.orders}
                  {c.open > 0 && (
                    <span className="ml-1 text-xs text-amber-600">({c.open} open)</span>
                  )}
                </td>
                <td className="p-3 text-right tabular-nums">{fmtMoney(c.totalValue)}</td>
                <td className="p-3 text-right tabular-nums text-emerald-600">
                  {fmtMoney(c.delivered)}
                </td>
                <td
                  className={cn(
                    "p-3 text-right tabular-nums",
                    c.pending > 0 && "text-amber-700",
                  )}
                >
                  {fmtMoney(c.pending)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
