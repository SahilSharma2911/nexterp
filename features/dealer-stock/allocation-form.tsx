"use client";

import { useEffect, useState } from "react";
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
import {
  createStockEntry,
  submitStockEntry,
} from "@/features/stock-entry/api";

const schema = z
  .object({
    direction: z.enum(["allocate", "return"]),
    dealerWarehouseId: z.string().min(1, "Select a dealer"),
    counterpartyWarehouseId: z
      .string()
      .min(1, "Select the source / destination warehouse"),
    remarks: z.string().optional(),
    items: z
      .array(
        z.object({
          itemId: z.string().min(1, "Select an item"),
          qty: z.number().positive("Qty must be > 0"),
        }),
      )
      .min(1, "Add at least one item"),
  })
  .refine((v) => v.dealerWarehouseId !== v.counterpartyWarehouseId, {
    message: "Pick two different warehouses",
    path: ["counterpartyWarehouseId"],
  });

type Values = z.infer<typeof schema>;

// Free stock of one item in the chosen source warehouse, shown under its line.
function SourceAvailability({
  itemId,
  warehouseId,
}: {
  itemId: string;
  warehouseId: string;
}) {
  const { data: rows } = useItemStock(itemId || undefined);
  if (!itemId || !warehouseId || !rows) return null;
  const row = rows.find((r) => r.warehouseId === warehouseId);
  const available = row?.available ?? 0;
  return (
    <p
      className={
        "mt-1 text-xs " + (available > 0 ? "text-muted-foreground" : "text-rose-600")
      }
    >
      Available here: {available.toLocaleString("en-IN")}
      {row && row.reserved > 0 && ` (on hand ${row.onHand}, reserved ${row.reserved})`}
    </p>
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
      counterpartyWarehouseId: "",
      remarks: "",
      items: initialItemIds.length
        ? initialItemIds.map((itemId) => ({ itemId, qty: 1 }))
        : [{ itemId: "", qty: 1 }],
    },
  });
  const lines = useFieldArray({ control: form.control, name: "items" });
  const direction = form.watch("direction");
  const sourceWarehouseId = form.watch(
    direction === "allocate" ? "counterpartyWarehouseId" : "dealerWarehouseId",
  );
  const lineItems = form.watch("items");

  // Dealers with a warehouse — picking one sets the dealer-warehouse directly.
  const dealerOpts = dealers
    .filter((d) => d.warehouseId)
    .map((d) => ({ value: d.warehouseId as string, label: `${d.name} · ${d.code}` }));

  // The items already live somewhere — auto-suggest the source/destination
  // warehouse from the first selected item's home warehouse (still editable).
  useEffect(() => {
    if (!items.length || form.getValues("counterpartyWarehouseId")) return;
    const first = (form.getValues("items") ?? []).find((l) => l.itemId);
    const wh = items.find((it) => it.id === first?.itemId)?.defaultWarehouseId;
    if (wh) form.setValue("counterpartyWarehouseId", wh, { shouldDirty: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const run = useMutation({
    mutationFn: async (v: Values) => {
      // Allocate: source -> dealer. Return: dealer -> destination.
      const from =
        v.direction === "allocate"
          ? v.counterpartyWarehouseId
          : v.dealerWarehouseId;
      const to =
        v.direction === "allocate"
          ? v.dealerWarehouseId
          : v.counterpartyWarehouseId;
      const entry = await createStockEntry({
        purpose: "MATERIAL_TRANSFER",
        fromWarehouseId: from,
        toWarehouseId: to,
        remarks:
          v.remarks?.trim() ||
          (v.direction === "allocate"
            ? "Dealer allocation"
            : "Dealer return"),
        items: v.items.map((i) => ({
          itemId: i.itemId,
          qty: i.qty,
          basicRate: 0,
          isFinishedItem: false,
          note: "",
        })),
      });
      await submitStockEntry(entry.id);
      return entry;
    },
    onSuccess: (entry) => {
      toast.success(
        direction === "allocate" ? "Allocated to dealer" : "Returned from dealer",
      );
      setDone(entry.name);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function onSubmit(v: Values) {
    run.mutate(v);
  }

  // Source / destination is company stock — exclude dealer warehouses (those
  // are chosen via the Dealer picker, not as a counterparty).
  const companyWhOpts = warehouses
    .filter((w) => !w.dealerId)
    .map((w) => ({ value: w.id, label: w.warehouseName }));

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
                      <SelectItem value="allocate">Allocate to dealer</SelectItem>
                      <SelectItem value="return">Return from dealer</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="counterpartyWarehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {direction === "allocate" ? "From (source)" : "To (destination)"}
                  </FormLabel>
                  <FormControl>
                    <Combobox
                      options={companyWhOpts}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Central / regional warehouse…"
                      searchPlaceholder="Search warehouses…"
                    />
                  </FormControl>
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
                      <SourceAvailability
                        itemId={lineItems?.[i]?.itemId ?? ""}
                        warehouseId={sourceWarehouseId}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`items.${i}.qty`}
                  render={({ field }) => (
                    <FormItem className="w-28">
                      <FormControl>
                        <Input
                          type="number"
                          step="any"
                          min="0"
                          value={field.value}
                          onChange={(e) =>
                            field.onChange(
                              e.target.value === "" ? 0 : Number(e.target.value),
                            )
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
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
