"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarPlus, Repeat, Printer, XCircle } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Cover = { id: string; label: string };

function err(e: unknown) {
  return (
    (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
    "Something went wrong"
  );
}

export function RegistrationActionBar({
  id,
  coverages,
  certHref,
  cancelled,
  canWrite,
}: {
  id: string;
  coverages: Cover[];
  certHref: string;
  cancelled: boolean;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<"extend" | "transfer" | "cancel" | null>(null);
  const [busy, setBusy] = useState(false);

  // extend
  const [warrantyId, setWarrantyId] = useState(coverages[0]?.id ?? "");
  const [months, setMonths] = useState(12);
  const [km, setKm] = useState("");
  const [reason, setReason] = useState("");
  // transfer
  const [toCustomer, setToCustomer] = useState("");
  const [note, setNote] = useState("");

  const close = () => setOpen(null);

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      close();
      router.refresh();
    } catch (e) {
      toast.error(err(e));
    } finally {
      setBusy(false);
    }
  }

  const extend = () =>
    run(
      () =>
        api.post(`/warranty-registrations/${id}/extend`, {
          warrantyId,
          addedMonths: months,
          addedKm: km === "" ? null : Number(km),
          reason: reason || null,
        }),
      "Coverage extended",
    );

  const transfer = () =>
    run(
      () =>
        api.post(`/warranty-registrations/${id}/transfer`, {
          registrationId: id,
          toCustomer,
          note: note || null,
        }),
      "Ownership transferred",
    );

  const cancel = () =>
    run(
      () => api.post(`/warranty-registrations/${id}/void`, {}),
      "Warranty cancelled",
    );

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {canWrite && !cancelled && (
          <>
            <Button onClick={() => setOpen("extend")}>
              <CalendarPlus className="size-4" /> Extend Warranty
            </Button>
            <Button variant="outline" onClick={() => setOpen("transfer")}>
              <Repeat className="size-4" /> Transfer Warranty
            </Button>
          </>
        )}
        <Button variant="outline" asChild>
          <Link href={certHref}>
            <Printer className="size-4" /> Print Certificate
          </Link>
        </Button>
        {canWrite && !cancelled && (
          <Button
            variant="outline"
            className="ml-auto text-destructive hover:text-destructive"
            onClick={() => setOpen("cancel")}
          >
            <XCircle className="size-4" /> Cancel Warranty
          </Button>
        )}
      </div>

      {/* Extend */}
      <Dialog open={open === "extend"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Extend a coverage</DialogTitle>
            <DialogDescription>
              Add time / distance to one component. The original term is kept on record.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Coverage</Label>
              <Select value={warrantyId} onValueChange={setWarrantyId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pick a coverage" />
                </SelectTrigger>
                <SelectContent>
                  {coverages.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>Add months</Label>
                <Input
                  type="number"
                  min={0}
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Add km (optional)</Label>
                <Input
                  type="number"
                  min={0}
                  value={km}
                  onChange={(e) => setKm(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Reason (optional)</Label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={extend} disabled={busy || !warrantyId}>
              {busy ? "Working…" : "Extend coverage"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Transfer */}
      <Dialog open={open === "transfer"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer ownership</DialogTitle>
            <DialogDescription>
              Record a new owner. Transferable coverages carry over to them.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>New owner name</Label>
              <Input value={toCustomer} onChange={(e) => setToCustomer(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Note (optional)</Label>
              <Input value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={transfer} disabled={busy || !toCustomer.trim()}>
              {busy ? "Working…" : "Transfer to new owner"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel / void */}
      <AlertDialog open={open === "cancel"} onOpenChange={(o) => !o && close()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this warranty?</AlertDialogTitle>
            <AlertDialogDescription>
              This voids the certificate and every component coverage under it.
              Settled claims are unaffected. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Keep warranty</AlertDialogCancel>
            <Button variant="destructive" onClick={cancel} disabled={busy}>
              {busy ? "Cancelling…" : "Cancel warranty"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
