"use client";

import Link from "next/link";
import { Warehouse } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty } from "@/lib/format";
import { useItemStock } from "./queries";

// Per-warehouse stock positions for an item — on-hand, reserved, available,
// ordered, projected — shown on the Item detail page.
export function ItemStock({ itemId }: { itemId: string }) {
  const { data, isLoading } = useItemStock(itemId);

  if (isLoading) return <Skeleton className="h-32 w-full" />;

  const rows = data ?? [];
  const totals = rows.reduce(
    (t, r) => ({
      onHand: t.onHand + r.onHand,
      reserved: t.reserved + r.reserved,
      available: t.available + r.available,
      stockValue: t.stockValue + r.stockValue,
    }),
    { onHand: 0, reserved: 0, available: 0, stockValue: 0 },
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Warehouse className="size-4 text-muted-foreground" />
          Stock positions {rows.length ? `(${rows.length})` : ""}
        </CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        {rows.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted-foreground">
            No stock on hand in any warehouse.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Warehouse</th>
                <th className="p-3 text-right font-medium">On hand</th>
                <th className="p-3 text-right font-medium">Reserved</th>
                <th className="p-3 text-right font-medium">Available</th>
                <th className="p-3 text-right font-medium">Ordered</th>
                <th className="p-3 text-right font-medium">Projected</th>
                <th className="p-3 text-right font-medium">Value</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.warehouseId} className="border-b last:border-0">
                  <td className="p-3">
                    <Link
                      href={`/stock/warehouses/${r.warehouseId}`}
                      className="text-primary hover:underline"
                    >
                      {r.warehouse}
                    </Link>
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(r.onHand)}
                  </td>
                  <td
                    className={cn(
                      "p-3 text-right tabular-nums",
                      r.reserved > 0
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-muted-foreground",
                    )}
                  >
                    {r.reserved > 0 ? fmtQty(r.reserved) : "—"}
                  </td>
                  <td
                    className={cn(
                      "p-3 text-right font-medium tabular-nums",
                      r.available <= 0 && "text-muted-foreground",
                    )}
                  >
                    {fmtQty(r.available)}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {r.ordered > 0 ? fmtQty(r.ordered) : "—"}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(r.projected)}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtMoney(r.stockValue)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t font-medium">
                <td className="p-3 text-right">Total</td>
                <td className="p-3 text-right tabular-nums">
                  {fmtQty(totals.onHand)}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {totals.reserved > 0 ? fmtQty(totals.reserved) : "—"}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {fmtQty(totals.available)}
                </td>
                <td className="p-3" />
                <td className="p-3" />
                <td className="p-3 text-right tabular-nums">
                  {fmtMoney(totals.stockValue)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
