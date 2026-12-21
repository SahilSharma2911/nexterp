"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Pencil, Printer, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { DocStatusBadge } from "@/components/doc-status-badge";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import {
  usePurchaseReceipt,
  useCancelPurchaseReceipt,
  useDeletePurchaseReceipt,
  useSubmitPurchaseReceipt,
  useReturnPurchaseReceipt,
} from "./queries";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value ?? "—"}</p>
    </div>
  );
}

export function PurchaseReceiptDetail({ receiptId }: { receiptId: string }) {
  const router = useRouter();
  const { data: pr, isLoading } = usePurchaseReceipt(receiptId);
  const submit = useSubmitPurchaseReceipt();
  const cancel = useCancelPurchaseReceipt();
  const del = useDeletePurchaseReceipt();
  const ret = useReturnPurchaseReceipt();
  // Goods-inward: Buying OR Stock (Store receives goods) can act on a receipt.
  const canWriteBuying = useCanWrite("buying");
  const canWriteStock = useCanWrite("stock");
  const canWrite = canWriteBuying || canWriteStock;
  const [confirm, setConfirm] = useState<null | "cancel" | "delete">(null);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});

  if (isLoading || !pr) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const isDraft = pr.status === "DRAFT";
  const isSubmitted = pr.status === "SUBMITTED";
  const returnable = pr.items.filter((it) => round2(it.qty - it.returnedQty) > 0);

  function openReturn() {
    const seed: Record<string, number> = {};
    for (const it of returnable) seed[it.itemId] = 0;
    setReturnQtys(seed);
    setReturnOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={pr.name}
        subtitle={pr.supplier}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DocStatusBadge status={pr.status} />
            <Button asChild variant="outline">
              <Link href={`/buying/purchase-receipt/${pr.id}/print`}>
                <Printer className="size-4" />
                {pr.purchaseOrderId ? "Goods Receipt Note" : "Direct Purchase Receipt"}
              </Link>
            </Button>
            {canWrite && isDraft && (
              <>
                <Button asChild variant="outline">
                  <Link href={`/buying/purchase-receipt/${pr.id}/edit`}>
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
                  onClick={() => submit.mutate(pr.id)}
                >
                  {submit.isPending ? "Submitting…" : "Submit"}
                </Button>
              </>
            )}
            {canWrite && isSubmitted && (
              <>
                <Button asChild>
                  <Link href={`/accounts/purchase-invoice/new?pr=${pr.id}`}>
                    <FileText className="size-4" />
                    Create Invoice
                  </Link>
                </Button>
                {returnable.length > 0 && (
                  <Button variant="outline" onClick={openReturn}>
                    <Undo2 className="size-4" />
                    Return
                  </Button>
                )}
                <Button
                  variant="destructive"
                  onClick={() => setConfirm("cancel")}
                >
                  Cancel Receipt
                </Button>
              </>
            )}
          </div>
        }
      />

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Supplier" value={pr.supplier} />
          <Meta label="Warehouse" value={pr.warehouse} />
          <Meta label="Quarantine WH" value={pr.quarantineWarehouse} />
          <Meta label="Posted" value={fmtDateTime(pr.postingAt)} />
          <Meta label="Accepted value" value={fmtMoney(pr.totalAmount)} />
          <Meta label="Rejected qty" value={fmtQty(pr.totalRejected)} />
          <Meta label="Quarantine qty" value={fmtQty(pr.totalQuarantine)} />
          {pr.remarks && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Remarks" value={pr.remarks} />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Items (QC)</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Item</th>
                <th className="p-3 text-right font-medium">Ordered</th>
                <th className="p-3 text-right font-medium">Accepted</th>
                <th className="p-3 text-right font-medium">Rejected</th>
                <th className="p-3 text-right font-medium">Quarantine</th>
                <th className="p-3 text-right font-medium">Damaged</th>
                <th className="p-3 text-right font-medium">Returned</th>
                <th className="p-3 font-medium">Bin</th>
                <th className="p-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {pr.items.map((it) => {
                const excess =
                  it.orderedQty != null && it.qty > it.orderedQty + 1e-9;
                return (
                  <tr key={it.id} className="border-b last:border-0">
                    <td className="p-3">
                      <span className="font-mono text-xs font-medium">
                        {it.itemCode}
                      </span>
                      <span className="ml-2 text-muted-foreground">
                        {it.itemName}
                      </span>
                    </td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">
                      {it.orderedQty != null ? fmtQty(it.orderedQty) : "—"}
                    </td>
                    <td
                      className={cn(
                        "p-3 text-right tabular-nums",
                        excess && "text-amber-600",
                      )}
                      title={excess ? "Excess over ordered" : undefined}
                    >
                      {fmtQty(it.qty)}
                    </td>
                    <td className="p-3 text-right tabular-nums text-red-600 dark:text-red-400">
                      {it.rejectedQty ? fmtQty(it.rejectedQty) : "—"}
                    </td>
                    <td className="p-3 text-right tabular-nums text-amber-600">
                      {it.quarantineQty ? fmtQty(it.quarantineQty) : "—"}
                    </td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">
                      {it.damagedQty ? fmtQty(it.damagedQty) : "—"}
                    </td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">
                      {it.returnedQty ? fmtQty(it.returnedQty) : "—"}
                    </td>
                    <td className="p-3 font-mono text-xs text-muted-foreground">
                      {it.storageBin ?? "—"}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtMoney(it.amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Return dialog */}
      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Return to supplier</DialogTitle>
            <DialogDescription>
              Issues accepted stock back out of {pr.warehouse} and re-opens the
              linked order line.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {returnable.map((it) => {
              const max = round2(it.qty - it.returnedQty);
              return (
                <div
                  key={it.id}
                  className="flex items-center gap-3 rounded border p-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs">{it.itemCode}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {fmtQty(max)} returnable
                    </p>
                  </div>
                  <Input
                    type="number"
                    min="0"
                    max={max}
                    step="0.001"
                    className="w-28"
                    value={returnQtys[it.itemId] ?? 0}
                    onChange={(e) =>
                      setReturnQtys((p) => ({
                        ...p,
                        [it.itemId]:
                          e.target.value === "" ? 0 : Number(e.target.value),
                      }))
                    }
                  />
                </div>
              );
            })}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReturnOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={ret.isPending}
              onClick={() => {
                const lines = Object.entries(returnQtys)
                  .map(([itemId, qty]) => ({ itemId, qty: Number(qty) }))
                  .filter((l) => l.qty > 0);
                if (!lines.length) return;
                ret.mutate(
                  { id: pr.id, lines },
                  { onSuccess: () => setReturnOpen(false) },
                );
              }}
            >
              {ret.isPending ? "Returning…" : "Return"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "delete" ? `Delete ${pr.name}?` : `Cancel ${pr.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "This permanently deletes the draft receipt."
                : "This reverses the stock received and any linked order fulfilment."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              disabled={del.isPending || cancel.isPending}
              onClick={(ev) => {
                ev.preventDefault();
                if (confirm === "delete") {
                  del.mutate(pr.id, {
                    onSuccess: () => {
                      setConfirm(null);
                      router.push("/buying/purchase-receipt");
                    },
                  });
                } else {
                  cancel.mutate(pr.id, { onSuccess: () => setConfirm(null) });
                }
              }}
            >
              {confirm === "delete" ? "Delete" : "Cancel Receipt"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
