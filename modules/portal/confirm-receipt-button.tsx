"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PackageCheck } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/confirm-dialog";

export function ConfirmReceiptButton({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");

  async function confirm() {
    await api.post(`/portal/requests/${requestId}/receive`, {
      note: note.trim() || undefined,
    });
    toast.success("Receipt confirmed — thank you");
    router.refresh();
  }

  return (
    <>
      <Button onClick={() => { setNote(""); setOpen(true); }}>
        <PackageCheck className="size-4" /> Confirm receipt
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Confirm you received this stock?"
        description="This marks the allocation as received into your warehouse. Add a note if anything was short or damaged."
        confirmLabel="Confirm receipt"
        destructive={false}
        onConfirm={confirm}
      >
        <div className="space-y-1.5">
          <Label>Note (optional)</Label>
          <Textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. all items received in good condition…"
          />
        </div>
      </ConfirmDialog>
    </>
  );
}
