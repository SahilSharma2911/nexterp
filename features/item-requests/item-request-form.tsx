"use client";

import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TileSelect } from "@/components/tile-select";
import { useItemOptions, useItemStock } from "@/features/items/queries";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { useCustomerOptions } from "@/features/customers/queries";
import { useCreateItemRequest } from "./queries";
import {
  REQUEST_PURPOSES,
  REQUEST_PURPOSE_META,
  type RequestPurpose,
} from "./request-purposes";

// Same simple shape as the Allocate & Sell form: pick a purpose, a party, and
// the items. Mapped to the ItemRequest channel/usage on submit.
const schema = z
  .object({
    purpose: z.enum(REQUEST_PURPOSES),
    dealerId: z.string().optional().nullable(),
    customerId: z.string().optional().nullable(),
    reference: z.string().trim().optional().nullable(),
    remarks: z.string().trim().optional().nullable(),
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

// Live available stock at the item's home (supply) warehouse. This is an
// item REQUEST (inbound demand) — the figure is informational context, not a
// hard cap: a dealer can legitimately order more than is on hand right now
// (that's what the rose "will need purchase / production" hint is for). Stock
// only moves out later, on fulfilment, where the server hard-guards overselling.
function LineStock({ itemId, warehouseId }: { itemId: string; warehouseId: string | null }) {
  const { data: rows } = useItemStock(itemId || undefined);
  if (!itemId || !warehouseId) return null;
  const row = rows?.find((r) => r.warehouseId === warehouseId);
  const available = row?.available ?? 0;
  return (
    <p
      className={
        "mt-1 text-xs " +
        (available > 0
          ? "text-emerald-600 dark:text-emerald-400 font-medium"
          : "text-rose-600 dark:text-rose-400")
      }
    >
      {available > 0
        ? `${available.toLocaleString("en-IN")} available`
        : "0 available — will need purchase / production"}
    </p>
  );
}

export function ItemRequestForm() {
  const router = useRouter();
  const { data: items = [] } = useItemOptions();
  const { data: dealers = [] } = useDealerOptions();
  const { data: customers = [] } = useCustomerOptions();
  const create = useCreateItemRequest();

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      purpose: "DEALER_ORDER",
      dealerId: "",
      customerId: "",
      reference: "",
      remarks: "",
      items: [{ itemId: "", qty: 1 }],
    },
  });
  const lines = useFieldArray({ control: form.control, name: "items" });
  const purpose = form.watch("purpose") as RequestPurpose;
  const lineItems = form.watch("items");
  const meta = REQUEST_PURPOSE_META[purpose];

  const homeWhById = new Map(items.map((it) => [it.id, it.defaultWarehouseId]));
  // Dealers that have a warehouse — needed to deliver the transfer into.
  const dealerOpts = dealers
    .filter((d) => d.warehouseId)
    .map((d) => ({ value: d.id, label: `${d.name} · ${d.code}`, warehouseId: d.warehouseId as string }));
  const dealerWhById = new Map(dealerOpts.map((d) => [d.value, d.warehouseId]));

  function onSubmit(v: Values) {
    // Supply from the first requested item's home (default) warehouse.
    const firstHome =
      v.items.map((i) => homeWhById.get(i.itemId)).find(Boolean) ?? "";
    create.mutate(
      {
        channel: meta.channel,
        priority: "NORMAL",
        requiredBy: null,
        sourceWarehouseId: firstHome as string,
        targetWarehouseId:
          meta.party === "dealer"
            ? (dealerWhById.get(v.dealerId ?? "") ?? null)
            : null,
        dealerId: meta.party === "dealer" ? v.dealerId || null : null,
        customerId: meta.party === "customer" ? v.customerId || null : null,
        referenceNo: v.reference?.trim() || undefined,
        usage: meta.usage,
        purpose: meta.label,
        remarks: v.remarks?.trim() || undefined,
        lines: v.items.filter((i) => i.itemId && i.qty > 0).map((i) => ({ itemId: i.itemId, qty: i.qty })),
      } as Parameters<typeof create.mutate>[0],
      { onSuccess: (r) => router.push(`/stock/item-requests/${(r as { id: string }).id}`) },
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">What&apos;s this request for?</CardTitle>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="purpose"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <TileSelect
                      value={field.value}
                      onChange={field.onChange}
                      columns={2}
                      options={REQUEST_PURPOSES.map((p) => ({
                        value: p,
                        label: REQUEST_PURPOSE_META[p].label,
                        description: REQUEST_PURPOSE_META[p].blurb,
                      }))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {meta.party !== "none" && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                {meta.party === "dealer" ? "Dealer" : "Customer"}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {meta.party === "dealer" ? (
                <FormField
                  control={form.control}
                  name="dealerId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Dealer / distributor</FormLabel>
                      <FormControl>
                        <Combobox
                          options={dealerOpts.map((d) => ({ value: d.value, label: d.label }))}
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          placeholder="Select a dealer…"
                          searchPlaceholder="Search dealers…"
                        />
                      </FormControl>
                      <FormDescription>
                        {dealerOpts.length === 0
                          ? "No dealer has a warehouse yet — add one on the Dealer first."
                          : "Stock is delivered into this dealer's warehouse on fulfilment."}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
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
                          placeholder="Select a customer…"
                          searchPlaceholder="Search customers…"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              {purpose === "WARRANTY_REQUEST" && (
                <FormField
                  control={form.control}
                  name="reference"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Warranty / claim ref.</FormLabel>
                      <FormControl>
                        <Input placeholder="Optional — VIN, claim no…" {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Items</CardTitle>
            <Button type="button" variant="outline" size="sm" onClick={() => lines.append({ itemId: "", qty: 1 })}>
              <Plus className="size-4" /> Add item
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {lines.fields.map((row, i) => {
              const lid = lineItems?.[i]?.itemId ?? "";
              const wh = homeWhById.get(lid) ?? null;
              return (
                <div key={row.id} className="flex items-start gap-2">
                  <FormField
                    control={form.control}
                    name={`items.${i}.itemId`}
                    render={({ field }) => (
                      <FormItem className="flex-1">
                        <FormControl>
                          <Combobox
                            options={items.map((it) => ({ value: it.id, label: `${it.itemCode} — ${it.itemName}` }))}
                            value={field.value}
                            onChange={field.onChange}
                            placeholder="Select an item…"
                            searchPlaceholder="Search items…"
                          />
                        </FormControl>
                        <LineStock itemId={lid} warehouseId={wh} />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`items.${i}.qty`}
                    render={({ field }) => (
                      <FormItem className="w-24">
                        <FormControl>
                          <Input
                            type="number"
                            step="any"
                            min="0"
                            placeholder="Qty"
                            value={field.value}
                            onChange={(e) => field.onChange(e.target.value === "" ? 0 : Number(e.target.value))}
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
              );
            })}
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
            <p className="text-xs text-amber-600 dark:text-amber-400">
              This request needs Super Admin / Director approval before it&apos;s fulfilled.
            </p>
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
