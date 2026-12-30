"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  CopyPlus,
  Pencil,
  Printer,
  Send,
  Trash2,
  Truck,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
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
import { PageHeader } from "@/components/page-header";
import { ApprovalNotice } from "@/components/approval-notice";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { useCanWrite, useCanApprove } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty, fmtRate } from "@/lib/format";
import {
  usePurchaseOrder,
  useCancelPurchaseOrder,
  useDeletePurchaseOrder,
  useSubmitPurchaseOrder,
  useApprovePurchaseOrder,
  useRejectPurchaseOrder,
  useClosePurchaseOrder,
} from "./queries";
import { PO_APPROVAL_LABELS, type OrderApprovalStatus } from "./schema";

const APPROVAL_STYLE: Record<OrderApprovalStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
};

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value ?? "—"}</p>
    </div>
  );
}

function fmtDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString() : "—";
}

export function PurchaseOrderDetail({ orderId }: { orderId: string }) {
  const router = useRouter();
  const { data: po, isLoading } = usePurchaseOrder(orderId);
  const submit = useSubmitPurchaseOrder();
  const approve = useApprovePurchaseOrder();
  const reject = useRejectPurchaseOrder();
  const close = useClosePurchaseOrder();
  const cancel = useCancelPurchaseOrder();
  const del = useDeletePurchaseOrder();
  const canWrite = useCanWrite("buying");
  // Goods inward is also a warehouse action: Store (stock writers) may record
  // a receipt against an open PO (the proxy allows it too).
  const canWriteStock = useCanWrite("stock");
  const canReceive = canWrite || canWriteStock;
  // Approve rights come from the Role Access matrix (Buying; high-value PO also
  // needs Finance/Accounts) — not a hardcoded role.
  const canApproveBuying = useCanApprove("buying");
  const canApproveFinance = useCanApprove("accounts");
  const [confirm, setConfirm] = useState<
    null | "cancel" | "delete" | "reject" | "close" | "approve"
  >(null);
  const [reason, setReason] = useState("");

  if (isLoading || !po) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const ap = po.approvalStatus;
  const isDraftLike = po.status === "DRAFT" && ap !== "PENDING";
  const isPending = ap === "PENDING";
  // Maker-checker: the Director approves a PO; a high-value one (over the
  // finance threshold) needs Finance (Accounts). Admin can always approve.
  const needsFinance = po.requiresFinanceApproval;
  const canApproveThis = needsFinance ? canApproveFinance : canApproveBuying;
  const isOpen = po.status === "TO_FULFILL";
  const nothingReceived = po.items.every((i) => i.receivedQty <= 1e-6);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${po.name}${po.version > 1 ? `  ·  v${po.version}` : ""}`}
        subtitle={po.supplier}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Only show the approval chip once it's meaningful — a DRAFT PO
                already reads "Draft" from the status badge (no double chip). */}
            {ap !== "DRAFT" && (
              <span
                className={cn(
                  "inline-flex rounded px-2 py-0.5 text-xs font-medium",
                  APPROVAL_STYLE[ap],
                )}
              >
                {PO_APPROVAL_LABELS[ap]}
              </span>
            )}
            <OrderStatusBadge status={po.status} />

            <Button asChild variant="outline">
              <Link href={`/buying/purchase-order/${po.id}/print`}>
                <Printer className="size-4" />
                PDF
              </Link>
            </Button>

            {canWrite && isDraftLike && (
              <>
                <Button asChild variant="outline">
                  <Link href={`/buying/purchase-order/${po.id}/edit`}>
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
                <Button disabled={submit.isPending} onClick={() => submit.mutate(po.id)}>
                  <Send className="size-4" />
                  {submit.isPending ? "Sending…" : "Submit for approval"}
                </Button>
              </>
            )}

            {isPending && (canWrite || canApproveThis) && (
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
                {canApproveThis ? (
                  <Button disabled={approve.isPending} onClick={() => setConfirm("approve")}>
                    <CheckCircle2 className="size-4" />
                    {approve.isPending ? "Approving…" : "Approve & open"}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Awaiting {needsFinance ? "Finance" : "Director"} approval
                  </span>
                )}
              </>
            )}

            {canReceive && !canWrite && isOpen && (
              <Button asChild>
                <Link href={`/buying/purchase-receipt/new?po=${po.id}`}>
                  <Truck className="size-4" />
                  Create Receipt
                </Link>
              </Button>
            )}
            {canWrite && isOpen && (
              <>
                <Button asChild>
                  <Link href={`/buying/purchase-receipt/new?po=${po.id}`}>
                    <Truck className="size-4" />
                    Create Receipt
                  </Link>
                </Button>
                {nothingReceived && (
                  <Button asChild variant="outline">
                    <Link href={`/buying/purchase-order/${po.id}/revise`}>
                      <CopyPlus className="size-4" />
                      Revise
                    </Link>
                  </Button>
                )}
                <Button variant="outline" onClick={() => setConfirm("close")}>
                  Close
                </Button>
                <Button variant="destructive" onClick={() => setConfirm("cancel")}>
                  Cancel
                </Button>
              </>
            )}
          </div>
        }
      />

      <ApprovalNotice
        status={ap}
        reviewer={needsFinance ? "Finance" : "Director"}
        approvedBy={po.approvedBy}
        approvedAt={po.approvedAt}
        rejectedReason={po.rejectedReason}
      />

      {isPending && po.requiresFinanceApproval && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          Grand total {fmtMoney(po.grandTotal)} is at or above the{" "}
          {fmtMoney(po.financeThreshold)} threshold — <b>Finance sign-off</b>{" "}
          required before approval.
        </div>
      )}

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Warehouse" value={po.warehouse} />
          <Meta
            label="Requirement"
            value={
              po.requisitionId ? (
                <Link
                  href={`/buying/purchase-requisition/${po.requisitionId}`}
                  className="text-primary hover:underline"
                >
                  {po.requisitionName ?? "Material Purchase Request"}
                  {po.requisitionBom ? ` · ${po.requisitionBom}` : ""}
                </Link>
              ) : (
                po.requirementSource
              )
            }
          />
          <Meta
            label="Required by"
            value={
              <span className={po.delayed ? "text-red-600" : undefined}>
                {fmtDate(po.requiredBy)}
                {po.delayed ? " · delayed" : ""}
              </span>
            }
          />
          <Meta label="Receipt status" value={po.receiptStatus} />
          <Meta label="Total Qty" value={fmtQty(po.totalQty)} />
          <Meta label="Net" value={fmtMoney(po.totalAmount)} />
          <Meta
            label={`Tax${po.taxPercent ? ` (${po.taxPercent}%)` : ""}`}
            value={fmtMoney(po.taxAmount)}
          />
          <Meta
            label="Grand Total"
            value={<span className="font-semibold">{fmtMoney(po.grandTotal)}</span>}
          />
          {po.approvedBy && (
            <Meta
              label="Approved by"
              value={`${po.approvedBy}${
                po.approvedAt
                  ? ` · ${new Date(po.approvedAt).toLocaleDateString()}`
                  : ""
              }`}
            />
          )}
          {po.remarks && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Remarks" value={po.remarks} />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Items</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Item</th>
                <th className="p-3 text-right font-medium">Qty</th>
                <th className="p-3 text-right font-medium">Received</th>
                <th className="p-3 text-right font-medium">Rate</th>
                <th className="p-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {po.items.map((it) => (
                <tr key={it.id} className="border-b last:border-0">
                  <td className="p-3">
                    <span className="font-mono text-xs font-medium">
                      {it.itemCode}
                    </span>
                    <span className="ml-2 text-muted-foreground">
                      {it.itemName}
                    </span>
                  </td>
                  <td className="p-3 text-right tabular-nums">{fmtQty(it.qty)}</td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {fmtQty(it.receivedQty)}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtRate(it.rate)}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtMoney(it.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {po.revisions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Revision history</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Version</th>
                  <th className="p-3 text-right font-medium">Qty</th>
                  <th className="p-3 text-right font-medium">Grand Total</th>
                  <th className="p-3 font-medium">Note</th>
                  <th className="p-3 font-medium">By</th>
                  <th className="p-3 font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {po.revisions.map((v) => (
                  <tr key={v.version} className="border-b last:border-0">
                    <td className="p-3 tabular-nums">v{v.version}</td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtQty(v.totalQty)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtMoney(v.grandTotal)}
                    </td>
                    <td className="p-3 text-muted-foreground">{v.note ?? "—"}</td>
                    <td className="p-3 text-muted-foreground">
                      {v.createdBy ?? "—"}
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {new Date(v.createdAt).toLocaleDateString()}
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
                ? `Delete ${po.name}?`
                : confirm === "reject"
                  ? `Reject ${po.name}?`
                  : confirm === "close"
                    ? `Close ${po.name}?`
                    : confirm === "approve"
                      ? `Approve ${po.name}?`
                      : `Cancel ${po.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "This permanently deletes the draft order."
                : confirm === "reject"
                  ? "Sends the order back to draft for the buyer to amend."
                  : confirm === "close"
                    ? "Marks the order complete and stops expecting the remaining quantity."
                    : confirm === "approve"
                      ? "Opens the order for receiving and reserves the ordered quantities."
                      : "This releases the ordered quantities. Received goods must be reversed first."}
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
              disabled={
                del.isPending ||
                cancel.isPending ||
                reject.isPending ||
                close.isPending ||
                approve.isPending
              }
              onClick={(ev) => {
                ev.preventDefault();
                if (confirm === "delete") {
                  del.mutate(po.id, {
                    onSuccess: () => {
                      setConfirm(null);
                      router.push("/buying/purchase-order");
                    },
                  });
                } else if (confirm === "reject") {
                  reject.mutate(
                    { id: po.id, reason },
                    { onSuccess: () => setConfirm(null) },
                  );
                } else if (confirm === "close") {
                  close.mutate(po.id, { onSuccess: () => setConfirm(null) });
                } else if (confirm === "approve") {
                  approve.mutate(po.id, { onSuccess: () => setConfirm(null) });
                } else {
                  cancel.mutate(po.id, { onSuccess: () => setConfirm(null) });
                }
              }}
            >
              {confirm === "delete"
                ? "Delete"
                : confirm === "reject"
                  ? "Reject"
                  : confirm === "close"
                    ? "Close Order"
                    : confirm === "approve"
                      ? "Approve & open"
                      : "Cancel Order"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
