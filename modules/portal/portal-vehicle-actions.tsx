"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PackageCheck, Store, ClipboardCheck, CheckCircle2 } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PdiDraft } from "./portal-pdi-form";

type DialogKind = null | "receive" | "allocate";

export function PortalVehicleActions({
  vehicleId,
  status,
  isDistributor,
  childDealers,
  pdiDraft,
}: {
  vehicleId: string;
  status: string;
  isDistributor: boolean;
  childDealers: { id: string; name: string }[];
  pdiDraft?: PdiDraft | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<DialogKind>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [childId, setChildId] = useState("");

  const base = `/portal/stock/vehicle/${vehicleId}`;
  const close = () => setOpen(null);
  function reset(k: DialogKind) {
    setNote("");
    setChildId("");
    setOpen(k);
  }

  async function run(url: string, body: unknown, okMsg: string) {
    setBusy(true);
    try {
      await api.post(`/portal/vehicles/${vehicleId}/${url}`, body);
      toast.success(okMsg);
      close();
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Something went wrong",
      );
    } finally {
      setBusy(false);
    }
  }

  // The one primary action for the current stage. PDI and Delivery are full
  // pages (long forms); receive / allocate stay as quick dialogs.
  const atDistributor = status === "AT_DISTRIBUTOR";
  const action =
    status === "IN_TRANSIT" ? (
      <Button onClick={() => reset("receive")}>
        <PackageCheck className="size-4" /> Confirm receipt
      </Button>
    ) : atDistributor && isDistributor ? (
      <Button onClick={() => reset("allocate")}>
        <Store className="size-4" /> Allocate to my dealer
      </Button>
    ) : status === "AT_DEALER" ? (
      <Button asChild>
        <Link href={`${base}/pdi`}>
          <ClipboardCheck className="size-4" /> {pdiDraft ? "Resume PDI" : "Run PDI"}
        </Link>
      </Button>
    ) : status === "PDI_DONE" ? (
      <Button asChild>
        <Link href={`${base}/deliver`}>
          <CheckCircle2 className="size-4" /> Deliver to customer
        </Link>
      </Button>
    ) : status === "ALLOCATED" ? (
      <span className="text-sm text-muted-foreground">Awaiting dispatch from Seeka.</span>
    ) : null;

  if (!action) return null;

  return (
    <>
      {action}

      {/* Receive */}
      <Dialog open={open === "receive"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm receipt</DialogTitle>
            <DialogDescription>Mark this vehicle as arrived in your warehouse.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Note (optional)</Label>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. received in good condition…" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button disabled={busy} onClick={() => run("receive", { note: note || undefined }, "Receipt confirmed")}>
              Confirm receipt
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Allocate to my dealer (distributor) */}
      <Dialog open={open === "allocate"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Allocate to my dealer</DialogTitle>
            <DialogDescription>Send this vehicle to one of your dealers — it goes in transit to them.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Dealer</Label>
            <Select value={childId || undefined} onValueChange={setChildId}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Select a dealer…" /></SelectTrigger>
              <SelectContent>
                {childDealers.map((d) => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {childDealers.length === 0 && (
              <p className="text-xs text-amber-600">You have no dealers yet — add one under your network first.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button disabled={busy || !childId} onClick={() => run("allocate-to-dealer", { dealerId: childId }, "Allocated — in transit to your dealer")}>
              Allocate to dealer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
