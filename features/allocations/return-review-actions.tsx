"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useCanWrite } from "@/components/session-context";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAcceptReturn, useRejectReturn } from "./queries";

// Stock / Admin reviews a pending return right on its detail page: accept (posts
// the stock movement — restock or scrap) or reject (nothing moves), each with a
// confirmation and an optional note that's kept on the return.
export function ReturnReviewActions({
  id,
  status,
  writeOff,
}: {
  id: string;
  status: string;
  writeOff: boolean;
}) {
  const router = useRouter();
  const canReview = useCanWrite("stock");
  const accept = useAcceptReturn();
  const reject = useRejectReturn();
  const [mode, setMode] = useState<"accept" | "reject" | null>(null);
  const [note, setNote] = useState("");

  // Only a pending return can be acted on, and only by Stock / Admin.
  if (status !== "Pending" || !canReview) return null;

  const busy = accept.isPending || reject.isPending;
  const close = () => {
    setMode(null);
    setNote("");
  };

  function confirm() {
    const payload = { id, note: note.trim() || undefined };
    const opts = {
      onSuccess: () => {
        close();
        router.refresh();
      },
    };
    if (mode === "accept") accept.mutate(payload, opts);
    else reject.mutate(payload, opts);
  }

  const acceptVerb = writeOff ? "scrap it from the store" : "return it to stock";

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 shadow-sm">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Review this return</span>{" "}
          — accept to {acceptVerb}, or reject to leave it in the team&apos;s store.
        </p>
        <div className="flex gap-2">
          <Button onClick={() => setMode("accept")} disabled={busy}>
            <Check className="size-4" /> Accept
          </Button>
          <Button
            variant="outline"
            className="text-destructive"
            onClick={() => setMode("reject")}
            disabled={busy}
          >
            <X className="size-4" /> Reject
          </Button>
        </div>
      </div>

      <AlertDialog open={mode !== null} onOpenChange={(o) => !o && close()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {mode === "accept" ? "Accept this return?" : "Reject this return?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {mode === "accept"
                ? writeOff
                  ? "This writes the items off — they leave inventory for good (scrapped from the store). This can't be undone."
                  : "This posts the return — the items move back to their home warehouse as usable stock."
                : "Nothing moves — the materials stay in the team's store. The team can raise the return again if needed."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="review-note">Note {mode === "reject" ? "" : "(optional)"}</Label>
            <Textarea
              id="review-note"
              rows={2}
              placeholder={
                mode === "accept"
                  ? "Anything to record about this acceptance…"
                  : "Why is this being rejected?"
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <Button
              onClick={confirm}
              disabled={busy}
              variant={mode === "reject" ? "destructive" : "default"}
            >
              {busy
                ? "Working…"
                : mode === "accept"
                  ? writeOff
                    ? "Confirm & scrap"
                    : "Confirm & restock"
                  : "Confirm reject"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
