import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtQty, fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ItemMovementRow = {
  id: string;
  postingAt: string;
  warehouseId: string;
  warehouse: string;
  voucherType: string;
  voucherNo: string;
  voucherHref: string | null;
  actualQty: number;
  qtyAfterTransaction: number;
  isCancelled: boolean;
};

// Per-item goods-movement log (M-3): every stock movement for this material,
// most recent first, each linking to the source document — so you can trace
// where it came from and how it is moving.
export function ItemMovements({ rows }: { rows: ItemMovementRow[] }) {
  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="text-sm">Stock Movements</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y text-left text-xs text-muted-foreground">
              <th className="p-3 font-medium">Date</th>
              <th className="p-3 font-medium">Movement</th>
              <th className="p-3 font-medium">Source</th>
              <th className="p-3 font-medium">Warehouse</th>
              <th className="p-3 text-right font-medium">In / Out</th>
              <th className="p-3 text-right font-medium">Balance</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const inbound = r.actualQty >= 0;
              return (
                <tr
                  key={r.id}
                  className={cn(
                    "border-b last:border-0",
                    r.isCancelled && "opacity-50 line-through",
                  )}
                >
                  <td className="p-3 whitespace-nowrap text-muted-foreground">
                    {fmtDateTime(r.postingAt)}
                  </td>
                  <td className="p-3">{r.voucherType}</td>
                  <td className="p-3">
                    {r.voucherHref ? (
                      <Link
                        href={r.voucherHref}
                        className="font-mono text-xs text-primary hover:underline"
                      >
                        {r.voucherNo}
                      </Link>
                    ) : (
                      <span className="font-mono text-xs text-muted-foreground">
                        {r.voucherNo}
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-muted-foreground">{r.warehouse}</td>
                  <td
                    className={cn(
                      "p-3 text-right font-medium tabular-nums",
                      inbound
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400",
                    )}
                  >
                    <span className="inline-flex items-center justify-end gap-1">
                      {inbound ? (
                        <ArrowDownRight className="size-3.5" />
                      ) : (
                        <ArrowUpRight className="size-3.5" />
                      )}
                      {inbound ? "+" : ""}
                      {fmtQty(r.actualQty)}
                    </span>
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(r.qtyAfterTransaction)}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  No stock movements yet for this item.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
