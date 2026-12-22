"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useItemOptions } from "@/features/items/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import {
  DAMAGE_SOURCES,
  DAMAGE_SOURCE_LABELS,
  type DamageSource,
} from "./schema";
import { useReportDamage } from "./queries";

// Full-page form (no modal) for reporting damaged / rejected stock.
export function ReportDamageForm() {
  const router = useRouter();
  const { data: items = [] } = useItemOptions();
  const { data: warehouses = [] } = useWarehouseOptions();
  const report = useReportDamage();

  // Prefill from the caller's context (e.g. a Work Order's "Report damage" link
  // passes the finished item, FG warehouse, damaged qty, source & a reason).
  const sp = useSearchParams();
  const spSource = sp.get("source");
  const [itemId, setItemId] = useState(sp.get("item") ?? "");
  const [warehouseId, setWarehouseId] = useState(sp.get("wh") ?? "");
  const [qty, setQty] = useState(() => {
    const q = Number(sp.get("qty"));
    return q > 0 ? q : 1;
  });
  const [source, setSource] = useState<DamageSource>(
    DAMAGE_SOURCES.includes(spSource as DamageSource)
      ? (spSource as DamageSource)
      : "PRODUCTION",
  );
  const [reason, setReason] = useState(sp.get("reason") ?? "");
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    try {
      await report.mutateAsync({ itemId, warehouseId, qty, source, reason });
      router.push("/stock/rejections");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to report damage");
    }
  }

  return (
    <Card>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Marks the quantity as damaged — it leaves sellable stock but stays on
          hand until you scrap or restore it.
        </p>
        <div>
          <Label className="text-xs">Item</Label>
          <Combobox
            options={items.map((it) => ({
              value: it.id,
              label: `${it.itemCode} — ${it.itemName}`,
            }))}
            value={itemId}
            onChange={setItemId}
            placeholder="Select an item…"
            searchPlaceholder="Search items…"
          />
        </div>
        <div>
          <Label className="text-xs">Warehouse</Label>
          <Combobox
            options={warehouses.map((w) => ({
              value: w.id,
              label: w.warehouseName,
            }))}
            value={warehouseId}
            onChange={setWarehouseId}
            placeholder="Where it is now…"
            searchPlaceholder="Search warehouses…"
          />
        </div>
        <div>
          <Label className="text-xs">Where was it found?</Label>
          <Select value={source} onValueChange={(v) => setSource(v as DamageSource)}>
            <SelectTrigger className="mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DAMAGE_SOURCES.map((s) => (
                <SelectItem key={s} value={s}>
                  {DAMAGE_SOURCE_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Quantity</Label>
          <Input
            type="number"
            min="0"
            step="0.001"
            className="mt-1"
            value={qty}
            onChange={(e) =>
              setQty(e.target.value === "" ? 0 : Number(e.target.value))
            }
          />
        </div>
        <div>
          <Label className="text-xs">What&apos;s wrong?</Label>
          <Input
            className="mt-1"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. casing cracked on the line"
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
            disabled={
              !itemId ||
              !warehouseId ||
              !(qty > 0) ||
              !reason.trim() ||
              report.isPending
            }
            onClick={submit}
          >
            {report.isPending ? "Saving…" : "Report damage"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
