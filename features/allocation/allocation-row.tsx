"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import type { DealerAllocationRow } from "@/lib/services/dealer-stock";

// A whole-row link to the allocation detail. The dealer cell keeps its own link
// (stops propagation) so it can still jump to the dealer.
export function AllocationRow({ row: r }: { row: DealerAllocationRow }) {
  const router = useRouter();
  const allocate = r.direction === "ALLOCATE";
  return (
    <tr
      onClick={() => router.push(`/stock/allocation/${r.id}`)}
      className="cursor-pointer border-b transition-colors last:border-0 hover:bg-muted/40"
    >
      <td className="p-3">
        <span className="font-mono text-xs text-primary">{r.ref}</span>
      </td>
      <td className="p-3 whitespace-nowrap text-muted-foreground">{fmtDateTime(r.at)}</td>
      <td className="p-3">
        <Badge
          variant="outline"
          className={
            allocate
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
          }
        >
          {allocate ? "Allocated" : "Returned"}
        </Badge>
      </td>
      <td className="p-3">
        {r.dealerId ? (
          <Link
            href={`/dms/dealers/${r.dealerId}`}
            onClick={(e) => e.stopPropagation()}
            className="text-primary hover:underline"
          >
            {r.dealerName}
          </Link>
        ) : (
          (r.dealerName ?? "—")
        )}
      </td>
      <td className="p-3">{r.itemsLabel}</td>
      <td className="p-3 text-right tabular-nums">{fmtQty(r.qty)}</td>
      <td className="p-3 text-right tabular-nums">{fmtMoney(r.value)}</td>
      <td className="p-3 text-muted-foreground">{r.counterparty ?? "—"}</td>
      <td className="p-3 text-muted-foreground">{r.status}</td>
    </tr>
  );
}
