"use client";

import Link from "next/link";
import { Boxes } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty } from "@/lib/format";
import { useWarehouseStock } from "./queries";

// What a single warehouse is holding right now — so a Super Admin can see
// exactly what stock a production store (or any store) has on hand, reserved
// and free. Shown on the warehouse detail page.
export function WarehouseStock({ warehouseId }: { warehouseId: string }) {
  const { data: rows = [], isLoading } = useWarehouseStock(warehouseId);
  const totalValue = rows.reduce((s, r) => s + r.stockValue, 0);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Boxes className="size-4 text-muted-foreground" />
          Stock in this store ({rows.length})
        </CardTitle>
        {rows.length > 0 && (
          <span className="text-xs text-muted-foreground">
            Total value:{" "}
            <span className="font-semibold text-foreground">
              {fmtMoney(totalValue)}
            </span>
          </span>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <p className="p-4 text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            No stock here yet. For a production store, materials appear once a
            &ldquo;For production&rdquo; request is approved and transferred in.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="p-3 text-left font-medium">Item</th>
                  <th className="p-3 text-right font-medium">On hand</th>
                  <th className="p-3 text-right font-medium">Reserved</th>
                  <th className="p-3 text-right font-medium">Available</th>
                  <th className="p-3 text-right font-medium">Value</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.itemId} className="border-b last:border-0">
                    <td className="p-3">
                      <Link
                        href={`/stock/items/${r.itemId}`}
                        className="text-primary hover:underline"
                      >
                        {r.itemCode} — {r.itemName}
                      </Link>
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtQty(r.onHand)}
                      {r.uom ? ` ${r.uom}` : ""}
                    </td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">
                      {fmtQty(r.reserved)}
                    </td>
                    <td className="p-3 text-right font-medium tabular-nums">
                      {fmtQty(r.available)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtMoney(r.stockValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
