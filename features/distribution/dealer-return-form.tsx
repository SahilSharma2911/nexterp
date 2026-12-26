"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, Undo2, ArrowRight } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fmtQty } from "@/lib/format";
import { useItemOptions } from "@/features/items/queries";
import { useWarehouseOptions, useWarehouseStock } from "@/features/warehouses/queries";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import {
  dealerReturnFormSchema,
  RETURN_REASONS,
  isWriteOffReason,
  type DealerReturnFormValues,
} from "./schema";
import { useCreateDealerReturn } from "./queries";

export function DealerReturnForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const ref = searchParams.get("ref") ?? "";
  const presetReason = searchParams.get("reason") ?? "";
  const presetDealerWh = searchParams.get("dealerWarehouse") ?? "";

  const { data: dealers = [] } = useDealerOptions();
  const { data: warehouses = [] } = useWarehouseOptions();
  const { data: allItems = [] } = useItemOptions();
  const create = useCreateDealerReturn();

  const form = useForm<DealerReturnFormValues>({
    resolver: zodResolver(dealerReturnFormSchema),
    defaultValues: {
      dealerWarehouseId: "",
      reason: "",
      remarks: "",
      lines: [{ itemId: "", qty: 1 }],
    },
  });
  const lines = useFieldArray({ control: form.control, name: "lines" });

  useEffect(() => {
    if (ref) form.setValue("remarks", `For ${ref}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);
  useEffect(() => {
    if (presetReason && (RETURN_REASONS as readonly string[]).includes(presetReason))
      form.setValue("reason", presetReason);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetReason]);
  useEffect(() => {
    if (presetDealerWh) form.setValue("dealerWarehouseId", presetDealerWh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetDealerWh]);

  // Dealers with a warehouse — picking one sets the dealer store directly.
  const dealerOpts = dealers
    .filter((d) => d.warehouseId)
    .map((d) => ({ value: d.warehouseId as string, label: `${d.name} · ${d.code}` }));

  const dealerWarehouseId = form.watch("dealerWarehouseId");
  const dealer = dealers.find((d) => d.warehouseId === dealerWarehouseId);
  const writeOff = isWriteOffReason(form.watch("reason"));

  // Items available to return = what the dealer actually holds in its store.
  const { data: stock = [] } = useWarehouseStock(dealerWarehouseId || undefined);
  const inStore = stock.filter((s) => s.available > 0);
  const itemOptions = inStore.map((s) => ({
    value: s.itemId,
    label: `${s.itemName} · ${s.itemCode} — ${fmtQty(s.available)} ${s.uom} in store`,
  }));
  const availFor = (itemId: string) =>
    inStore.find((s) => s.itemId === itemId)?.available ?? null;

  // Good stock goes back to each item's own home warehouse — shown, not picked.
  const whName = new Map(warehouses.map((w) => [w.id, w.warehouseName]));
  const homeById = new Map(allItems.map((i) => [i.id, i.defaultWarehouseId]));
  const homeNameFor = (itemId: string) => {
    const h = homeById.get(itemId);
    return h ? (whName.get(h) ?? null) : null;
  };

  function onSubmit(values: DealerReturnFormValues) {
    create.mutate(values, {
      onSuccess: () => router.push("/stock/item-requests?tab=returns"),
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {ref && (
          <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
            <span className="font-medium text-primary">For {ref}</span>
          </div>
        )}
        <div className="flex items-start gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          <Undo2 className="mt-0.5 size-4 shrink-0" />
          <p>
            This raises a return for{" "}
            <span className="font-medium text-foreground">Store / Admin</span> to
            review — stock only moves once they accept it (good stock back to its
            home warehouse; damaged / replacement is scrapped, and can be replaced).
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">What&apos;s coming back</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="dealerWarehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>From dealer / distributor</FormLabel>
                  <FormControl>
                    <Combobox
                      options={dealerOpts}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Which dealer is returning?"
                      searchPlaceholder="Search dealers…"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Why returning?" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {RETURN_REASONS.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {dealer &&
              (writeOff ? (
                form.watch("reason") === "Replacement needed" ? (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:col-span-2 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                    <span className="font-medium">Scrap &amp; replace</span> — the
                    faulty one is written off and, on acceptance, Store / Admin can
                    send a fresh replacement so the dealer keeps the same quantity.
                  </p>
                ) : (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:col-span-2 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                    <span className="font-medium">Written off</span> — removed from
                    inventory (scrapped). Store / Admin can still choose to send a
                    replacement when they accept it.
                  </p>
                )
              ) : (
                <p className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground sm:col-span-2">
                  <span className="font-medium text-foreground">{dealer.name}</span>
                  <ArrowRight className="size-4" />
                  <span>each item&apos;s own home warehouse (shown per item below)</span>
                </p>
              ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Items to return</CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => lines.append({ itemId: "", qty: 1 })}
            >
              <Plus className="size-4" /> Add item
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {!dealer ? (
              <p className="text-sm text-muted-foreground">Pick a dealer first.</p>
            ) : inStore.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                This dealer store has no stock to return.
              </p>
            ) : (
              lines.fields.map((row, i) => {
                const itemId = form.watch(`lines.${i}.itemId`);
                const qty = form.watch(`lines.${i}.qty`);
                const avail = availFor(itemId);
                const over = avail != null && qty > avail;
                return (
                  <div key={row.id} className="flex items-start gap-2">
                    <FormField
                      control={form.control}
                      name={`lines.${i}.itemId`}
                      render={({ field }) => (
                        <FormItem className="min-w-0 flex-1">
                          <FormControl>
                            <Combobox
                              options={itemOptions}
                              value={field.value}
                              onChange={field.onChange}
                              placeholder="Pick an item in the store…"
                              searchPlaceholder="Search store items…"
                            />
                          </FormControl>
                          {!writeOff && itemId && (
                            <FormDescription
                              className={homeNameFor(itemId) ? undefined : "text-destructive"}
                            >
                              {homeNameFor(itemId)
                                ? `returns to ${homeNameFor(itemId)}`
                                : "no home warehouse set on this item"}
                            </FormDescription>
                          )}
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`lines.${i}.qty`}
                      render={({ field }) => (
                        <FormItem className="w-24">
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              {...field}
                              onChange={(e) => field.onChange(e.target.valueAsNumber || 0)}
                            />
                          </FormControl>
                          {avail != null && (
                            <FormDescription className={over ? "text-destructive" : undefined}>
                              {over ? "over " : ""}
                              {fmtQty(avail)} in store
                            </FormDescription>
                          )}
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="mt-0.5 shrink-0"
                      onClick={() => lines.remove(i)}
                      disabled={lines.fields.length === 1}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Note (optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      placeholder="Anything about this return…"
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/stock/item-requests?tab=returns")}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            <Undo2 className="size-4" />
            {create.isPending ? "Returning…" : "Raise return"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
