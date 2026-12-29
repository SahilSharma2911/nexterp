"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowUpFromLine, X } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/confirm-dialog";

// Escalate-to-Seeka / Decline actions for one child-dealer return, shared by the
// distributor's Dealer-returns table and the return detail page.
export function DistributorReturnActions({
  id,
  name,
  dealerName,
  size = "sm",
}: {
  id: string;
  name: string;
  dealerName?: string | null;
  size?: "sm" | "default";
}) {
  const router = useRouter();
  const [action, setAction] = useState<"escalate" | "decline" | null>(null);
  const [note, setNote] = useState("");

  function ask(a: "escalate" | "decline") {
    setNote("");
    setAction(a);
  }

  async function run() {
    if (!action) return;
    await api.post("/portal/distributor/returns", {
      id,
      action,
      note: note.trim() || undefined,
    });
    toast.success(action === "escalate" ? "Escalated to Seeka" : "Return declined");
    router.refresh();
  }

  const escalate = action === "escalate";

  return (
    <>
      <div className="flex justify-end gap-1.5">
        <Button size={size} onClick={() => ask("escalate")}>
          <ArrowUpFromLine className="size-4" /> Escalate
        </Button>
        <Button size={size} variant="outline" onClick={() => ask("decline")}>
          <X className="size-4" /> Decline
        </Button>
      </div>
      <ConfirmDialog
        open={!!action}
        onOpenChange={(o) => !o && setAction(null)}
        title={escalate ? `Escalate ${name} to Seeka?` : `Decline ${name}?`}
        description={
          escalate
            ? `${dealerName ?? "This dealer"}'s return will be forwarded to Seeka, who will scrap or replace it.`
            : `This sends the return back to ${dealerName ?? "the dealer"} — the stock stays with them. Nothing is scrapped or replaced.`
        }
        confirmLabel={escalate ? "Escalate to Seeka" : "Decline return"}
        destructive={!escalate}
        onConfirm={run}
      >
        <div className="space-y-1.5">
          <Label>{escalate ? "Note for Seeka (optional)" : "Reason (optional)"}</Label>
          <Textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              escalate
                ? "e.g. customer reported a cracked shell…"
                : "e.g. still within usable condition…"
            }
          />
        </div>
      </ConfirmDialog>
    </>
  );
}
