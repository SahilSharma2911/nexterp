"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";

// Distributor forwards a replacement it received from Seeka on to the dealer.
export function ForwardReplacementButton({
  returnId,
  dealerName,
}: {
  returnId: string;
  dealerName?: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function run() {
    await api.post("/portal/distributor/returns", { id: returnId, action: "forward" });
    toast.success("Replacement forwarded to the dealer");
    router.refresh();
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Send className="size-4" /> Forward to dealer
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Forward the replacement to the dealer?"
        description={`This dispatches the replacement on to ${dealerName ?? "the dealer"} — in transit until they confirm receipt.`}
        confirmLabel="Forward to dealer"
        destructive={false}
        onConfirm={run}
      />
    </>
  );
}
