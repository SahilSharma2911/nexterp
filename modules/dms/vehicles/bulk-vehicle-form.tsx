"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, Car } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useItemOptions } from "@/features/items/queries";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { dealerNetworkLabel } from "@/modules/dms/dealers/schema";
import { useWarrantyPlanOptions } from "@/modules/dms/warranty-plans/queries";

type Line = { key: number; itemId: string; qty: string; color: string; warrantyPlanId: string };

// Bulk register finished-good units: pick one or more models + a quantity each.
// Each unit gets an auto VIN; only catalog details are set — the dealer fills in
// the per-unit identity (serials, battery, RTO) later. Optionally allocate the
// whole batch to a dealer / distributor in one step.
export function BulkVehicleForm({ presetItemIds = [] }: { presetItemIds?: string[] }) {
  const router = useRouter();
  const { data: items = [] } = useItemOptions("finishedGood");
  const { data: dealers = [] } = useDealerOptions();
  const { data: plans = [] } = useWarrantyPlanOptions();

  let seed = 0;
  const blank = (id = ""): Line => ({ key: seed++, itemId: id, qty: "1", color: "", warrantyPlanId: "" });
  const initial: Line[] =
    presetItemIds.length > 0 ? presetItemIds.map((id) => blank(id)) : [blank()];

  const [lines, setLines] = useState<Line[]>(initial);
  const [dealerId, setDealerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [nextKey, setNextKey] = useState(seed);

  const setLine = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = () => {
    setLines((ls) => [...ls, { key: nextKey, itemId: "", qty: "1", color: "", warrantyPlanId: "" }]);
    setNextKey((k) => k + 1);
  };
  const removeLine = (key: number) => setLines((ls) => ls.filter((l) => l.key !== key));

  // Current on-hand stock per finished good — you can't register more units than
  // are in stock, so the form shows it live and caps the quantity.
  const onHandById = new Map(items.map((i) => [i.id, i.onHand]));
  const availFor = (itemId: string) => (itemId ? (onHandById.get(itemId) ?? 0) : null);
  const itemOpts = items.map((i) => ({
    value: i.id,
    label: `${i.itemCode} — ${i.itemName} · ${i.onHand} in stock`,
  }));
  const dealerOpts = dealers.map((d) => ({
    value: d.id,
    label: `${d.name} · ${d.code} (${dealerNetworkLabel(d)})`,
  }));
  const planOpts = plans.map((p) => ({ value: p.id, label: `${p.name} · ${p.code}` }));

  const valid = lines.filter((l) => l.itemId && Math.floor(Number(l.qty)) > 0);
  const totalUnits = valid.reduce((s, l) => s + Math.floor(Number(l.qty)), 0);
  // A line is over-limit if its qty exceeds the finished good's on-hand stock.
  const overSome = lines.some((l) => {
    const a = availFor(l.itemId);
    return a !== null && Math.floor(Number(l.qty) || 0) > a;
  });
  const ready = valid.length > 0 && totalUnits > 0 && !overSome;

  async function submit() {
    if (!ready) return;
    setBusy(true);
    try {
      const { data } = await api.post<{ created: number; allocated: number }>("/vehicles/bulk", {
        lines: valid.map((l) => ({
          itemId: l.itemId,
          qty: Math.floor(Number(l.qty)),
          color: l.color || null,
          warrantyPlanId: l.warrantyPlanId || null,
        })),
        dealerId: dealerId || null,
      });
      toast.success(
        `Created ${data.created} unit${data.created === 1 ? "" : "s"}` +
          (data.allocated ? ` · allocated ${data.allocated} to the dealer` : ""),
      );
      router.push("/dms/vehicles");
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Could not create the units",
      );
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Models &amp; quantities</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {lines.map((l) => {
            const avail = availFor(l.itemId);
            const qtyNum = Math.floor(Number(l.qty) || 0);
            const over = avail !== null && qtyNum > avail;
            return (
            <div key={l.key} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1.5">
                  <Label className="text-xs">Finished good</Label>
                  <Combobox
                    options={itemOpts}
                    value={l.itemId}
                    onChange={(v) => {
                      // Clamp the quantity to the newly-picked model's stock.
                      const a = availFor(v);
                      const q = a !== null && qtyNum > a ? String(Math.max(a, 0)) : l.qty;
                      setLine(l.key, { itemId: v, qty: q });
                    }}
                    placeholder="Pick a model…"
                    searchPlaceholder="Search finished goods…"
                  />
                  {l.itemId && (
                    <p className={"text-[11px] font-medium " + (avail && avail > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")}>
                      {avail && avail > 0
                        ? `${avail} in stock — you can register up to ${avail}`
                        : "0 in stock — build more via a Work Order first"}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground"
                  disabled={lines.length === 1}
                  onClick={() => removeLine(l.key)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-[110px_minmax(0,1fr)_minmax(0,1.3fr)]">
                <div className="space-y-1.5">
                  <Label className="text-xs">Quantity</Label>
                  <Input
                    type="number"
                    min={1}
                    max={avail ?? undefined}
                    value={l.qty}
                    aria-invalid={over}
                    className={over ? "border-amber-500 focus-visible:ring-amber-500" : undefined}
                    onChange={(e) => {
                      // Hard-cap at available stock — can't register more than exist.
                      const raw = Math.floor(Number(e.target.value) || 0);
                      const capped = avail !== null ? Math.min(Math.max(raw, 0), avail) : raw;
                      setLine(l.key, { qty: String(capped) });
                    }}
                  />
                  {over && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">max {avail}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Colour (optional)</Label>
                  <Input
                    value={l.color}
                    placeholder="e.g. Pearl White"
                    onChange={(e) => setLine(l.key, { color: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Warranty plan</Label>
                  <Combobox
                    options={planOpts}
                    value={l.warrantyPlanId}
                    onChange={(v) => setLine(l.key, { warrantyPlanId: v })}
                    placeholder="Attach a plan…"
                    searchPlaceholder="Search plans…"
                  />
                </div>
              </div>
            </div>
            );
          })}
          <Button type="button" variant="outline" size="sm" onClick={addLine}>
            <Plus className="size-4" /> Add model
          </Button>
          <p className="text-xs text-muted-foreground">
            Each unit gets an auto-generated VIN and the model&apos;s catalog details only — the
            warranty plan is per model (attach a different one per line). Serials, battery health
            and RTO are filled in later (by the dealer).
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Allocate (optional)</CardTitle>
        </CardHeader>
        <CardContent>
          <Label className="text-xs">Dealer / distributor</Label>
          <div className="mt-1.5 max-w-md">
            <Combobox
              options={dealerOpts}
              value={dealerId}
              onChange={setDealerId}
              placeholder="Keep in stock, or pick a party to allocate to…"
              searchPlaceholder="Search dealers / distributors…"
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Leave empty to keep the units in stock (allocate later via FIFO). Pick a party to
            allocate the whole batch to them now.
          </p>
        </CardContent>
      </Card>

      <div className="sticky bottom-0 -mx-1 flex items-center justify-between gap-2 border-t bg-background/95 px-1 py-3 backdrop-blur">
        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <Car className="size-4" />
          {totalUnits} unit{totalUnits === 1 ? "" : "s"} will be created
        </span>
        <Button disabled={busy || !ready} onClick={submit}>
          {busy ? "Creating…" : `Create ${totalUnits} unit${totalUnits === 1 ? "" : "s"}`}
        </Button>
      </div>
    </div>
  );
}
