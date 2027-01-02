"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useItemOptions, useItemStock } from "@/features/items/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { dealerNetworkLabel } from "@/modules/dms/dealers/schema";
import {
  createStockEntry,
  submitStockEntry,
} from "@/features/stock-entry/api";

// The source/destination company warehouse is NOT asked for — each item is
// allocated from (or returned to) its own home warehouse (Item.defaultWarehouse).
const schema = z.object({
  direction: z.enum(["allocate", "return"]),
  dealerWarehouseId: z.string().min(1, "Select a dealer"),
  remarks: z.string().optional(),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1, "Select an item"),
        qty: z.number().positive("Qty must be > 0"),
      }),
    )
    .min(1, "Add at least one item"),
});

type Values = z.infer<typeof schema>;

// Live free stock for an item in a given warehouse. null until both are known.
function useAvail(itemId: string, warehouseId: string | null) {
  const { data: rows } = useItemStock(itemId || undefined);
  if (!itemId || !warehouseId) return null;
  return rows?.find((r) => r.warehouseId === warehouseId)?.available ?? 0;
}

// Where this item moves from, and its free stock there. The warehouse is the
// item's own home (default) warehouse — not a picked source. Green when in
// stock so staff see at a glance how much they can move.
function SourceAvailability({
  itemId,
  warehouseId,
  whLabel,
}: {
  itemId: string;
  warehouseId: string | null;
  whLabel: string | null;
}) {
  const { data: rows } = useItemStock(itemId || undefined);
  if (!itemId) return null;
  if (!warehouseId)
    return (
      <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
        No home warehouse set — add a default warehouse on this item.
      </p>
    );
  const row = rows?.find((r) => r.warehouseId === warehouseId);
  const available = row?.available ?? 0;
  return (
    <p
      className={
        "mt-1 text-xs font-medium " +
        (available > 0
          ? "text-emerald-600 dark:text-emerald-400"
          : "text-rose-600 dark:text-rose-400")
      }
    >
      {whLabel ? `From ${whLabel} · ` : ""}
      {available > 0
        ? `${available.toLocaleString("en-IN")} available — move up to ${available.toLocaleString("en-IN")}`
        : "0 available — nothing to move"}
      {row && row.reserved > 0 && ` (on hand ${row.onHand}, reserved ${row.reserved})`}
    </p>
  );
}

