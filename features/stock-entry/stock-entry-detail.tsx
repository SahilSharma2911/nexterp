"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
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
import { DocStatusBadge } from "@/components/doc-status-badge";
import { useCanWrite } from "@/components/session-context";
import { useApproverLabel } from "@/features/approvals/queries";
import { fmtMoney, fmtQty, fmtRate, fmtDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { APPROVAL_LABELS, TAX_TREATMENT_LABELS, entryLabel } from "./schema";
import {
  useCancelStockEntry,
  useDecideStockEntry,
  useDeleteStockEntry,
  useRequestStockEntryApproval,
  useStockEntry,
  useSubmitStockEntry,
} from "./queries";

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value}</p>
    </div>
  );
}

export function StockEntryDetail({ entryId }: { entryId: string }) {
  const router = useRouter();
  const canWrite = useCanWrite("stock");
  const stockApprovers = useApproverLabel("stock");
  const { data: e, isLoading } = useStockEntry(entryId);
  const submit = useSubmitStockEntry();
  const cancel = useCancelStockEntry();
  const del = useDeleteStockEntry();
  const requestApproval = useRequestStockEntryApproval();
  const decide = useDecideStockEntry();
  const [confirm, setConfirm] = useState<null | "cancel" | "delete">(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  if (isLoading || !e) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const isDraft = e.status === "DRAFT";
  const isSubmitted = e.status === "SUBMITTED";
  const awaiting = isDraft && e.approvalStatus === "PENDING";
  const rejected = isDraft && e.approvalStatus === "REJECTED";
  // Posting is blocked while an approval is pending or after a rejection.
  const canPost = isDraft && !awaiting && !rejected;
  const showFinished = e.items.some((it) => it.isFinishedItem);
  // Stock coming in? Offer a printable, unique barcode for every received unit.
  const hasUnitLabels = e.purpose === "MATERIAL_RECEIPT" && e.items.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={e.name}
        subtitle={entryLabel(e.purpose, e.receiptType)}
        actions={
          <div className="flex items-center gap-2">
            <DocStatusBadge status={e.status} />
            {e.approvalStatus && (
              <Badge
                variant="outline"
                className={
                  e.approvalStatus === "APPROVED"
                    ? "border-emerald-300 text-emerald-700"
                    : e.approvalStatus === "REJECTED"
                      ? "border-rose-300 text-rose-700"
                      : "border-amber-300 text-amber-700"
                }
              >
                {APPROVAL_LABELS[e.approvalStatus] ?? e.approvalStatus}
              </Badge>
            )}
            {hasUnitLabels && (
              <Button asChild variant="outline">
                <Link href={`/stock/stock-entry/${e.id}/labels`}>
                  <Printer className="size-4" />
                  Unit labels
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href={`/stock/stock-entry/${e.id}/slip`}>
                <Printer className="size-4" />
                {e.purpose === "MATERIAL_TRANSFER"
                  ? "Transfer note"
                  : e.purpose === "MATERIAL_ISSUE"
                    ? "Issue slip"
                    : "Print slip"}
              </Link>
            </Button>
            {canWrite && isDraft && (
              <>
                <Button asChild variant="outline">
                  <Link href={`/stock/stock-entry/${e.id}/edit`}>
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
                {isDraft && !e.approvalStatus && (
                  <>
                    <Button
                      variant="outline"
                      disabled={requestApproval.isPending}
                      onClick={() => requestApproval.mutate(e.id)}
                    >
                      Send for approval
                    </Button>
                    <span className="self-center text-xs text-muted-foreground">
                      Review by {stockApprovers}
                    </span>
                  </>
                )}
                {awaiting && (
                  <>
                    <Button variant="outline" onClick={() => setRejecting(true)}>
                      Reject
                    </Button>
                    <Button
                      disabled={decide.isPending}
                      onClick={() => decide.mutate({ id: e.id, approve: true })}
                    >
                      Approve
                    </Button>
                  </>
                )}
                {canPost && (
                  <Button
                    disabled={submit.isPending}
                    onClick={() => submit.mutate(e.id)}
                  >
                    {submit.isPending ? "Posting…" : "Submit & post"}
                  </Button>
                )}
              </>
            )}
            {canWrite && isSubmitted && (
              <Button
                variant="destructive"
                onClick={() => setConfirm("cancel")}
              >
                Cancel Entry
              </Button>
            )}
          </div>
        }
      />

      {e.approvalStatus && (
        <ApprovalNotice
          status={e.approvalStatus}
          reviewer={stockApprovers}
          approvedBy={e.approvedBy}
          approvedAt={e.approvedAt}
          rejectedReason={e.rejectionReason}
        />
      )}

      {rejecting && awaiting && (
        <Card>
          <CardContent className="space-y-2">
            <p className="text-sm font-medium">Reason for rejecting</p>
            <Textarea rows={2} value={reason} onChange={(ev) => setReason(ev.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setRejecting(false)}>
                Back
              </Button>
              <Button
                variant="destructive"
                disabled={!reason.trim() || decide.isPending}
                onClick={() =>
                  decide.mutate(
                    { id: e.id, approve: false, reason },
                    { onSuccess: () => setRejecting(false) },
                  )
                }
              >
                Reject entry
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta
            label="Source"
            value={
              e.fromWarehouseId ? (
                <Link href={`/stock/warehouses/${e.fromWarehouseId}`} className="text-primary hover:underline">
                  {e.fromWarehouse}
                </Link>
              ) : (
                "—"
              )
            }
          />
          <Meta
            label="Target"
            value={
              e.toWarehouseId ? (
                <Link href={`/stock/warehouses/${e.toWarehouseId}`} className="text-primary hover:underline">
                  {e.toWarehouse}
                </Link>
              ) : (
                "—"
              )
            }
          />
          <Meta label="Posted" value={fmtDateTime(e.postingAt)} />
          <Meta label="Created by" value={e.createdBy ?? "—"} />
          {e.receiptType && <Meta label="Stock source" value={entryLabel(e.purpose, e.receiptType)} />}
          {e.supplierName && <Meta label="Bought from" value={e.supplierName} />}
          {e.taxTreatment && (
            <Meta
              label="Tax treatment"
              value={
                (TAX_TREATMENT_LABELS[e.taxTreatment] ?? e.taxTreatment) +
                (e.taxTreatment === "TAXABLE" && e.taxRate != null
                  ? ` · ${e.taxRate}% GST`
                  : "")
              }
            />
          )}
          {e.referenceNo && <Meta label="Reference / bill no." value={e.referenceNo} />}
          {e.attachmentUrl && (
            <Meta
              label="Attachment"
              value={
                <a href={e.attachmentUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                  View document
                </a>
              }
            />
          )}
          {e.approvedAt && (
            <Meta
              label={e.approvalStatus === "REJECTED" ? "Rejected by" : "Approved by"}
              value={`${e.approvedBy ?? "—"} · ${fmtDateTime(e.approvedAt)}`}
            />
          )}
          {e.rejectionReason && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Rejection reason" value={e.rejectionReason} />
            </div>
          )}
          <Meta label="Net Value" value={fmtMoney(e.valueDifference)} />
          {e.remarks && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Remarks" value={e.remarks} />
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
                <th className="p-3 text-right font-medium">Rate</th>
                <th className="p-3 text-right font-medium">Valuation</th>
                <th className="p-3 text-right font-medium">Amount</th>
                {showFinished && (
                  <th className="p-3 text-center font-medium">Finished</th>
                )}
              </tr>
            </thead>
            <tbody>
              {e.items.map((it) => (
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
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(it.qty)} {it.uom}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtRate(it.basicRate)}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {it.valuationRate ? fmtRate(it.valuationRate) : "—"}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtMoney(it.amount)}
                  </td>
                  {showFinished && (
                    <td className="p-3 text-center">
                      <Checkbox checked={it.isFinishedItem} disabled />
                    </td>
                  )}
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
                ? `Delete ${e.name}?`
                : `Cancel ${e.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "This permanently deletes the draft entry."
                : "This reverses the posted stock ledger entries. This cannot be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              disabled={del.isPending || cancel.isPending}
              onClick={(ev) => {
                ev.preventDefault();
                if (confirm === "delete") {
                  del.mutate(e.id, {
                    onSuccess: () => {
                      setConfirm(null);
                      router.push("/stock/stock-entry");
                    },
                  });
                } else {
                  cancel.mutate(e.id, { onSuccess: () => setConfirm(null) });
                }
              }}
            >
              {confirm === "delete" ? "Delete" : "Cancel Entry"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
