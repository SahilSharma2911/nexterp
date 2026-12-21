"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
import { useCustomerOptions } from "@/features/customers/queries";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { useCreateItemRequest } from "./queries";
import {
  CHANNELS,
  CHANNEL_LABELS,
  PRIORITIES,
  PRIORITY_LABELS,
  USAGES,
  USAGE_LABELS,
  emptyItemRequest,
  itemRequestFormSchema,
  type ItemRequestFormValues,
} from "./schema";

// Live availability of a line's item in the chosen source warehouse.
function LineAvailability({ itemId, warehouseId }: { itemId: string; warehouseId: string }) {
  const { data: rows } = useItemStock(itemId || undefined);
  if (!itemId || !warehouseId || !rows) return null;
  const row = rows.find((r) => r.warehouseId === warehouseId);
  const available = row?.available ?? 0;
  return (
    <p className={"mt-1 text-xs " + (available > 0 ? "text-muted-foreground" : "text-rose-600")}>
      Available now: {available.toLocaleString("en-IN")}
      {available <= 0 && " — will need purchase / production"}
    </p>
  );
}

export function ItemRequestForm() {
  const router = useRouter();
  const { data: items = [] } = useItemOptions();
  const { data: warehouses = [] } = useWarehouseOptions();
  const { data: dealers = [] } = useDealerOptions();
  const { data: customers = [] } = useCustomerOptions();
  const create = useCreateItemRequest();

  const form = useForm<ItemRequestFormValues>({
    resolver: zodResolver(itemRequestFormSchema),
    defaultValues: emptyItemRequest,
  });
  const lines = useFieldArray({ control: form.control, name: "lines" });
  const channel = form.watch("channel");
  const source = form.watch("sourceWarehouseId");
  const lineValues = form.watch("lines");
  const isDealer = channel === "DEALER" || channel === "DISTRIBUTOR";

  const whOpts = warehouses.map((w) => ({ value: w.id, label: w.warehouseName }));
  const whName = new Map(warehouses.map((w) => [w.id, w.warehouseName]));
  const homeWhById = new Map(items.map((it) => [it.id, it.defaultWarehouseId]));

  // Supply source isn't picked — it's the first requested item's home (default)
  // warehouse. One warehouse per request (its reservation/fulfilment is keyed on
  // it), so we follow the first line's item.
  useEffect(() => {
    const firstItemId = (lineValues ?? []).find((l) => l.itemId)?.itemId;
    const home = firstItemId ? (homeWhById.get(firstItemId) ?? "") : "";
    if (home && home !== form.getValues("sourceWarehouseId")) {
      form.setValue("sourceWarehouseId", home, { shouldValidate: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineValues, items]);

  function onSubmit(v: ItemRequestFormValues) {
    create.mutate(v, {
      onSuccess: (r) => router.push(`/stock/item-requests/${(r as { id: string }).id}`),
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Who is asking</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="channel"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Requested for</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {CHANNELS.map((c) => (
                        <SelectItem key={c} value={c}>
                          {CHANNEL_LABELS[c]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {isDealer && (
              <FormField
                control={form.control}
                name="dealerId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dealer / distributor</FormLabel>
                    <FormControl>
                      <Combobox
                        options={dealers.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }))}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        placeholder="Select dealer…"
                        searchPlaceholder="Search dealers…"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {channel === "INDEPENDENT_CUSTOMER" && (
              <FormField
                control={form.control}
                name="customerId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Customer</FormLabel>
                    <FormControl>
                      <Combobox
                        options={customers.map((c) => ({ value: c.id, label: c.customerName }))}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        placeholder="Select customer…"
                        searchPlaceholder="Search customers…"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="referenceNo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {channel === "MANUFACTURING" ? "Work order / BOM ref." : "Reference no."}
                  </FormLabel>
                  <FormControl>
                    <Input placeholder="Optional" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="usage"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Usage</FormLabel>
                  <Select
                    value={field.value ?? "AS_CHANNEL"}
                    onValueChange={(v) =>
                      field.onChange(v === "AS_CHANNEL" ? null : v)
                    }
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="AS_CHANNEL">As per channel</SelectItem>
                      {USAGES.map((u) => (
                        <SelectItem key={u} value={u}>
                          {USAGE_LABELS[u]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    How it&apos;s booked when fulfilled — warranty issues free,
                    sale charges the customer, reject scraps the stock.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="priority"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Priority</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {PRIORITIES.map((p) => (
                        <SelectItem key={p} value={p}>
                          {PRIORITY_LABELS[p]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>Higher priority is allotted first.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="requiredBy"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Required by</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Supply</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {/* Source isn't picked — it's the first item's home warehouse. */}
            <FormItem>
              <FormLabel>Supply from</FormLabel>
              <div className="rounded-lg border bg-muted/30 px-3 py-2 text-sm">
                {source ? (
                  <span className="font-medium">{whName.get(source) ?? "—"}</span>
                ) : (
                  <span className="text-amber-600">
                    Add an item with a default warehouse — that's where it&apos;s supplied from.
                  </span>
                )}
              </div>
              <FormMessage />
            </FormItem>
            {isDealer && (
              <FormField
                control={form.control}
                name="targetWarehouseId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Deliver into (dealer warehouse)</FormLabel>
                    <FormControl>
                      <Combobox
                        options={whOpts}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        placeholder="Dealer warehouse…"
                        searchPlaceholder="Search warehouses…"
                      />
                    </FormControl>
                    <FormDescription>Needed to transfer the stock on fulfilment.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Items requested</CardTitle>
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
                  name={`lines.${i}.itemId`}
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
                      <LineAvailability itemId={lineValues?.[i]?.itemId ?? ""} warehouseId={source} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`lines.${i}.qty`}
                  render={({ field }) => (
                    <FormItem className="w-28">
                      <FormControl>
                        <Input
                          type="number"
                          step="any"
                          min="0"
                          value={field.value}
                          onChange={(e) =>
                            field.onChange(e.target.value === "" ? 0 : Number(e.target.value))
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
                  aria-label="Remove line"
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
                    <Textarea rows={2} placeholder="Optional…" {...field} value={field.value ?? ""} />
                  </FormControl>
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.push("/stock/item-requests")}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Raising…" : "Raise request"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
