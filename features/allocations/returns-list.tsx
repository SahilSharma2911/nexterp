"use client";

import Link from "next/link";
import { Undo2, Plus, ArrowRight, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import { useCanWrite } from "@/components/session-context";
import { useReturns, useAcceptReturn, useRejectReturn } from "./queries";

const STATUS_TONE: Record<string, string> = {
  Pending: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  Accepted: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  Rejected: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

export function ReturnsList() {
  const { data: rows = [], isLoading } = useReturns();
  const canWrite = useCanWrite("manufacturing");
  const canReview = useCanWrite("stock"); // Stock/Admin accept or reject
  const accept = useAcceptReturn();
  const reject = useRejectReturn();

  if (isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Materials a team sends back from its store — Stock / Admin reviews and
        accepts each (stock moves only on acceptance; damaged returns are
        scrapped).
      </p>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <Undo2 className="size-6 text-muted-foreground" />
            </span>
            <div>
              <p className="font-medium">No returns yet</p>
              <p className="text-sm text-muted-foreground">
                Send excess or damaged materials back out of a team&apos;s store.
              </p>
            </div>
            {canWrite && (
              <Button asChild>
                <Link href="/manufacturing/allocations/returns/new">
                  <Plus className="size-4" /> New return
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                <th className="px-4 py-2.5 text-left font-medium">Ref</th>
                <th className="px-4 py-2.5 text-left font-medium">Team</th>
                <th className="px-4 py-2.5 text-left font-medium">Disposition</th>
                <th className="px-4 py-2.5 text-left font-medium">Reason</th>
                <th className="px-4 py-2.5 text-right font-medium">Units</th>
                <th className="px-4 py-2.5 text-right font-medium">Value</th>
                <th className="px-4 py-2.5 text-left font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const pending = r.status === "Pending";
                const busy = accept.isPending || reject.isPending;
                return (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/manufacturing/allocations/returns/${r.id}`}
                        className="font-mono text-xs text-primary hover:underline"
                      >
                        {r.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 font-medium">{r.teamName ?? "—"}</td>
                    <td className="px-4 py-2.5">
                      {r.writeOff ? (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                          Scrap / write-off
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <ArrowRight className="size-3.5" />
                          {r.destination ?? "—"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {r.reason ? <Badge variant="secondary">{r.reason}</Badge> : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(r.units)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtMoney(r.totalValue)}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant="secondary" className={STATUS_TONE[r.status] ?? ""}>
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {pending && canReview ? (
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => accept.mutate({ id: r.id })}
                          >
                            <Check className="size-3.5" /> Accept
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            disabled={busy}
                            onClick={() => reject.mutate({ id: r.id })}
                          >
                            <X className="size-3.5" />
                          </Button>
                        </div>
                      ) : pending ? (
                        <span className="text-xs text-muted-foreground">awaiting Stock</span>
                      ) : (
                        <span className="text-xs text-muted-foreground">{fmtDateTime(r.postingAt)}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
