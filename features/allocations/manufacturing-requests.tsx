"use client";

import Link from "next/link";
import { ClipboardList, Plus, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ShoppingCart } from "lucide-react";
import { fmtQty, fmtDateTime } from "@/lib/format";
import { useCanWrite } from "@/components/session-context";
import { useApproverLabel } from "@/features/approvals/queries";
import { useManufacturingRequests, useProcurementRequests } from "./queries";

const DECIDED = new Set(["APPROVED", "PARTIALLY_APPROVED", "FULFILLED", "REJECTED"]);

const STATUS_TONE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  APPROVED: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  PARTIALLY_APPROVED: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  FULFILLED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  REJECTED: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  CANCELLED: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};
const label = (s: string) => s.replace(/_/g, " ").toLowerCase();

// Manufacturing-specific view of material requests — the MANUFACTURING-channel
// requests production teams raise to pull stock into their store. The universal
// Approvals page carries every channel; this is the shop-floor lens.
export function ManufacturingRequests() {
  const { data: rows = [], isLoading } = useManufacturingRequests();
  const { data: procurement = [], isLoading: procLoading } = useProcurementRequests();
  const canWrite = useCanWrite("manufacturing");
  const approver = useApproverLabel("stock");

  return (
    <div className="space-y-6">
      {/* ── Procurement requests (→ Purchasing) ───────────────────────── */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingCart className="size-4 text-muted-foreground" />
              Procurement requests
            </h3>
            <p className="text-xs text-muted-foreground">
              Raised here, they become a purchase requisition in{" "}
              <Link href="/buying/purchase-requisition" className="text-primary hover:underline">
                Purchase Requisition
              </Link>{" "}
              for Purchasing to buy.
            </p>
          </div>
          {canWrite && (
            <Button asChild size="sm">
              <Link href="/manufacturing/allocations/requests/new">
                <Plus className="size-4" /> New request
              </Link>
            </Button>
          )}
        </div>

        {procLoading ? (
          <Skeleton className="h-11 w-full" />
        ) : procurement.length === 0 ? (
          <Card>
            <CardContent className="p-5 text-sm text-muted-foreground">
              No procurement requests yet. Raise one for materials a team needs
              bought.
            </CardContent>
          </Card>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 text-left font-medium">Ref</th>
                  <th className="px-4 py-2.5 text-left font-medium">Team</th>
                  <th className="px-4 py-2.5 text-left font-medium">To</th>
                  <th className="px-4 py-2.5 text-right font-medium">Items</th>
                  <th className="px-4 py-2.5 text-right font-medium">Qty</th>
                  <th className="px-4 py-2.5 text-left font-medium">Status</th>
                  <th className="px-4 py-2.5 text-left font-medium">By</th>
                  <th className="px-4 py-2.5 text-left font-medium">Raised</th>
                </tr>
              </thead>
              <tbody>
                {procurement.map((r) => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/buying/purchase-requisition/${r.id}`}
                        className="font-mono text-xs text-primary hover:underline"
                      >
                        {r.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 font-medium">{r.teamName ?? "—"}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">Purchasing</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(r.itemCount)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(r.totalQty)}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant="secondary" className={`capitalize ${STATUS_TONE[r.status] ?? ""}`}>
                        {label(r.status)}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{r.createdBy ?? "—"}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{fmtDateTime(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Internal / independent requests (→ approver, via Approvals) ─── */}
      <section className="space-y-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <ClipboardList className="size-4 text-muted-foreground" />
            Internal requests
          </h3>
          <p className="text-xs text-muted-foreground">
            Independent requests to transfer stock we already hold — they go to{" "}
            <span className="font-medium text-foreground">{approver}</span> for
            approval, handled in{" "}
            <Link href="/approvals" className="text-primary hover:underline">
              Approvals
            </Link>
            . Not sent to procurement.{" "}
            {canWrite && (
              <Link
                href="/approvals/new?type=REQUEST_MATERIALS"
                className="text-primary hover:underline"
              >
                New independent request <ExternalLink className="inline size-3" />
              </Link>
            )}
          </p>
        </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <ClipboardList className="size-6 text-muted-foreground" />
            </span>
            <div>
              <p className="font-medium">No material requests yet</p>
              <p className="text-sm text-muted-foreground">
                Teams short on stock can raise one from a Work Order, or here.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                <th className="px-4 py-2.5 text-left font-medium">Ref</th>
                <th className="px-4 py-2.5 text-left font-medium">Team (requested for)</th>
                <th className="px-4 py-2.5 text-left font-medium">From</th>
                <th className="px-4 py-2.5 text-left font-medium">To / decided by</th>
                <th className="px-4 py-2.5 text-right font-medium">Items</th>
                <th className="px-4 py-2.5 text-right font-medium">Qty</th>
                <th className="px-4 py-2.5 text-left font-medium">Status</th>
                <th className="px-4 py-2.5 text-left font-medium">Raised</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b last:border-0 hover:bg-muted/30">
                  <td className="px-4 py-2.5">
                    <Link
                      href={`/manufacturing/allocations/requests/${r.id}`}
                      className="font-mono text-xs text-primary hover:underline"
                    >
                      {r.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="font-medium">{r.teamName ?? r.storeName ?? "—"}</span>
                    {r.requestedBy && (
                      <span className="block text-[11px] text-muted-foreground">
                        by {r.requestedBy}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">{r.sourceWarehouse}</td>
                  <td className="px-4 py-2.5">
                    {r.decidedBy && DECIDED.has(r.status) ? (
                      <span className="text-foreground">{r.decidedBy}</span>
                    ) : (
                      <span className="text-muted-foreground">→ {approver}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(r.lineCount)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(r.requestedQty)}</td>
                  <td className="px-4 py-2.5">
                    <Badge
                      variant="secondary"
                      className={`capitalize ${STATUS_TONE[r.status] ?? ""}`}
                    >
                      {label(r.status)}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">{fmtDateTime(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </section>
    </div>
  );
}
