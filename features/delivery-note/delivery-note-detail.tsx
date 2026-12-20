"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Pencil,
  PackageCheck,
  Printer,
  Send,
  Trash2,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { useCanWrite, useSession } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty, fmtRate, fmtDateTime } from "@/lib/format";
import {
  useDeliveryNote,
  useCancelDeliveryNote,
  useDeleteDeliveryNote,
  useSubmitDeliveryNote,
  useDispatchDeliveryNote,
  useTransitDeliveryNote,
  useConfirmDeliveryNote,
  useExceptionDeliveryNote,
} from "./queries";
import { DELIVERY_STATUS_LABELS, type DeliveryStatus } from "./schema";

const DELIVERY_STYLE: Record<DeliveryStatus, string> = {
  NOT_DISPATCHED: "bg-muted text-muted-foreground",
  DISPATCHED: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  IN_TRANSIT: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  DELIVERED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  EXCEPTION: "bg-red-500/15 text-red-600 dark:text-red-400",
};

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value ?? "—"}</p>
    </div>
  );
}

export function DeliveryNoteDetail({ noteId }: { noteId: string }) {
  const router = useRouter();
  const canWrite = useCanWrite("selling");
  // Maker-checker: the warehouse prepares the note, but only the Director (or
  // Admin) authorizes the actual dispatch — the point goods leave.
  const { role } = useSession();
  const canAuthorizeDispatch = role === "ADMIN" || role === "DIRECTOR";
  const { data: dn, isLoading } = useDeliveryNote(noteId);
  const submit = useSubmitDeliveryNote();
  const cancel = useCancelDeliveryNote();
  const del = useDeleteDeliveryNote();
  const dispatch = useDispatchDeliveryNote();
  const transit = useTransitDeliveryNote();
  const confirmDelivery = useConfirmDeliveryNote();
  const flagException = useExceptionDeliveryNote();
  const [confirm, setConfirm] = useState<null | "cancel" | "delete">(null);
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [exceptionOpen, setExceptionOpen] = useState(false);
  const [t, setT] = useState({
    transporter: "",
    vehicleNo: "",
    driverName: "",
    destination: "",
  });
  const [receivedBy, setReceivedBy] = useState("");
  const [exNote, setExNote] = useState("");

  if (isLoading || !dn) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const isDraft = dn.status === "DRAFT";
  const isSubmitted = dn.status === "SUBMITTED";
  const ds = dn.deliveryStatus;

  function openDispatch() {
    setT({
      transporter: dn?.transporter ?? "",
      vehicleNo: dn?.vehicleNo ?? "",
      driverName: dn?.driverName ?? "",
      destination: dn?.destination ?? "",
    });
    setDispatchOpen(true);
  }

  const hasEvSerials = dn.items.some(
    (i) => i.vin || i.motorSerial || i.batterySerial,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={dn.name}
        subtitle={dn.customer}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DocStatusBadge status={dn.status} />
            {isSubmitted && (
              <span
                className={cn(
                  "inline-flex rounded px-2 py-0.5 text-xs font-medium",
                  DELIVERY_STYLE[ds],
                )}
              >
                {DELIVERY_STATUS_LABELS[ds]}
              </span>
            )}
            <Button asChild variant="outline">
              <Link href={`/selling/delivery-note/${dn.id}/print`}>
                <Printer className="size-4" />
                Delivery Challan
              </Link>
            </Button>

            {canWrite && isDraft && (
              <>
                <Button asChild variant="outline">
                  <Link href={`/selling/delivery-note/${dn.id}/edit`}>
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
                <Button disabled={submit.isPending} onClick={() => submit.mutate(dn.id)}>
                  <Send className="size-4" />
                  {submit.isPending ? "Submitting…" : "Submit"}
                </Button>
              </>
            )}

            {/* Authorize dispatch is the manager step — Director/Admin only. */}
            {isSubmitted &&
              ds === "NOT_DISPATCHED" &&
              (canAuthorizeDispatch ? (
                <Button onClick={openDispatch}>
                  <Truck className="size-4" />
                  Dispatch
                </Button>
              ) : canWrite ? (
                <span className="text-xs text-muted-foreground">
                  Awaiting Director to authorize dispatch
                </span>
              ) : null)}

            {canWrite && isSubmitted && (
              <>
                {ds === "DISPATCHED" && (
                  <Button
                    variant="outline"
                    disabled={transit.isPending}
                    onClick={() => transit.mutate(dn.id)}
                  >
                    Mark in transit
                  </Button>
                )}
                {(ds === "DISPATCHED" ||
                  ds === "IN_TRANSIT" ||
                  ds === "EXCEPTION") && (
                  <Button onClick={() => setConfirmOpen(true)}>
                    <PackageCheck className="size-4" />
                    Confirm delivery
                  </Button>
                )}
                {(ds === "DISPATCHED" || ds === "IN_TRANSIT") && (
                  <Button
                    variant="outline"
                    className="text-destructive"
                    onClick={() => setExceptionOpen(true)}
                  >
                    <AlertTriangle className="size-4" />
                    Flag exception
                  </Button>
                )}
                <Button asChild variant="outline">
                  <Link href={`/accounts/sales-invoice/new?dn=${dn.id}`}>
                    <FileText className="size-4" />
                    Invoice
                  </Link>
                </Button>
                {ds === "NOT_DISPATCHED" && (
                  <Button variant="destructive" onClick={() => setConfirm("cancel")}>
                    Cancel Note
                  </Button>
                )}
              </>
            )}
          </div>
        }
      />

      {ds === "EXCEPTION" && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-300">
          <AlertTriangle className="mr-1 inline size-4" />
          <span className="font-medium">Delivery exception:</span>{" "}
          {dn.exceptionNote || "flagged"}
        </div>
      )}
      {ds === "DELIVERED" && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="mr-1 inline size-4" />
          Delivered{dn.receivedBy ? ` — received by ${dn.receivedBy}` : ""}
          {dn.deliveredAt
            ? ` on ${new Date(dn.deliveredAt).toLocaleString()}`
            : ""}
          .
        </div>
      )}

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Warehouse" value={dn.warehouse} />
          <Meta label="Posted" value={fmtDateTime(dn.postingAt)} />
          <Meta label="Sales Value" value={fmtMoney(dn.totalAmount)} />
          <Meta label="COGS" value={fmtMoney(dn.totalCogs)} />
          <Meta label="Transporter" value={dn.transporter} />
          <Meta label="Vehicle No" value={dn.vehicleNo} />
          <Meta label="Driver" value={dn.driverName} />
          <Meta label="Destination" value={dn.destination} />
          {dn.dispatchedAt && (
            <Meta
              label="Dispatched"
              value={new Date(dn.dispatchedAt).toLocaleString()}
            />
          )}
          {dn.remarks && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Remarks" value={dn.remarks} />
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
                {hasEvSerials && <th className="p-3 font-medium">VIN · Motor · Battery</th>}
                <th className="p-3 text-right font-medium">Qty</th>
                <th className="p-3 text-right font-medium">Rate</th>
                <th className="p-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {dn.items.map((it) => (
                <tr key={it.id} className="border-b last:border-0">
                  <td className="p-3">
                    <span className="font-mono text-xs font-medium">
                      {it.itemCode}
                    </span>
                    <span className="ml-2 text-muted-foreground">
                      {it.itemName}
                    </span>
                  </td>
                  {hasEvSerials && (
                    <td className="p-3 font-mono text-xs text-muted-foreground">
                      {[it.vin, it.motorSerial, it.batterySerial]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </td>
                  )}
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(it.qty)} {it.uom}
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

      {/* Dispatch dialog */}
      <Dialog open={dispatchOpen} onOpenChange={setDispatchOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Dispatch {dn.name}</DialogTitle>
            <DialogDescription>
              Record transport details and mark the shipment dispatched.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["transporter", "Transporter"],
                ["vehicleNo", "Vehicle No"],
                ["driverName", "Driver"],
                ["destination", "Destination"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <label className="text-xs text-muted-foreground">{label}</label>
                <Input
                  className="mt-1"
                  value={t[k]}
                  onChange={(e) => setT((p) => ({ ...p, [k]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDispatchOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={dispatch.isPending}
              onClick={() =>
                dispatch.mutate(
                  { id: dn.id, t },
                  { onSuccess: () => setDispatchOpen(false) },
                )
              }
            >
              {dispatch.isPending ? "Dispatching…" : "Dispatch"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm delivery dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirm delivery</DialogTitle>
            <DialogDescription>
              The dealer confirms receipt of this delivery.
            </DialogDescription>
          </DialogHeader>
          <div>
            <label className="text-xs text-muted-foreground">
              Received by (dealer storekeeper)
            </label>
            <Input
              className="mt-1"
              value={receivedBy}
              onChange={(e) => setReceivedBy(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={confirmDelivery.isPending}
              onClick={() =>
                confirmDelivery.mutate(
                  { id: dn.id, receivedBy },
                  { onSuccess: () => setConfirmOpen(false) },
                )
              }
            >
              {confirmDelivery.isPending ? "Confirming…" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Exception dialog */}
      <Dialog open={exceptionOpen} onOpenChange={setExceptionOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Flag delivery exception</DialogTitle>
            <DialogDescription>
              Shortage, damage or rejected delivery.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={3}
            placeholder="What happened…"
            value={exNote}
            onChange={(e) => setExNote(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setExceptionOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={flagException.isPending}
              onClick={() =>
                flagException.mutate(
                  { id: dn.id, note: exNote },
                  { onSuccess: () => setExceptionOpen(false) },
                )
              }
            >
              {flagException.isPending ? "Flagging…" : "Flag exception"}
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
              {confirm === "delete" ? `Delete ${dn.name}?` : `Cancel ${dn.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "This permanently deletes the draft delivery note."
                : "This returns the delivered stock and reverses any linked order fulfilment."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              disabled={del.isPending || cancel.isPending}
              onClick={(ev) => {
                ev.preventDefault();
                if (confirm === "delete") {
                  del.mutate(dn.id, {
                    onSuccess: () => {
                      setConfirm(null);
                      router.push("/selling/delivery-note");
                    },
                  });
                } else {
                  cancel.mutate(dn.id, { onSuccess: () => setConfirm(null) });
                }
              }}
            >
              {confirm === "delete" ? "Delete" : "Cancel Note"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
