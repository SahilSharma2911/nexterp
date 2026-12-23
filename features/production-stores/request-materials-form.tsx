"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, Trash2, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useItemOptions } from "@/features/items/queries";
import { useCreateItemRequest } from "@/features/item-requests/queries";

// A production team's "send us materials" request, pre-scoped to their own
// store. Raises a MANUFACTURING "For production" item request; on approval the
// stock is transferred into this store. No store/channel pickers — the team
// just chooses items + quantities.
export function RequestMaterialsForm({
  storeId,
  storeName,
}: {
  storeId: string;
  storeName: string;
}) {
  const router = useRouter();
  const { data: items = [] } = useItemOptions();
  const create = useCreateItemRequest();
  const [lines, setLines] = useState<{ itemId: string; qty: number }[]>([
    { itemId: "", qty: 1 },
  ]);
  const [remarks, setRemarks] = useState("");

  const homeWhById = new Map(items.map((it) => [it.id, it.defaultWarehouseId]));

  function setLine(i: number, patch: Partial<{ itemId: string; qty: number }>) {
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  function submit() {
    const valid = lines.filter((l) => l.itemId && l.qty > 0);
    if (!valid.length) return;
    // Materials come from the first item's home (main) warehouse.
    const firstHome =
      valid.map((l) => homeWhById.get(l.itemId)).find(Boolean) ?? "";
    create.mutate(
      {
        channel: "MANUFACTURING",
        priority: "NORMAL",
        requiredBy: null,
        sourceWarehouseId: firstHome as string,
        targetWarehouseId: storeId,
        usage: null,
        purpose: "For production",
        remarks: remarks.trim() || undefined,
        lines: valid.map((l) => ({ itemId: l.itemId, qty: l.qty })),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
      {
        onSuccess: (r) =>
          router.push(`/stock/item-requests/${(r as { id: string }).id}`),
      },
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Warehouse className="size-4 text-muted-foreground" />
            Deliver to
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm">
            <span className="font-medium">{storeName}</span>{" "}
            <span className="text-muted-foreground">(your production store)</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Once approved, the materials are transferred into this store and the
            Work Order builds from it.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm">Materials needed</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLines((ls) => [...ls, { itemId: "", qty: 1 }])}
          >
            <Plus className="size-4" /> Add item
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="flex items-start gap-2">
              <div className="flex-1">
                <Combobox
                  options={items.map((it) => ({
                    value: it.id,
                    label: `${it.itemCode} — ${it.itemName}`,
                  }))}
                  value={l.itemId}
                  onChange={(v) => setLine(i, { itemId: v })}
                  placeholder="Select an item…"
                  searchPlaceholder="Search items…"
                />
              </div>
              <Input
                type="number"
                step="any"
                min="0"
                className="w-24"
                placeholder="Qty"
                value={l.qty}
                onChange={(e) =>
                  setLine(i, { qty: e.target.value === "" ? 0 : Number(e.target.value) })
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9"
                onClick={() => setLines((ls) => ls.filter((_, idx) => idx !== i))}
                disabled={lines.length === 1}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}

          <div className="pt-2">
            <Label className="text-xs text-muted-foreground">Remarks</Label>
            <Textarea
              rows={2}
              placeholder="Optional — what it's for…"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>

          <p className="pt-1 text-xs text-amber-600 dark:text-amber-400">
            This request needs approval before the materials are transferred in.
          </p>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button
          type="button"
          onClick={submit}
          disabled={create.isPending || !lines.some((l) => l.itemId && l.qty > 0)}
        >
          {create.isPending ? "Raising…" : "Request materials"}
        </Button>
      </div>
    </div>
  );
}