// Qty input hard-capped at the source warehouse's available stock.
function CappedQty({
  field,
  itemId,
  warehouseId,
}: {
  field: { value: number; onChange: (v: number) => void };
  itemId: string;
  warehouseId: string | null;
}) {
  const available = useAvail(itemId, warehouseId);
  const capped = available !== null;
  const qtyNum = Number(field.value) || 0;
  const over = capped && qtyNum > (available ?? 0);
  return (
    <>
      <Input
        type="number"
        step="any"
        min="0"
        max={capped ? (available ?? undefined) : undefined}
        aria-invalid={over}
        className={over ? "border-amber-500 focus-visible:ring-amber-500" : undefined}
        value={field.value}
        onChange={(e) => {
          const raw = e.target.value === "" ? 0 : Number(e.target.value);
          field.onChange(capped ? Math.min(Math.max(raw, 0), available ?? 0) : raw);
        }}
      />
      {over && <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">max {available}</p>}
    </>
  );
}

export function DealerAllocationForm({
  initialItemIds = [],
}: {
  /** Pre-filled lines, e.g. items ticked on the Items list. */
  initialItemIds?: string[];
} = {}) {
  const router = useRouter();
  // You allocate sellable goods (products / spares) to dealers.
  const { data: items = [] } = useItemOptions("sell");
  const { data: warehouses = [] } = useWarehouseOptions();
  const { data: dealers = [] } = useDealerOptions();
  const [done, setDone] = useState<string | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      direction: "allocate",
      dealerWarehouseId: "",
      remarks: "",
      items: initialItemIds.length
        ? initialItemIds.map((itemId) => ({ itemId, qty: 1 }))
        : [{ itemId: "", qty: 1 }],
    },
  });
  const lines = useFieldArray({ control: form.control, name: "items" });
  const direction = form.watch("direction");
  const dealerWarehouseId = form.watch("dealerWarehouseId");
  const lineItems = form.watch("items");

  // Each item's home (default) warehouse + a name lookup for display.
  const homeWhById = new Map(items.map((it) => [it.id, it.defaultWarehouseId]));
  const whName = new Map(warehouses.map((w) => [w.id, w.warehouseName]));

  // Dealers with a warehouse — picking one sets the dealer-warehouse directly.
  const dealerOpts = dealers
    .filter((d) => d.warehouseId)
    .map((d) => ({
      value: d.warehouseId as string,
      label: `${d.name} · ${d.code} (${dealerNetworkLabel(d)})`,
    }));

  const run = useMutation({
    mutationFn: async (v: Values) => {
      // Every item moves via its own home warehouse — no source picker. Items
      // are grouped by home warehouse so each becomes one stock transfer:
      //   allocate: home -> dealer · return: dealer -> home.
      const missing = v.items.filter((i) => !homeWhById.get(i.itemId));
      if (missing.length) {
        const names = missing
          .map((i) => items.find((it) => it.id === i.itemId)?.itemCode ?? "item")
          .join(", ");
        throw new Error(
          `Set a default warehouse on ${names} first — that's where it's stored.`,
        );
      }
      const groups = new Map<string, { itemId: string; qty: number }[]>();
      for (const i of v.items) {
        const home = homeWhById.get(i.itemId) as string;
        (groups.get(home) ?? groups.set(home, []).get(home)!).push(i);
      }
      const names: string[] = [];
      for (const [home, groupItems] of groups) {
        const from = v.direction === "allocate" ? home : v.dealerWarehouseId;
        const to = v.direction === "allocate" ? v.dealerWarehouseId : home;
        const entry = await createStockEntry({
          purpose: "MATERIAL_TRANSFER",
          fromWarehouseId: from,
          toWarehouseId: to,
          remarks:
            v.remarks?.trim() ||
            (v.direction === "allocate" ? "Dealer allocation" : "Dealer return"),
          items: groupItems.map((i) => ({
            itemId: i.itemId,
            qty: i.qty,
            basicRate: 0,
            isFinishedItem: false,
            note: "",
          })),
        });
        await submitStockEntry(entry.id);
        names.push(entry.name);
      }
      return names;
    },
    onSuccess: (names) => {
      toast.success(
        direction === "allocate" ? "Allocated to dealer" : "Returned from dealer",
      );
      setDone(names.join(", "));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function onSubmit(v: Values) {
    run.mutate(v);
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Movement</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="direction"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Direction</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="allocate">Allocate to dealer/distributor</SelectItem>
                      <SelectItem value="return">Return from dealer</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="dealerWarehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Dealer</FormLabel>
                  <FormControl>
                    <Combobox
                      options={dealerOpts}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Select a dealer…"
                      searchPlaceholder="Search dealers…"
                    />
                  </FormControl>
                  <FormDescription>
                    {dealerOpts.length === 0
                      ? "No dealer has a warehouse yet — add one on the Dealer first."
                      : "Stock moves into this dealer's warehouse."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Items</CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => lines.append({ itemId: "", qty: 1 })}
            >
              <Plus className="size-4" />
              Add item
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {lines.fields.map((row, i) => (
              <div key={row.id} className="flex items-start gap-2">
                <FormField
                  control={form.control}
                  name={`items.${i}.itemId`}
                  render={({ field }) => (
                    <FormItem className="flex-1">
                      <FormControl>
                        <Combobox
                          options={items.map((it) => ({
                            value: it.id,
                            label: `${it.itemCode} — ${it.itemName}`,
                          }))}
                          value={field.value}
                          onChange={field.onChange}
                          placeholder="Select an item…"
                          searchPlaceholder="Search items…"
                        />
                      </FormControl>
                      {(() => {
                        const lid = lineItems?.[i]?.itemId ?? "";
                        // allocate reads the item's home; return reads the dealer.
                        const wh =
                          direction === "allocate"
                            ? (homeWhById.get(lid) ?? null)
                            : (dealerWarehouseId || null);
                        return (
                          <SourceAvailability
                            itemId={lid}
                            warehouseId={wh}
                            whLabel={wh ? (whName.get(wh) ?? null) : null}
                          />
                        );
                      })()}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`items.${i}.qty`}
                  render={({ field }) => {
                    const lid = lineItems?.[i]?.itemId ?? "";
                    const wh =
                      direction === "allocate"
                        ? (homeWhById.get(lid) ?? null)
                        : (dealerWarehouseId || null);
                    return (
                      <FormItem className="w-28">
                        <FormControl>
                          <CappedQty field={field} itemId={lid} warehouseId={wh} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    );
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9"
                  onClick={() => lines.remove(i)}
                  disabled={lines.fields.length === 1}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem className="pt-2">
                  <FormLabel>Remarks</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Optional…" {...field} />
                  </FormControl>
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {done && (
          <div className="rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-800 dark:bg-green-500/10 dark:text-green-300">
            Stock Entry <span className="font-medium">{done}</span> posted. Stock
            has moved — see it on the Dealer Stock page.
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/dms/dealer-stock")}
          >
            Done
          </Button>
          <Button type="submit" disabled={run.isPending}>
            {run.isPending
              ? "Posting…"
              : direction === "allocate"
                ? "Allocate"
                : "Return"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
