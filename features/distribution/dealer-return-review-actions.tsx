"use client";

import { useState } from "react";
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
import { useAcceptDealerReturn, useRejectDealerReturn } from "./queries";

// Stock / Admin reviews a pending dealer return on its detail page: accept
// (posts the movement — restock or scrap, optionally with a replacement) or
// reject (nothing moves). Confirmation + optional note kept on the return.
export function DealerReturnReviewActions({
  id,
  status,
  writeOff,
  onDone,
}: {
  id: string;
  status: string;
  writeOff: boolean;
  onDone?: () => void;
}) {
  const canReview = useCanWrite("stock");
  const accept = useAcceptDealerReturn();
  const reject = useRejectDealerReturn();
  const [mode, setMode] = useState<"accept" | "reject" | null>(null);
  const [disposition, setDisposition] = useState<"scrap" | "replace">("scrap");
  const [note, setNote] = useState("");

  if (status !== "Pending" || !canReview) return null;

  const busy = accept.isPending || reject.isPending;
  const close = () => {
    setMode(null);
    setDisposition("scrap");
    setNote("");
  };

  function confirm() {
    const opts = {
      onSuccess: () => {
        close();
        onDone?.();
      },
    };
    if (mode === "accept")
      accept.mutate(
        { id, mode: writeOff ? disposition : "scrap", note: note.trim() || undefined },
        opts,
      );
    else reject.mutate({ id, note: note.trim() || undefined }, opts);
  }

  const acceptVerb = writeOff ? "scrap or replace it" : "return it to stock";

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 shadow-sm">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Review this return</span>{" "}
          — accept to {acceptVerb}, or reject to leave it with the dealer.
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
                  ? "Pick what happens to the damaged item."
                  : "This posts the return — the items move back to their home warehouse as usable stock."
                : "Nothing moves — the stock stays with the dealer. They can raise the return again if needed."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {mode === "accept" && writeOff && (
            <div className="space-y-2">
              {([
                {
                  key: "scrap" as const,
                  title: "Scrap it",
                  body: "The item leaves inventory for good — the dealer's holding drops by this quantity. Can't be undone.",
                },
                {
                  key: "replace" as const,
                  title: "Replace it",
                  body: "Scrap the damaged one AND allocate a fresh one from its home warehouse back to the dealer — their holding stays level, main inventory drops by one.",
                },
              ]).map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => setDisposition(o.key)}
                  className={
                    "w-full rounded-lg border p-3 text-left transition-colors " +
                    (disposition === o.key
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "hover:bg-muted/40")
                  }
                >
                  <p className="text-sm font-medium">{o.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{o.body}</p>
                </button>
              ))}
            </div>
          )}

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
                    ? disposition === "replace"
                      ? "Confirm — scrap & replace"
                      : "Confirm & scrap"
                    : "Confirm & restock"
                  : "Confirm reject"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
