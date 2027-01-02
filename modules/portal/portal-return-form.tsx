"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, Undo2 } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type StockItem = { itemId: string; itemName: string; uom: string; qty: number };

const REASONS = [
  "Excess / unused",
  "Damaged / defective",
  "Wrong item",
  "Replacement needed",
];

export function PortalReturnForm({
  stock,
  preselectId,
  distributorName,
}: {
  stock: StockItem[];
  preselectId?: string;
  distributorName?: string | null;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("Excess / unused");
  const [remarks, setRemarks] = useState("");
  // A child dealer picks who reviews the return first.
  const [target, setTarget] = useState<"distributor" | "seeka">(
    distributorName ? "distributor" : "seeka",
  );
  const [lines, setLines] = useState<{ itemId: string; qty: number }[]>([
    { itemId: preselectId ?? "", qty: 1 },
  ]);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const valid = lines.filter((l) => l.itemId && l.qty > 0);
    if (!valid.length) {
      toast.error("Add at least one item with a quantity");
      return;
    }
    for (const l of valid) {
      const s = stock.find((x) => x.itemId === l.itemId);
      if (s && l.qty > s.qty) {
        toast.error(`You only hold ${s.qty} ${s.uom} of ${s.itemName}`);
        return;
      }
    }
    setBusy(true);
    try {
      await api.post("/portal/returns", {
        reason,
        remarks: remarks || undefined,
        lines: valid,
        target: distributorName ? target : "seeka",
      });
      toast.success(
        distributorName && target === "distributor"
          ? `Return raised — ${distributorName} will review it`
          : "Return raised — Seeka will review it",
      );
      router.push("/portal/stock");
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "Could not raise the return",
      );
    } finally {
      setBusy(false);
    }
  }

  if (stock.length === 0) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          You have no stock to return yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div className="space-y-1.5 sm:max-w-xs">
          <Label>Reason</Label>
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REASONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            Damaged / Replacement-needed items are scrapped and a fresh one sent;
            Excess / Wrong items go back to stock — the reviewer decides.
          </p>
        </div>

        {distributorName && (
          <div className="space-y-1.5 sm:max-w-xs">
            <Label>Send to</Label>
            <Select
              value={target}
              onValueChange={(v) => setTarget(v as "distributor" | "seeka")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="distributor">{distributorName} (my distributor)</SelectItem>
                <SelectItem value="seeka">Seeka (factory)</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              {target === "distributor"
                ? `${distributorName} reviews it first and escalates it to Seeka.`
                : "Goes straight to Seeka for review."}
            </p>
          </div>
        )}

        <div className="border-t pt-3" />

        {lines.map((l, i) => {
          const picked = stock.find((s) => s.itemId === l.itemId);
          return (
            <div key={i} className="flex items-start gap-2">
              <div className="flex-1">
                {i === 0 && <Label className="mb-1 block">Item</Label>}
                <Combobox
                  className="w-full"
                  options={stock.map((s) => ({
                    value: s.itemId,
                    label: `${s.itemName} · you hold ${s.qty} ${s.uom}`,
                  }))}
                  value={l.itemId}
                  onChange={(v) =>
                    setLines((a) => a.map((x, j) => (j === i ? { ...x, itemId: v } : x)))
                  }
                  placeholder="Pick an item you hold…"
                  searchPlaceholder="Search your stock…"
                />
                {picked && (
                  <p
                    className={
                      "mt-0.5 text-[11px] font-medium " +
                      (picked.qty > 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400")
                    }
                  >
                    {picked.qty > 0
                      ? `you hold ${picked.qty} ${picked.uom} — return up to ${picked.qty}`
                      : `you hold 0 ${picked.uom} — nothing to return`}
                  </p>
                )}
                {picked && l.qty > picked.qty && (
                  <p className="mt-0.5 text-[11px] text-amber-600">
                    You only hold {picked.qty} {picked.uom}
                  </p>
                )}
              </div>
              <div className="w-24">
                {i === 0 && <Label className="mb-1 block">Qty</Label>}
                {(() => {
                  const over = !!picked && l.qty > picked.qty;
                  return (
                    <>
                      <Input
                        type="number"
                        min="1"
                        max={picked ? picked.qty : undefined}
                        aria-invalid={over}
                        className={
                          over
                            ? "border-amber-500 focus-visible:ring-amber-500"
                            : undefined
                        }
                        value={l.qty}
                        onChange={(e) =>
                          setLines((a) =>
                            a.map((x, j) => {
                              if (j !== i) return x;
                              const raw = Number(e.target.value) || 0;
                              // Hard-cap at the held amount so you can't return more than you hold.
                              const qty = picked
                                ? Math.min(Math.max(raw, 0), picked.qty)
                                : Math.max(raw, 0);
                              return { ...x, qty };
                            }),
                          )
                        }
                      />
                      {over && (
                        <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400">
                          max {picked.qty}
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={i === 0 ? "mt-6 size-9 shrink-0" : "size-9 shrink-0"}
                onClick={() => setLines((a) => a.filter((_, j) => j !== i))}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          );
        })}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setLines((a) => [...a, { itemId: "", qty: 1 }])}
        >
          <Plus className="size-4" /> Add item
        </Button>

        <div className="space-y-1.5 pt-1">
          <Label>Remarks (optional)</Label>
          <Textarea
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Describe the issue…"
          />
        </div>

        <div className="flex justify-end pt-1">
          <Button disabled={busy} onClick={submit}>
            <Undo2 className="size-4" />
            {busy ? "Raising…" : "Raise return"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
