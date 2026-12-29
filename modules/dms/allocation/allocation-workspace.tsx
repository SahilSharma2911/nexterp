"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  Factory,
  Workflow,
  Zap,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ActivityTimeline } from "@/components/activity-timeline";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import { FifoAgingCard } from "@/modules/dms/vehicles/fifo-aging-card";
import { useWarrantyPlanOptions } from "@/modules/dms/warranty-plans/queries";
import { FifoRulesCard } from "./fifo-rules";
import {
  ALLOCATION_STATUS_LABELS,
  PRIORITY_LABELS,
  type AllocationStatus,
} from "./schema";
import {
  useAllocationActivity,
  useAllocationPreview,
  useAllocationRequests,
  useAllocationRule,
  useCancelRequest,
  useCommitAllocation,
  useDeleteRequest,
  useSendToProduction,
  useUpdateRule,
} from "./queries";

const statusStyle: Record<AllocationStatus, string> = {
  PENDING: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  PARTIAL: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  FULFILLED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  CANCELLED: "bg-muted text-muted-foreground",
};

export function AllocationWorkspace() {
  const canWrite = useCanWrite("dms");
  const commit = useCommitAllocation();
  const [previewOpen, setPreviewOpen] = useState(false);

  return (
    <div className="space-y-4">
      {/* Auto-allocate — what the engine does + the one action */}
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
          <Workflow className="size-5" />
        </span>
        <div className="flex-1">
          <h2 className="text-sm font-semibold tracking-tight">Auto-allocate</h2>
          <p className="text-sm text-muted-foreground">
            Match in-stock vehicles to open dealer demand by your FIFO rules —
            preview before anything is committed.
          </p>
        </div>
        {canWrite && (
          <Button className="shrink-0" onClick={() => setPreviewOpen(true)}>
            <Zap className="size-4" />
            Run auto-allocate
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <RequestsCard canWrite={canWrite} />
          <FifoAgingCard showAllocationLink={false} />
          <ActivityCard />
        </div>
        <FifoRulesCard canWrite={canWrite} />
      </div>

      {canWrite && (
        <>
          <PreviewDialog
            open={previewOpen}
            onOpenChange={setPreviewOpen}
            committing={commit.isPending}
            onConfirm={(warrantyPlanId) =>
              commit.mutate(warrantyPlanId, {
                onSuccess: () => setPreviewOpen(false),
              })
            }
          />
        </>
      )}
    </div>
  );
}

type ReqAction = "cancel" | "delete" | "sendprod";

function RequestsCard({ canWrite }: { canWrite: boolean }) {
  const { data, isLoading } = useAllocationRequests();
  const cancel = useCancelRequest();
  const del = useDeleteRequest();
  const sendProd = useSendToProduction();
  const [confirm, setConfirm] = useState<{ id: string; name: string; action: ReqAction } | null>(null);

  const CONFIRM_META: Record<
    ReqAction,
    { title: string; description: string; label: string; destructive: boolean; run: (id: string) => Promise<unknown> }
  > = {
    cancel: {
      title: "Cancel this request?",
      description: "The dealer's demand will be marked cancelled. Nothing allocated so far is affected.",
      label: "Cancel request",
      destructive: true,
      run: (id) => cancel.mutateAsync(id),
    },
    delete: {
      title: "Delete this request?",
      description: "This permanently removes the request. This can't be undone.",
      label: "Delete request",
      destructive: true,
      run: (id) => del.mutateAsync(id),
    },
    sendprod: {
      title: "Send shortfall to Production?",
      description: "Raises a build request with the production team for the units this request is short.",
      label: "Send to Production",
      destructive: false,
      run: (id) => sendProd.mutateAsync(id),
    },
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="size-4 text-muted-foreground" />
          Allocation requests (demand)
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : !data || data.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            No requests yet. Raise them in Dealer Requests, then run auto-allocate.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] tracking-wider text-muted-foreground uppercase">
                  <th className="p-3 font-medium">Request</th>
                  <th className="p-3 font-medium">Dealer</th>
                  <th className="p-3 font-medium">Model</th>
                  <th className="p-3 text-right font-medium">Qty</th>
                  <th className="p-3 font-medium">Priority</th>
                  <th className="p-3 font-medium">Status</th>
                  {canWrite && <th className="w-10 p-3" />}
                </tr>
              </thead>
              <tbody>
                {data.map((r) => {
                  const open = r.status === "PENDING" || r.status === "PARTIAL";
                  return (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="p-3 font-mono text-xs">{r.name}</td>
                      <td className="p-3">
                        <Link
                          href={`/dms/dealers/${r.dealerId}`}
                          className="text-primary hover:underline"
                        >
                          {r.dealer}
                        </Link>
                        <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {r.dealerType === "DISTRIBUTOR" ? "Distributor" : "Dealer"}
                        </span>
                        {r.sentToProduction && (
                          <span className="ml-1 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                            → Production
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        {r.model}
                        {r.variant && (
                          <span className="text-muted-foreground">
                            {" "}
                            · {r.variant}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {r.qtyAllocated}/{r.qty}
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {PRIORITY_LABELS[r.priority] ?? r.priority}
                      </td>
                      <td className="p-3">
                        <span
                          className={cn(
                            "inline-flex rounded px-2 py-0.5 text-xs font-medium",
                            statusStyle[r.status],
                          )}
                        >
                          {ALLOCATION_STATUS_LABELS[r.status]}
                        </span>
                      </td>
                      {canWrite && (
                        <td className="p-2 text-right">
                          {open &&
                            r.qtyAllocated < r.qty &&
                            !r.sentToProduction && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-7"
                                title="Send shortfall to Production"
                                onClick={() =>
                                  setConfirm({ id: r.id, name: r.name, action: "sendprod" })
                                }
                              >
                                <Factory className="size-3.5" />
                              </Button>
                            )}
                          {open ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              title="Cancel request"
                              onClick={() =>
                                setConfirm({ id: r.id, name: r.name, action: "cancel" })
                              }
                            >
                              <X className="size-3.5" />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              title="Delete request"
                              onClick={() =>
                                setConfirm({ id: r.id, name: r.name, action: "delete" })
                              }
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={
          confirm ? (
            <span>
              {CONFIRM_META[confirm.action].title}{" "}
              <span className="font-mono text-sm text-muted-foreground">{confirm.name}</span>
            </span>
          ) : (
            ""
          )
        }
        description={confirm ? CONFIRM_META[confirm.action].description : ""}
        confirmLabel={confirm ? CONFIRM_META[confirm.action].label : "Confirm"}
        destructive={confirm ? CONFIRM_META[confirm.action].destructive : true}
        onConfirm={async () => {
          if (confirm) await CONFIRM_META[confirm.action].run(confirm.id);
        }}
      />
    </Card>
  );
}

function ActivityCard() {
  const { data, isLoading } = useAllocationActivity();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="size-4 text-muted-foreground" />
          Allocation activity
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : (
          <ActivityTimeline
            emptyMessage="No allocations yet."
            items={(data ?? []).map((e) => ({
              id: e.id,
              title: `${e.model} → ${e.dealer ?? "—"}`,
              at: e.at,
              meta: [e.vin, e.byUser].filter(Boolean).join(" · ") || null,
              color: "#8b5cf6",
              icon: Workflow,
            }))}
          />
        )}
      </CardContent>
    </Card>
  );
}

function PreviewDialog({
  open,
  onOpenChange,
  onConfirm,
  committing,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onConfirm: (warrantyPlanId: string) => void;
  committing: boolean;
}) {
  const { data, isLoading } = useAllocationPreview(open);
  const { data: planOptions = [] } = useWarrantyPlanOptions();
  const [planId, setPlanId] = useState("");
  const nothing = data && data.lines.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="size-4 text-primary" />
            Auto-allocate preview
          </DialogTitle>
          <DialogDescription>
            Your allocation policy applied — review the plan before committing. Nothing is
            allocated until you confirm.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-2 py-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : nothing ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No matching in-stock vehicles for the open requests.
          </p>
        ) : (
          <div className="space-y-3 py-2">
            {data?.lines.map((line) => (
              <div
                key={line.requestId}
                className="rounded-lg border p-3 text-sm"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span>
                    <span className="font-mono text-xs">{line.requestName}</span>{" "}
                    → <span className="font-medium">{line.dealer}</span>
                  </span>
                  <Badge variant="secondary">
                    {line.vehicles.length} of {line.need}
                  </Badge>
                </div>
                <ul className="space-y-1">
                  {line.vehicles.map((v) => (
                    <li
                      key={v.id}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="font-mono">{v.vin}</span>
                      <span className="text-muted-foreground">
                        {[v.model, v.variant].filter(Boolean).join(" · ")} ·{" "}
                        {v.daysInStock}d in stock
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {data && data.unmatched.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                <span className="font-semibold">Short on stock:</span>{" "}
                {data.unmatched
                  .map(
                    (u) =>
                      `${u.requestName} (${u.short}× ${u.model}${u.variant ? " " + u.variant : ""})`,
                  )
                  .join(", ")}
              </div>
            )}
          </div>
        )}

        {!nothing && !isLoading && (
          <div className="space-y-1.5 border-t pt-3">
            <Label className="text-xs">Warranty plan (applied to every allocated unit)</Label>
            <Select value={planId || undefined} onValueChange={setPlanId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a warranty plan…" />
              </SelectTrigger>
              <SelectContent>
                {planOptions.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} · {p.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Required — the plan is locked in now and carried to the customer at delivery.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={committing || isLoading || nothing || !planId}
            onClick={() => onConfirm(planId)}
          >
            {committing
              ? "Allocating…"
              : `Confirm & allocate ${data?.totalVehicles ?? ""}`.trim()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
