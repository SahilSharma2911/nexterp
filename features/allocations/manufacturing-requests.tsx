"use client";

import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtQty, fmtDateTime } from "@/lib/format";
import { useCanWrite } from "@/components/session-context";
import { useApproverLabel } from "@/features/approvals/queries";
import { useManufacturingRequests, useProcurementRequests } from "./queries";

const DECIDED = new Set(["APPROVED", "PARTIALLY_APPROVED", "FULFILLED", "REJECTED"]);

const STATUS_TONE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  APPROVED: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  PARTIALLY_APPROVED: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  PARTIALLY_ORDERED: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  ORDERED: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  FULFILLED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  REJECTED: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  CANCELLED: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};
const label = (s: string) => s.replace(/_/g, " ").toLowerCase();

type Row = {
  id: string;
  name: string;
  kind: "procurement" | "internal";
  team: string | null;
  to: string;
  items: number;
  qty: number;
  status: string;
  createdAt: string;
  href: string;
};

const KIND = {
  procurement: {
    label: "Procurement",
    hint: "Buy — via Purchasing",
    tone: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  },
  internal: {
    label: "Independent",
    hint: "Internal transfer — via Approvals",
    tone: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
} as const;

// One simple list of the material requests production teams raise. New ones go
// to Purchasing to procure (a purchase requisition); older internal requests
// (transfer stock we already hold) go to the approver. The "To" column shows
// which, so there's no jargon to decode.
export function ManufacturingRequests() {
  const { data: internal = [], isLoading: l1 } = useManufacturingRequests();
  const { data: procurement = [], isLoading: l2 } = useProcurementRequests();
  const canWrite = useCanWrite("manufacturing");
  const approver = useApproverLabel("stock");
  const isLoading = l1 || l2;

  const rows: Row[] = [
    ...procurement.map((r) => ({
      id: r.id,
      name: r.name,
      kind: "procurement" as const,
      team: r.teamName,
      to: "Purchasing",
      items: r.itemCount,
      qty: r.totalQty,
      status: r.status,
      createdAt: r.createdAt,
      href: `/manufacturing/allocations/requisitions/${r.id}`,
    })),
    ...internal.map((r) => ({
      id: r.id,
      name: r.name,
      kind: "internal" as const,
      team: r.teamName ?? r.storeName,
      to: r.decidedBy && DECIDED.has(r.status) ? r.decidedBy : approver,
      items: r.lineCount,
      qty: r.requestedQty,
      status: r.status,
      createdAt: r.createdAt,
      href: `/manufacturing/allocations/requests/${r.id}`,
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Material requests your teams raise.{" "}
          {canWrite && (
            <>
              Need an internal transfer instead?{" "}
              <Link
                href="/approvals/new?type=REQUEST_MATERIALS"
                className="text-primary hover:underline"
              >
                Make an independent request
              </Link>
              .
            </>
          )}
        </p>
        {canWrite && (
          <Button asChild size="sm">
            <Link href="/manufacturing/allocations/requests/new">
              <Plus className="size-4" /> New request
            </Link>
          </Button>
        )}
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
              <p className="font-medium">No requests yet</p>
              <p className="text-sm text-muted-foreground">
                Raise a request for materials a team needs.
              </p>
            </div>
            {canWrite && (
              <Button asChild>
                <Link href="/manufacturing/allocations/requests/new">
                  <Plus className="size-4" /> New request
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
                <th className="px-4 py-2.5 text-left font-medium">Type</th>
                <th className="px-4 py-2.5 text-left font-medium">Team</th>
                <th className="px-4 py-2.5 text-left font-medium">To</th>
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
                      href={r.href}
                      className="font-mono text-xs text-primary hover:underline"
                    >
                      {r.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge
                      variant="secondary"
                      className={KIND[r.kind].tone}
                      title={KIND[r.kind].hint}
                    >
                      {KIND[r.kind].label}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 font-medium">{r.team ?? "—"}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{r.to}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(r.items)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(r.qty)}</td>
                  <td className="px-4 py-2.5">
                    <Badge variant="secondary" className={`capitalize ${STATUS_TONE[r.status] ?? ""}`}>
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
    </div>
  );
}
