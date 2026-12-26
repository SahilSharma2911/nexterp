"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import type { DealerAllocationRow } from "@/lib/services/dealer-stock";

// This dealer's stock allocations (parts / products) — each row opens the
// allocation detail; "View all" opens the filtered allocation history.
export function DealerAllocations({ dealerId }: { dealerId: string }) {
  const router = useRouter();
  const { data = [], isLoading } = useQuery({
    queryKey: ["dealer-allocations", dealerId],
    queryFn: async () =>
      (await api.get<DealerAllocationRow[]>(`/dealers/${dealerId}/allocations`))
        .data,
  });
  const rows = data.slice(0, 8);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <ArrowLeftRight className="size-4 text-muted-foreground" />
          Stock allocations
        </CardTitle>
        {data.length > 0 && (
          <Link
            href={`/stock/allocation?dealer=${dealerId}`}
            className="text-xs text-primary hover:underline"
          >
            View all ({data.length})
          </Link>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            No stock allocated to this dealer yet.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Ref</th>
                <th className="p-3 font-medium">When</th>
                <th className="p-3 font-medium">Direction</th>
                <th className="p-3 font-medium">Items</th>
                <th className="p-3 text-right font-medium">Qty</th>
                <th className="p-3 text-right font-medium">Value</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => router.push(`/stock/allocation/${r.id}`)}
                  className="cursor-pointer border-b transition-colors last:border-0 hover:bg-muted/40"
                >
                  <td className="p-3 font-mono text-xs text-primary">{r.ref}</td>
                  <td className="p-3 whitespace-nowrap text-muted-foreground">
                    {fmtDateTime(r.at)}
                  </td>
                  <td className="p-3">
                    <Badge
                      variant="outline"
                      className={
                        r.direction === "ALLOCATE"
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                      }
                    >
                      {r.direction === "ALLOCATE" ? "Allocated" : "Returned"}
                    </Badge>
                  </td>
                  <td className="p-3">{r.itemsLabel}</td>
                  <td className="p-3 text-right tabular-nums">{fmtQty(r.qty)}</td>
                  <td className="p-3 text-right tabular-nums">{fmtMoney(r.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
