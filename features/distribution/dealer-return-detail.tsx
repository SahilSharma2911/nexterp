"use client";

import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  Wallet,
  Package,
  User,
  Clock,
  Undo2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import { useDealerReturn } from "./queries";
import { DealerReturnReviewActions } from "./dealer-return-review-actions";

const REPLACEMENT_MSG: Record<string, string> = {
  REPLACING_TO_DIST: "in transit to the distributor",
  AT_DISTRIBUTOR: "received by the distributor — awaiting forward to the dealer",
  REPLACING_TO_DEALER: "in transit to the dealer",
  COMPLETE: "received by the dealer — return complete",
};

export function DealerReturnDetail({ id }: { id: string }) {
  const { data: r, isLoading, isError, refetch } = useDealerReturn(id);

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError) notFound();
  if (!r) return null;

  const stats = [
    { label: "Items", value: fmtQty(r.lines.length), Icon: Package, chip: "bg-blue-50 text-blue-600 ring-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/20" },
    { label: "Units returned", value: fmtQty(r.units), Icon: Boxes, chip: "bg-violet-50 text-violet-600 ring-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/20" },
    { label: "Value returned", value: fmtMoney(r.totalValue), Icon: Wallet, chip: "bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/20" },
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/stock/item-requests?tab=returns"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Distribution · Returns
      </Link>

      {r.status === "Pending" ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <span className="font-medium">Awaiting review</span> — Store / Admin
          will accept this (
          {r.writeOff ? "scrapping it, optionally with a replacement" : "returning it to stock"})
          or reject it. No stock moves until then.
        </div>
      ) : r.status === "Accepted" ? (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <span className="font-medium">Accepted</span> by Store / Admin —{" "}
          {r.writeOff ? "written off (out of inventory)" : "returned to stock"}.
        </div>
      ) : (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <span className="font-medium">Rejected</span> by Store / Admin —
          nothing moved; it stays with the dealer.
        </div>
      )}

      {/* Replacement progress — where the fresh unit currently is. */}
      {r.replacementStage && REPLACEMENT_MSG[r.replacementStage] && (
        <div className="rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
          <span className="font-medium">Replacement</span> —{" "}
          {REPLACEMENT_MSG[r.replacementStage]}
          {r.viaDistributor && " (routed via the distributor)"}
        </div>
      )}

      <DealerReturnReviewActions
        id={r.id}
        status={r.status}
        writeOff={r.writeOff}
        onDone={() => refetch()}
      />

      <div className="rounded-2xl border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-muted-foreground">{r.name}</p>
            <h1 className="mt-0.5 flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight">
              <Undo2 className="size-6 text-muted-foreground" /> Return
              {r.reason && <Badge variant="secondary">{r.reason}</Badge>}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{r.dealerName ?? r.fromStore ?? "—"}</span>
              <ArrowRight className="size-3.5" />
              <span className="font-medium text-foreground">{r.destination ?? "—"}</span>
            </p>
          </div>
          <div className="space-y-1 text-right text-xs text-muted-foreground">
            <p className="flex items-center justify-end gap-1.5">
              <Clock className="size-3.5" /> {fmtDateTime(r.postingAt)}
            </p>
            {r.createdBy && (
              <p className="flex items-center justify-end gap-1.5">
                <User className="size-3.5" /> {r.createdBy}
              </p>
            )}
          </div>
        </div>
        {r.remarks && (
          <p className="mt-4 rounded-lg bg-muted/40 px-3 py-2 text-sm whitespace-pre-line text-muted-foreground">
            {r.remarks}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((st) => (
          <Card key={st.label}>
            <CardContent className="flex items-center gap-3.5 p-4">
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${st.chip}`}>
                <st.Icon className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-muted-foreground">{st.label}</p>
                <p className="text-[22px] font-bold leading-tight tabular-nums">{st.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Package className="size-4 text-muted-foreground" />
            What was returned · {r.lines.length} item(s)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y bg-muted/40 text-xs text-muted-foreground">
                  <th className="px-6 py-2.5 text-left font-medium">Item</th>
                  <th className="px-4 py-2.5 text-right font-medium">Qty</th>
                  <th className="px-4 py-2.5 text-right font-medium">Rate</th>
                  <th className="px-6 py-2.5 text-right font-medium">Value</th>
                </tr>
              </thead>
              <tbody>
                {r.lines.map((l) => (
                  <tr key={l.itemId} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-6 py-2.5">
                      <Link href={`/stock/items/${l.itemId}`} className="text-primary hover:underline">
                        {l.itemName}
                      </Link>
                      <span className="ml-1 font-mono text-xs text-muted-foreground">{l.itemCode}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(l.qty)} {l.uom}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtMoney(l.valuationRate)}</td>
                    <td className="px-6 py-2.5 text-right font-medium tabular-nums">{fmtMoney(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t bg-muted/20 font-medium">
                  <td className="px-6 py-2.5">Total</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(r.units)}</td>
                  <td />
                  <td className="px-6 py-2.5 text-right tabular-nums">{fmtMoney(r.totalValue)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
