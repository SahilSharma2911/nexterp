"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Factory,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useCanWrite } from "@/components/session-context";
import { PageHeader } from "@/components/page-header";
import { DocStatusBadge } from "@/components/doc-status-badge";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty } from "@/lib/format";
import {
  usePlan,
  useCancelPlan,
  useDeletePlan,
  useGeneratePlan,
} from "./queries";

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value}</p>
    </div>
  );
}

function fmtDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString() : "—";
}

export function PlanDetail({ planId }: { planId: string }) {
  const canWrite = useCanWrite("manufacturing");
  const router = useRouter();
  const { data: p, isLoading } = usePlan(planId);
  const generate = useGeneratePlan();
  const cancel = useCancelPlan();
  const del = useDeletePlan();
  const [confirm, setConfirm] = useState<null | "cancel" | "delete">(null);

  if (isLoading || !p) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const isDraft = p.status === "DRAFT";
  const isCancelled = p.status === "CANCELLED";
  const pending = p.totalLines - p.generatedCount;

  return (
    <div className="space-y-6">
      <PageHeader
        title={p.name}
        subtitle={`${p.totalLines} line(s) · ${p.generatedCount} work order(s) generated`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DocStatusBadge status={p.status} />

            {canWrite && isDraft && (
              <Button asChild variant="outline">
                <Link href={`/manufacturing/production-plans/${p.id}/edit`}>
                  <Pencil className="size-4" />
                  Edit
                </Link>
              </Button>
            )}

            {canWrite && isDraft && (
              <Button
                variant="outline"
                className="text-destructive"
                onClick={() => setConfirm("delete")}
              >
                <Trash2 className="size-4" />
                Delete
              </Button>
            )}

            {canWrite && !isCancelled && pending > 0 && (
              <Button
                disabled={generate.isPending}
                onClick={() => generate.mutate(p.id)}
              >
                <Factory className="size-4" />
                {generate.isPending
                  ? "Generating…"
                  : `Generate ${pending} work order(s)`}
              </Button>
            )}

            {canWrite && !isCancelled && (
              <Button variant="destructive" onClick={() => setConfirm("cancel")}>
                Cancel plan
              </Button>
            )}
          </div>
        }
      />

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="From" value={fmtDate(p.fromDate)} />
          <Meta label="To" value={fmtDate(p.toDate)} />
          <Meta
            label="Material status"
            value={
              p.anyShortage ? (
                <span className="inline-flex items-center gap-1 text-red-600">
                  <AlertTriangle className="size-4" /> Short
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-600">
                  <CheckCircle2 className="size-4" /> All available
                </span>
              )
            }
          />
          <Meta label="Shortage value" value={fmtMoney(p.totalShortageValue)} />
          {p.remarks && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Remarks" value={p.remarks} />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Items to produce</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Finished Item</th>
                <th className="p-3 font-medium">BOM</th>
                <th className="p-3 text-right font-medium">Qty</th>
                <th className="p-3 font-medium">Work Order</th>
              </tr>
            </thead>
            <tbody>
              {p.items.map((it) => (
                <tr key={it.id} className="border-b last:border-0">
                  <td className="p-3">
                    <Link
                      href={`/stock/items/${it.itemId}`}
                      className="font-mono text-xs font-medium text-primary hover:underline"
                    >
                      {it.itemCode}
                    </Link>
                    <span className="ml-2 text-muted-foreground">
                      {it.itemName}
                    </span>
                  </td>
                  <td className="p-3">
                    {it.bomId ? (
                      <Link
                        href={`/manufacturing/bom/${it.bomId}`}
                        className="text-xs text-primary hover:underline"
                      >
                        {it.bomName ?? "BOM"}
                      </Link>
                    ) : (
                      <span className="text-xs text-red-600">No approved BOM</span>
                    )}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(it.qty)}
                  </td>
                  <td className="p-3">
                    {it.workOrderId ? (
                      <Link
                        href={`/manufacturing/work-order/${it.workOrderId}`}
                        className="text-xs text-primary hover:underline"
                      >
                        {it.workOrderName ?? "View"} ↗
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {p.requirements.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Aggregated material requirements
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Material</th>
                  <th className="p-3 text-right font-medium">Required</th>
                  <th className="p-3 text-right font-medium">Available</th>
                  <th className="p-3 text-right font-medium">Shortage</th>
                </tr>
              </thead>
              <tbody>
                {p.requirements.map((r) => (
                  <tr key={r.itemId} className="border-b last:border-0">
                    <td className="p-3">
                      <span className="font-mono text-xs">{r.itemCode}</span>
                      <span className="ml-2 text-muted-foreground">
                        {r.itemName}
                      </span>
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtQty(r.required)} {r.uom}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtQty(r.available)}
                    </td>
                    <td
                      className={cn(
                        "p-3 text-right font-medium tabular-nums",
                        r.shortage > 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-muted-foreground",
                      )}
                    >
                      {r.shortage > 0 ? fmtQty(r.shortage) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "delete"
                ? `Delete ${p.name}?`
                : `Cancel ${p.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "This permanently deletes the draft plan."
                : "This cancels the plan. Work orders already generated are not affected."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              disabled={del.isPending || cancel.isPending}
              onClick={(ev) => {
                ev.preventDefault();
                if (confirm === "delete") {
                  del.mutate(p.id, {
                    onSuccess: () => {
                      setConfirm(null);
                      router.push("/manufacturing/production-plans");
                    },
                  });
                } else {
                  cancel.mutate(p.id, { onSuccess: () => setConfirm(null) });
                }
              }}
            >
              {confirm === "delete" ? "Delete" : "Cancel plan"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
