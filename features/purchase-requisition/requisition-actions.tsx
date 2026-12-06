"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShoppingCart, Ban } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { useCanWrite } from "@/components/session-context";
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

type Created = { name: string; supplierName: string }[];
type GenResult = {
  created: Created;
  skipped: { itemCode: string; reason: string }[];
};

// Purchasing-side actions on a requisition: convert the confirmed request into
// draft POs (grouped by each item's approved supplier) or cancel it.
export function RequisitionActions({
  id,
  status,
}: {
  id: string;
  status: string;
}) {
  const router = useRouter();
  const canWrite = useCanWrite("buying");
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (!canWrite) return null;
  const done = status === "ORDERED" || status === "CANCELLED";

  async function generate() {
    setBusy(true);
    try {
      const { data } = await api.post<GenResult>(
        `/purchase-requisitions/${id}/generate-pos`,
      );
      const made = data.created.length;
      const skipped = data.skipped.length;
      if (made === 0) {
        toast.warning(
          skipped > 0
            ? `No POs created — ${skipped} item(s) have no approved supplier.`
            : "Nothing to order.",
        );
      } else {
        toast.success(`Created ${made} draft PO(s)${skipped ? ` · ${skipped} skipped` : ""}`, {
          description: data.created.map((c) => `${c.name} → ${c.supplierName}`).join(", "),
          action: { label: "View POs", onClick: () => router.push("/buying/purchase-order") },
        });
      }
      router.refresh();
    } catch {
      toast.error("Couldn't generate purchase orders");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    try {
      await api.post(`/purchase-requisitions/${id}/cancel`);
      toast.success("Requisition cancelled");
      router.refresh();
    } catch {
      toast.error("Couldn't cancel");
    } finally {
      setBusy(false);
      setConfirmCancel(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {!done && (
        <>
          <Button size="sm" onClick={generate} disabled={busy}>
            <ShoppingCart className="size-4" /> Generate Purchase Orders
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-destructive"
            onClick={() => setConfirmCancel(true)}
            disabled={busy}
          >
            <Ban className="size-4" /> Cancel
          </Button>
        </>
      )}

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this requisition?</AlertDialogTitle>
            <AlertDialogDescription>
              It will no longer be actionable by Purchasing. Draft POs already
              generated are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                cancel();
              }}
            >
              Cancel requisition
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
