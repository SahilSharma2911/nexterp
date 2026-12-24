"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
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
import { useApproverLabel } from "@/features/approvals/queries";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty, fmtRate } from "@/lib/format";
import {
  useSalesOrder,
  useCancelSalesOrder,
  useDeleteSalesOrder,
  useSubmitSalesOrder,
  useApproveSalesOrder,
  useRejectSalesOrder,
} from "./queries";
import { SO_APPROVAL_LABELS, type OrderApprovalStatus } from "./schema";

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

export function SalesOrderDetail({ orderId }: { orderId: string }) {
  const router = useRouter();
  const canWrite = useCanWrite("selling");
  // Approve rights from the matrix (Selling; a credit/discount exception needs
  // Finance/Accounts) — not a hardcoded role.
  const canApproveSelling = useCanApprove("selling");
  const canApproveFinance = useCanApprove("accounts");
  const sellingApprovers = useApproverLabel("selling");
  const financeApprovers = useApproverLabel("accounts");
  const { data: so, isLoading } = useSalesOrder(orderId);
  const submit = useSubmitSalesOrder();
  const approve = useApproveSalesOrder();
  const reject = useRejectSalesOrder();
  const cancel = useCancelSalesOrder();
  const del = useDeleteSalesOrder();
  const [confirm, setConfirm] = useState<
    null | "cancel" | "delete" | "reject" | "approve"
  >(null);
  const [reason, setReason] = useState("");

  if (isLoading || !so) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const ap = so.approvalStatus;
  const isDraftLike = so.status === "DRAFT" && ap !== "PENDING";
  const isPending = ap === "PENDING";
  // Maker-checker: Director approves; a credit-over-limit or >10% discount
  // exception needs Finance (Accounts). Admin can always approve.
  const isException = so.creditExceeded || (so.discountPct ?? 0) > 10;
  const canApproveThis = isException ? canApproveFinance : canApproveSelling;
  const reviewerLabel = isException ? financeApprovers : sellingApprovers;
  const isOpen = so.status === "TO_FULFILL";

  return (
    <div className="space-y-6">
      <PageHeader
        title={so.name}
        subtitle={so.customer}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex rounded px-2 py-0.5 text-xs font-medium",
                APPROVAL_STYLE[ap],
              )}
            >
              {SO_APPROVAL_LABELS[ap]}
            </span>
            <OrderStatusBadge status={so.status} />
            <Button asChild variant="outline">
              <Link href={`/selling/sales-order/${so.id}/print`}>
                <Printer className="size-4" />
                Sales Order PDF
              </Link>
            </Button>

            {canWrite && isDraftLike && (
              <>
                <Button asChild variant="outline">
                  <Link href={`/selling/sales-order/${so.id}/edit`}>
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
                <Button disabled={submit.isPending} onClick={() => submit.mutate(so.id)}>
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
                  <Button
                    disabled={approve.isPending}
                    onClick={() => setConfirm("approve")}
                  >
                    <CheckCircle2 className="size-4" />
                    {approve.isPending
                      ? "Approving…"
                      : so.creditExceeded
                        ? "Approve (credit override)"
                        : "Approve & allocate"}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Awaiting {reviewerLabel} approval
                  </span>
                )}
              </>
            )}

            {canWrite && isOpen && (
              <>
                <Button asChild>
                  <Link href={`/selling/delivery-note/new?so=${so.id}`}>
                    <Truck className="size-4" />
                    Create Delivery
                  </Link>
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
        reviewer={reviewerLabel}
        approvedBy={so.approvedBy}
        approvedAt={so.approvedAt}
        rejectedReason={so.rejectedReason}
      />

      {isPending && so.creditExceeded && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          <AlertTriangle className="mr-1 inline size-4" />
          Credit exposure {fmtMoney(so.exposure)} exceeds the limit{" "}
          {so.creditLimit != null ? fmtMoney(so.creditLimit) : "—"} — approving
          applies a <b>Finance override</b>.
        </div>
      )}
      {so.creditOverride && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          Approved with a <b>credit override</b> (over limit).
        </div>
      )}
      {so.anyBackorder && (
        <div className="rounded-lg border border-orange-300 bg-orange-50 p-3 text-sm text-orange-800 dark:bg-orange-500/10 dark:text-orange-300">
          <AlertTriangle className="mr-1 inline size-4" />
          Backordered — some lines exceed on-hand stock. Link to procurement or
          production to cover the shortfall.
        </div>
      )}

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Warehouse" value={so.warehouse} />
          <Meta
            label="Delivery date"
            value={
              so.deliveryDate
                ? new Date(so.deliveryDate).toLocaleDateString()
                : null
            }
          />
          <Meta label="Total Qty" value={fmtQty(so.totalQty)} />
          <Meta label="Net" value={fmtMoney(so.totalAmount)} />
          <Meta
            label={`Discount${so.discountPct ? ` (${so.discountPct}%)` : ""}`}
            value={`−${fmtMoney(so.discountAmount)}`}
          />
          <Meta
            label={`Tax${so.taxPercent ? ` (${so.taxPercent}%)` : ""}`}
            value={fmtMoney(so.taxAmount)}
          />
          <Meta
            label="Grand Total"
            value={<span className="font-semibold">{fmtMoney(so.grandTotal)}</span>}
          />
          <Meta
            label="Credit limit / outstanding"
            value={`${so.creditLimit != null ? fmtMoney(so.creditLimit) : "—"} / ${fmtMoney(so.outstanding)}`}
          />
          {so.approvedBy && (
            <Meta
              label="Approved by"
              value={`${so.approvedBy}${
                so.approvedAt
                  ? ` · ${new Date(so.approvedAt).toLocaleDateString()}`
                  : ""
              }`}
            />
          )}
          {so.remarks && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Remarks" value={so.remarks} />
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
                <th className="p-3 text-right font-medium">Delivered</th>
                <th className="p-3 text-right font-medium">Backorder</th>
                <th className="p-3 text-right font-medium">Rate</th>
                <th className="p-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {so.items.map((it) => (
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
                    {fmtQty(it.deliveredQty)}
                  </td>
                  <td
                    className={cn(
                      "p-3 text-right tabular-nums",
                      it.backorderQty > 0
                        ? "font-medium text-orange-600"
                        : "text-muted-foreground",
                    )}
                  >
                    {it.backorderQty > 0 ? fmtQty(it.backorderQty) : "—"}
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

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "delete"
                ? `Delete ${so.name}?`
                : confirm === "reject"
                  ? `Reject ${so.name}?`
                  : confirm === "approve"
                    ? `Approve ${so.name}?`
                    : `Cancel ${so.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "This permanently deletes the draft order."
                : confirm === "reject"
                  ? "Sends the order back to draft for the salesperson to amend."
                  : confirm === "approve"
                    ? so.creditExceeded
                      ? "This order is over the customer's credit limit — approving applies a Finance override and reserves stock."
                      : "Reserves stock for this order and opens it for delivery."
                    : "This releases the reserved quantities. Delivered goods must be reversed first."}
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
                approve.isPending
              }
              onClick={(ev) => {
                ev.preventDefault();
                if (confirm === "delete") {
                  del.mutate(so.id, {
                    onSuccess: () => {
                      setConfirm(null);
                      router.push("/selling/sales-order");
                    },
                  });
                } else if (confirm === "reject") {
                  reject.mutate(
                    { id: so.id, reason },
                    { onSuccess: () => setConfirm(null) },
                  );
                } else if (confirm === "approve") {
                  approve.mutate(
                    { id: so.id, override: so.creditExceeded },
                    { onSuccess: () => setConfirm(null) },
                  );
                } else {
                  cancel.mutate(so.id, { onSuccess: () => setConfirm(null) });
                }
              }}
            >
              {confirm === "delete"
                ? "Delete"
                : confirm === "reject"
                  ? "Reject"
                  : confirm === "approve"
                    ? so.creditExceeded
                      ? "Approve (override)"
                      : "Approve & allocate"
                    : "Cancel Order"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
