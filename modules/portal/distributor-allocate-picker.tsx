"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, PackagePlus } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";

type StockItem = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  qty: number;
};
type Dealer = { id: string; name: string; warehouseId: string | null };

// Allocate with a dealer PICKER (used from /portal/requests, where no dealer is
// pre-selected). The per-dealer variant lives in distributor-allocate-form.
export function DistributorAllocatePicker({
  dealers,
  ownStock,
}: {
  dealers: Dealer[];
  ownStock: StockItem[];
}) {
  const router = useRouter();
  const [dealerId, setDealerId] = useState("");
  const [lines, setLines] = useState<{ itemId: string; qty: number }[]>([
    { itemId: "", qty: 1 },
  ]);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);

  const allocatable = dealers.filter((d) => d.warehouseId);

  async function submit() {
    if (!dealerId) {
      toast.error("Pick a dealer");
      return;
    }
    const valid = lines.filter((l) => l.itemId && l.qty > 0);
    if (!valid.length) {
      toast.error("Add at least one item with a quantity");
      return;
    }
    for (const l of valid) {
      const s = ownStock.find((x) => x.itemId === l.itemId);
      if (s && l.qty > s.qty) {
        toast.error(`Only ${s.qty} ${s.uom} of ${s.itemName} available`);
        return;
      }
    }
    setBusy(true);
    try {
      await api.post("/portal/distributor/allocate", {
        dealerId,
        lines: valid,
        remarks: remarks || undefined,
      });
      toast.success(
        `Stock allocated to ${dealers.find((d) => d.id === dealerId)?.name}`,
      );
      router.push("/portal/requests?tab=todealers");
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "Allocation failed",
      );
    } finally {
      setBusy(false);
    }
  }

  if (ownStock.length === 0) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          Your distribution store is empty — request stock from Seeka first, then
          allocate it to your dealers.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div className="space-y-1.5">
          <Label>Dealer</Label>
          <Combobox
            className="w-full sm:max-w-sm"
            options={allocatable.map((d) => ({ value: d.id, label: d.name }))}
            value={dealerId}
            onChange={setDealerId}
            placeholder="Pick a dealer…"
            searchPlaceholder="Search your dealers…"
          />
        </div>

        <div className="border-t pt-3" />

        {lines.map((l, i) => {
          const picked = ownStock.find((s) => s.itemId === l.itemId);
          return (
            <div key={i} className="flex items-start gap-2">
              <div className="flex-1">
                {i === 0 && <Label className="mb-1 block">Item</Label>}
                <Combobox
                  className="w-full"
                  options={ownStock.map((s) => ({
                    value: s.itemId,
                    label: `${s.itemName} · ${s.qty} ${s.uom} available`,
                  }))}
                  value={l.itemId}
                  onChange={(v) =>
                    setLines((a) => a.map((x, j) => (j === i ? { ...x, itemId: v } : x)))
                  }
                  placeholder="Pick an item from your stock…"
                  searchPlaceholder="Search your stock…"
                />
                {picked && l.qty > picked.qty && (
                  <p className="mt-0.5 text-[11px] text-amber-600">
                    Only {picked.qty} {picked.uom} available
                  </p>
                )}
              </div>
              <div className="w-24">
                {i === 0 && <Label className="mb-1 block">Qty</Label>}
                <Input
                  type="number"
                  min="1"
                  value={l.qty}
                  onChange={(e) =>
                    setLines((a) =>
                      a.map((x, j) =>
                        j === i ? { ...x, qty: Number(e.target.value) || 0 } : x,
                      ),
                    )
                  }
                />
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
            placeholder="e.g. monthly restock…"
          />
        </div>

        <div className="flex justify-end pt-1">
          <Button disabled={busy} onClick={submit}>
            <PackagePlus className="size-4" />
            {busy ? "Allocating…" : "Allocate"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
