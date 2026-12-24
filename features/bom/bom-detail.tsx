"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  CopyPlus,
  Factory,
  PackageSearch,
  Pencil,
  Printer,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCanWrite, useIsAdmin, useSession } from "@/components/session-context";
import { useApproverUsers } from "@/features/approvals/queries";
import { APPROVER_LABELS } from "@/lib/permissions";
import { PageHeader } from "@/components/page-header";
import { ApprovalNotice } from "@/components/approval-notice";
import { DocStatusBadge } from "@/components/doc-status-badge";
import { fmtMoney, fmtQty, fmtRate, fmtDateTime } from "@/lib/format";
import {
  useBom,
  useCancelBom,
  useDeleteBom,
  useSubmitBom,
  useApproveBom,
  useRejectBom,
  useReviseBom,
} from "./queries";
import { BOM_APPROVAL_LABELS, type BomApprovalStatus } from "./schema";

const APPROVAL_STYLE: Record<BomApprovalStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
};

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value}</p>
    </div>
  );
}

export function BomDetail({ bomId }: { bomId: string }) {
  const canWrite = useCanWrite("manufacturing");
  // Production/R&D draft + submit; a Super Admin or Director approves & releases.
  const isAdmin = useIsAdmin();
  const role = useSession().role;
  const canApproveBom = isAdmin || role === "DIRECTOR";
  const router = useRouter();
  const { data: b, isLoading } = useBom(bomId);
  const submit = useSubmitBom();
  const approve = useApproveBom();
  const reject = useRejectBom();
  const revise = useReviseBom();
  const cancel = useCancelBom();
  const del = useDeleteBom();
  const [confirm, setConfirm] = useState<null | "cancel" | "delete" | "reject">(
    null,
  );
  const [reason, setReason] = useState("");
  const [submitOpen, setSubmitOpen] = useState(false);
  const [assignee, setAssignee] = useState("");
  const approvers = useApproverUsers("Bom");

  if (isLoading || !b) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const ap = b.approvalStatus;
  const isDraftLike = ap === "DRAFT" || ap === "REJECTED";
  const isPending = ap === "PENDING";
  const isApproved = ap === "APPROVED";
  const isCancelled = b.status === "CANCELLED";
  // Components are stored PER UNIT; the bill below is scaled to the BoM quantity.
  const q = b.quantity || 1;
  const perUnitCost = b.totalCost; // sum of per-unit component amounts
  const batchCost = perUnitCost * q;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${b.name}  ·  v${b.version}`}
        subtitle={`${b.itemCode} — ${b.itemName}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {b.isDefault && <Badge variant="outline">Default</Badge>}
            {isCancelled ? (
              <DocStatusBadge status={b.status} />
            ) : (
              <span
                className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${APPROVAL_STYLE[ap]}`}
              >
                {BOM_APPROVAL_LABELS[ap]}
              </span>
            )}
            <Button asChild variant="outline">
              <Link href={`/manufacturing/bom/${b.id}/print`}>
                <Printer className="size-4" />
                Download PDF
              </Link>
            </Button>

            {canWrite && !isCancelled && isDraftLike && (
              <>
                <Button asChild variant="outline">
                  <Link href={`/manufacturing/bom/${b.id}/edit`}>
                    <Pencil className="size-4" />
                    Edit
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  className="text-destructive"
                  onClick={() => setConfirm("delete")}
                >
                  <Trash2 className="size-4" />
                  Delete
                </Button>
                <Button
                  disabled={submit.isPending}
                  onClick={() => {
                    setAssignee("");
                    setSubmitOpen(true);
                  }}
                >
                  <Send className="size-4" />
                  {submit.isPending ? "Submitting…" : "Submit for approval"}
                </Button>
              </>
            )}

            {canWrite && isPending && (
              <>
                <Button
                  variant="outline"
                  className="text-destructive"
                  onClick={() => {
                    setReason("");
                    setConfirm("reject");
                  }}
                >
                  <XCircle className="size-4" />
                  Reject
                </Button>
                {canApproveBom ? (
                  <Button disabled={approve.isPending} onClick={() => approve.mutate(b.id)}>
                    <CheckCircle2 className="size-4" />
                    {approve.isPending ? "Approving…" : "Approve & release"}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Awaiting {APPROVER_LABELS.bom} approval
                  </span>
                )}
              </>
            )}

            {isApproved && (
              <>
                <Button asChild variant="outline">
                  <Link href={`/manufacturing/material-planning?bom=${b.id}`}>
                    <PackageSearch className="size-4" />
                    Check stock
                  </Link>
                </Button>
                {b.isActive && canWrite && (
                  <Button asChild>
                    <Link href={`/manufacturing/work-order/new?bom=${b.id}`}>
                      <Factory className="size-4" />
                      Create Work Order
                    </Link>
                  </Button>
                )}
                {canWrite && (
                  <Button
                    variant="outline"
                    disabled={revise.isPending}
                    onClick={() =>
                      revise.mutate(b.id, {
                        onSuccess: (r) =>
                          router.push(`/manufacturing/bom/${r.id}`),
                      })
                    }
                  >
                    <CopyPlus className="size-4" />
                    Revise
                  </Button>
                )}
                {canWrite && (
                  <Button variant="destructive" onClick={() => setConfirm("cancel")}>
                    Cancel BOM
                  </Button>
                )}
              </>
            )}
          </div>
        }
      />

      {!isCancelled && (
        <ApprovalNotice
          status={ap}
          reviewer={APPROVER_LABELS.bom}
          approvedBy={b.approvedBy}
          approvedAt={b.approvedAt}
          rejectedReason={b.rejectedReason}
        />
      )}

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta
            label="Finished Item"
            value={
              <Link href={`/stock/items/${b.itemId}`} className="text-primary hover:underline">
                {b.itemCode} — {b.itemName}
              </Link>
            }
          />
          <Meta label="Produces" value={`${fmtQty(b.quantity)} ${b.uom}`} />
          <Meta label="Version" value={`v${b.version}`} />
          <Meta label="Cost / unit" value={fmtMoney(perUnitCost)} />
          <Meta
            label={`Total cost (${fmtQty(q)} ${b.uom})`}
            value={fmtMoney(batchCost)}
          />
          <Meta
            label="Active"
            value={
              b.status === "SUBMITTED" && b.isActive
                ? "Yes"
                : b.status === "DRAFT"
                  ? "No (draft)"
                  : "No (Inactive)"
            }
          />
          {b.effectiveFrom && (
            <Meta
              label="Effective From"
              value={new Date(b.effectiveFrom).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            />
          )}
          {b.effectiveUntil && (
            <Meta
              label="Effective Until"
              value={new Date(b.effectiveUntil).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            />
          )}
          {b.approvedBy && (
            <Meta
              label="Approved by"
              value={`${b.approvedBy}${
                b.approvedAt
                  ? ` · ${new Date(b.approvedAt).toLocaleDateString()}`
                  : ""
              }`}
            />
          )}
          {b.remarks && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Remarks" value={b.remarks} />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Components</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Item</th>
                <th className="p-3 font-medium">Category</th>
                <th className="p-3 text-right font-medium">Qty / unit</th>
                <th className="p-3 text-right font-medium">Qty for {fmtQty(q)}</th>
                <th className="p-3 text-right font-medium">Rate</th>
                <th className="p-3 font-medium">Issue from</th>
                <th className="p-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {b.items.map((it) => (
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
                    {it.subBomId && (
                      <Link
                        href={`/manufacturing/bom/${it.subBomId}`}
                        className="ml-2 inline-flex rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        Subassembly ↗
                      </Link>
                    )}
                    {it.alternatives.length > 0 && (
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        Alt:{" "}
                        {it.alternatives.map((a) => a.itemCode).join(", ")}
                      </div>
                    )}
                    {it.remarks && (
                      <div className="mt-0.5 text-xs text-muted-foreground italic">
                        {it.remarks}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-muted-foreground">{it.category ?? "—"}</td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {fmtQty(it.qty)} {it.uom}
                  </td>
                  <td className="p-3 text-right font-medium tabular-nums">
                    {fmtQty(it.qty * q)} {it.uom}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtRate(it.rate)}
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {it.warehouseName ?? "Default"}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtMoney(it.amount * q)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {b.explosionItems.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Exploded Raw Materials
              <span className="ml-1 font-normal text-muted-foreground">
                · for {fmtQty(q)} {b.uom}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Item</th>
                  <th className="p-3 text-right font-medium">Qty</th>
                  <th className="p-3 text-right font-medium">Rate</th>
                  <th className="p-3 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {b.explosionItems.map((it) => (
                  <tr key={it.id} className="border-b last:border-0">
                    <td className="p-3">
                      <span className="font-mono text-xs font-medium">
                        {it.itemCode}
                      </span>
                      <span className="ml-2 text-muted-foreground">
                        {it.itemName}
                      </span>
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtQty(it.qty * q)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtRate(it.rate)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtMoney(it.amount * q)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Production history — work orders built from this BOM. */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            Production history
            <span className="ml-2 font-normal text-muted-foreground">
              · {b.workOrders.length} work order{b.workOrders.length === 1 ? "" : "s"}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {b.workOrders.length === 0 ? (
            <p className="px-6 py-6 text-center text-sm text-muted-foreground">
              No work orders built from this BOM yet.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Work Order</th>
                  <th className="p-3 font-medium">Raised</th>
                  <th className="p-3 text-right font-medium">Qty</th>
                  <th className="p-3 text-right font-medium">Produced</th>
                  <th className="p-3 text-right font-medium">Rejected</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {b.workOrders.map((w) => (
                  <tr key={w.id} className="border-b last:border-0">
                    <td className="p-3">
                      <Link
                        href={`/manufacturing/work-order/${w.id}`}
                        className="font-mono text-xs text-primary hover:underline"
                      >
                        {w.name}
                      </Link>
                    </td>
                    <td className="p-3 text-muted-foreground">{fmtDateTime(w.createdAt)}</td>
                    <td className="p-3 text-right tabular-nums">{fmtQty(w.qty)}</td>
                    <td className="p-3 text-right tabular-nums">{fmtQty(w.producedQty)}</td>
                    <td className="p-3 text-right tabular-nums">
                      {w.rejectedQty > 0 ? (
                        <span className="text-rose-600">{fmtQty(w.rejectedQty)}</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-3">
                      <Badge variant="secondary">
                        {w.status.replace(/_/g, " ").toLowerCase()}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Production plans that scheduled this BOM. */}
      {b.productionPlans.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Production plans
              <span className="ml-2 font-normal text-muted-foreground">
                · {b.productionPlans.length}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Plan</th>
                  <th className="p-3 font-medium">Created</th>
                  <th className="p-3 text-right font-medium">Planned qty</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {b.productionPlans.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="p-3">
                      <Link
                        href={`/manufacturing/production-plans/${p.id}`}
                        className="font-mono text-xs text-primary hover:underline"
                      >
                        {p.name}
                      </Link>
                    </td>
                    <td className="p-3 text-muted-foreground">{fmtDateTime(p.createdAt)}</td>
                    <td className="p-3 text-right tabular-nums">{fmtQty(p.qty)}</td>
                    <td className="p-3">
                      <Badge variant="secondary">
                        {p.status.replace(/_/g, " ").toLowerCase()}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Material-planning runs for this BOM. */}
      {b.materialPlanRuns.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Material planning runs
              <span className="ml-2 font-normal text-muted-foreground">
                · {b.materialPlanRuns.length}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Run</th>
                  <th className="p-3 text-right font-medium">Target</th>
                  <th className="p-3 text-right font-medium">Buildable</th>
                  <th className="p-3 font-medium">Shortage</th>
                </tr>
              </thead>
              <tbody>
                {b.materialPlanRuns.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="p-3">
                      <Link
                        href={`/manufacturing/material-planning/runs/${r.id}`}
                        className="text-primary hover:underline"
                      >
                        {fmtDateTime(r.createdAt)}
                      </Link>
                      {r.runBy && (
                        <span className="ml-2 text-xs text-muted-foreground">by {r.runBy}</span>
                      )}
                    </td>
                    <td className="p-3 text-right tabular-nums">{fmtQty(r.targetQty)}</td>
                    <td className="p-3 text-right tabular-nums">{fmtQty(r.buildable)}</td>
                    <td className="p-3">
                      {r.shortage ? (
                        <Badge variant="secondary" className="bg-rose-500/15 text-rose-600">
                          short
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="bg-emerald-500/15 text-emerald-600">
                          ok
                        </Badge>
                      )}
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
                ? `Delete ${b.name}?`
                : confirm === "reject"
                  ? `Reject ${b.name}?`
                  : `Cancel ${b.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "This permanently deletes the draft BOM."
                : confirm === "reject"
                  ? "Sends the BOM back to draft for the engineer to fix."
                  : "This deactivates the BOM. Open work orders must be closed first."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirm === "reject" && (
            <Textarea
              rows={3}
              placeholder="Reason for rejection (optional)…"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              disabled={del.isPending || cancel.isPending || reject.isPending}
              onClick={(ev) => {
                ev.preventDefault();
                if (confirm === "delete") {
                  del.mutate(b.id, {
                    onSuccess: () => {
                      setConfirm(null);
                      router.push("/manufacturing/bom");
                    },
                  });
                } else if (confirm === "reject") {
                  reject.mutate(
                    { id: b.id, reason },
                    { onSuccess: () => setConfirm(null) },
                  );
                } else {
                  cancel.mutate(b.id, { onSuccess: () => setConfirm(null) });
                }
              }}
            >
              {confirm === "delete"
                ? "Delete"
                : confirm === "reject"
                  ? "Reject"
                  : "Cancel BOM"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Submit for approval — optionally direct it to a specific approver */}
      <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit {b.name} for approval</DialogTitle>
            <DialogDescription>
              Send to a specific approver, or leave it open for any{" "}
              {APPROVER_LABELS.bom} to pick up.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium">Send to</label>
            <Select value={assignee} onValueChange={setAssignee}>
              <SelectTrigger>
                <SelectValue placeholder={`Any ${APPROVER_LABELS.bom} (shared queue)`} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__any__">
                  Any {APPROVER_LABELS.bom} (shared queue)
                </SelectItem>
                {(approvers.data ?? []).map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name} · {u.role}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSubmitOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={submit.isPending}
              onClick={() =>
                submit.mutate(
                  {
                    id: b.id,
                    assigneeUserId:
                      assignee && assignee !== "__any__" ? assignee : null,
                  },
                  { onSuccess: () => setSubmitOpen(false) },
                )
              }
            >
              {submit.isPending ? "Submitting…" : "Submit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
