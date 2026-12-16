"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtQty } from "@/lib/format";
import { useRejections, useScrapDamaged, useRestoreDamaged } from "./queries";

// Full-page scrap / restore of a damaged line. The line is identified by its
// item + warehouse in the URL; we read the current damaged qty from the register.
export function DispositionForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const itemId = sp.get("item") ?? "";
  const warehouseId = sp.get("wh") ?? "";
  const mode = sp.get("mode") === "restore" ? "restore" : "scrap";

  const { data } = useRejections();
  const row = (data?.open ?? []).find(
    (r) => r.itemId === itemId && r.warehouseId === warehouseId,
  );

  const scrap = useScrapDamaged();
  const restore = useRestoreDamaged();
  const mut = mode === "scrap" ? scrap : restore;

  // Default the qty to the whole damaged lot until the user edits it.
  const [qty, setQty] = useState<number | null>(null);
  const effQty = qty ?? row?.qty ?? 0;
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);

  if (data && !row) {
    return (
      <Card className="max-w-xl">
        <CardContent className="space-y-3 py-8 text-center">
          <p className="text-sm text-muted-foreground">
            This line isn&apos;t waiting on a decision any more — it may have
            already been scrapped or restored.
          </p>
          <Button asChild variant="outline">
            <Link href="/stock/rejections">Back to the register</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  async function submit() {
    if (!row) return;
    setErr(null);
    try {
      await mut.mutateAsync({
        itemId: row.itemId,
        warehouseId: row.warehouseId,
        qty: effQty,
        reason: reason || null,
      });
      router.push("/stock/rejections");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <Card className="max-w-xl">
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {mode === "scrap"
            ? "Writes the quantity off inventory for good — it drops off the balance and its value."
            : "Puts the quantity back into available stock (repaired or reported in error)."}
        </p>
        {row && (
          <p className="text-sm">
            <span className="font-medium">{row.itemName}</span> · {row.warehouse}{" "}
            · {fmtQty(row.qty)} damaged
          </p>
        )}
        <div>
          <Label className="text-xs">Quantity</Label>
          <Input
            type="number"
            min="0"
            step="0.001"
            max={row?.qty}
            className="mt-1"
            value={effQty}
            onChange={(e) =>
              setQty(e.target.value === "" ? 0 : Number(e.target.value))
            }
          />
        </div>
        <div>
          <Label className="text-xs">Reason (optional)</Label>
          <Input
            className="mt-1"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={mode === "scrap" ? "e.g. beyond repair" : "e.g. repaired"}
          />
        </div>
        {err && (
          <p className="rounded-md border border-red-300 bg-red-50 p-2.5 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
            {err}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => router.push("/stock/rejections")}>
            Cancel
          </Button>
          <Button
            variant={mode === "scrap" ? "destructive" : "default"}
            disabled={
              !row || !(effQty > 0) || effQty > (row?.qty ?? 0) || mut.isPending
            }
            onClick={submit}
          >
            {mut.isPending
              ? "Working…"
              : mode === "scrap"
                ? "Scrap"
                : "Restore"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
