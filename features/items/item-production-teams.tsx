"use client";

import Link from "next/link";
import { Factory } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtMoney, fmtQty } from "@/lib/format";
import { useItemProductionTeams } from "./queries";

// Allocation to production teams — how much of this item each production team
// currently holds in its store (what's been granted to production).
export function ItemProductionTeams({
  itemId,
  uom,
}: {
  itemId: string;
  uom?: string;
}) {
  const { data: rows = [], isLoading } = useItemProductionTeams(itemId);

  if (isLoading) return <Skeleton className="h-32 w-full" />;

  const total = rows.reduce((s, r) => s + r.onHand, 0);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Factory className="size-4 text-muted-foreground" />
          Allocated to production teams ({rows.length})
        </CardTitle>
        {rows.length > 0 && (
          <span className="text-xs text-muted-foreground">
            {fmtQty(total)}
            {uom ? ` ${uom}` : ""} across teams
          </span>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {rows.length === 0 ? (
          <p className="px-6 pb-6 text-sm text-muted-foreground">
            Not allocated to any production team yet. It&apos;s granted in via a
            &ldquo;For production&rdquo; request from a team&apos;s page.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y bg-muted/40 text-xs text-muted-foreground">
                  <th className="px-6 py-2.5 text-left font-medium">Team</th>
                  <th className="px-4 py-2.5 text-left font-medium">Store</th>
                  <th className="px-4 py-2.5 text-right font-medium">On hand</th>
                  <th className="px-6 py-2.5 text-right font-medium">Value</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.storeId} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-6 py-2.5 font-medium">
                      <Link
                        href={`/manufacturing/production-stores/${r.storeId}`}
                        className="text-primary hover:underline"
                      >
                        {r.teamName}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{r.storeName}</td>
                    <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                      {fmtQty(r.onHand)}
                      {uom ? ` ${uom}` : ""}
                    </td>
                    <td className="px-6 py-2.5 text-right tabular-nums">
                      {fmtMoney(r.value)}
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
