"use client";

import { Fragment, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, X } from "lucide-react";
import { Combobox } from "@/components/ui/combobox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useItemOptions } from "@/features/items/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import {
  bomFormSchema,
  emptyBom,
  emptyBomComponent,
  type BomFormValues,
} from "./schema";
import { useBom, useCreateBom, useUpdateBom } from "./queries";

type ItemOpt = { id: string; itemCode: string; itemName: string };

// Per-component alternatives editor (chips + add picker), rendered as a sub-row.
function AltRow({
  form,
  index,
  itemOptions,
  warehouseOptions,
}: {
  form: ReturnType<typeof useForm<BomFormValues>>;
  index: number;
  itemOptions: ItemOpt[];
  warehouseOptions: { id: string; warehouseName: string }[];
}) {
  const key = `items.${index}.alternativeItemIds` as const;
  const ids: string[] = form.watch(key) ?? [];
  const compId = form.watch(`items.${index}.itemId`);
  const labelOf = (id: string) =>
    itemOptions.find((o) => o.id === id)?.itemCode ?? id;
  const add = (id: string) => {
    if (!id || ids.includes(id)) return;
    form.setValue(key, [...ids, id], { shouldDirty: true });
  };
  const opts = itemOptions
    .filter((o) => o.id !== compId && !ids.includes(o.id))
    .map((o) => ({ value: o.id, label: `${o.itemCode} — ${o.itemName}` }));
  return (
    <tr className="border-b bg-muted/20 last:border-0">
      <td colSpan={5} className="space-y-2 px-3 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Issue from:</span>
          <FormField
            control={form.control}
            name={`items.${index}.warehouseId`}
            render={({ field }) => (
              <Combobox
                className="h-7 w-52"
                options={[
                  { value: "", label: "Default warehouse" },
                  ...warehouseOptions.map((w) => ({
                    value: w.id,
                    label: w.warehouseName,
                  })),
                ]}
                value={field.value ?? ""}
                onChange={field.onChange}
                placeholder="Preferred warehouse"
                searchPlaceholder="Search…"
              />
            )}
          />
          <FormField
            control={form.control}
            name={`items.${index}.remarks`}
            render={({ field }) => (
              <Input
                className="h-7 w-64"
                placeholder="Component remarks (optional)"
                {...field}
                value={field.value ?? ""}
              />
            )}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Alternatives:</span>
          {ids.length === 0 && (
            <span className="text-xs text-muted-foreground">none</span>
          )}
          {ids.map((id) => (
            <span
              key={id}
              className="inline-flex items-center gap-1 rounded border bg-card px-2 py-0.5 text-xs"
            >
              {labelOf(id)}
              <button
                type="button"
                onClick={() =>
                  form.setValue(
                    key,
                    ids.filter((x) => x !== id),
                    { shouldDirty: true },
                  )
                }
                className="text-muted-foreground hover:text-destructive"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          <Combobox
            className="h-7 w-52"
            options={opts}
            value=""
            onChange={add}
            placeholder="+ add alternative"
            searchPlaceholder="Search items…"
          />
        </div>
      </td>
    </tr>
  );
}

export function BomForm({ bomId }: { bomId?: string }) {
  const router = useRouter();
  const isEdit = !!bomId;
  const { data: existing } = useBom(bomId);
  const { data: itemOptions = [] } = useItemOptions();
  const { data: warehouseOptions = [] } = useWarehouseOptions();
  const create = useCreateBom();
  const update = useUpdateBom();

  const form = useForm<BomFormValues>({
    resolver: zodResolver(bomFormSchema),
    defaultValues: emptyBom,
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        itemId: existing.itemId,
        quantity: existing.quantity,
        effectiveFrom: existing.effectiveFrom?.slice(0, 10) ?? "",
        effectiveUntil: existing.effectiveUntil?.slice(0, 10) ?? "",
        remarks: existing.remarks ?? "",
        items: existing.items.map((it) => ({
          itemId: it.itemId,
          qty: it.qty,
          scrapPct: it.scrapPct,
          rate: it.rate,
          warehouseId: it.warehouseId ?? "",
          remarks: it.remarks ?? "",
          alternativeItemIds: it.alternatives.map((a) => a.itemId),
        })),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  const pending = create.isPending || update.isPending;

  function onSubmit(values: BomFormValues) {
    if (isEdit && bomId) {
      update.mutate(
        { id: bomId, values },
        { onSuccess: (r) => router.push(`/manufacturing/bom/${r.id}`) },
      );
    } else {
      create.mutate(values, {
        onSuccess: (r) => router.push(`/manufacturing/bom/${r.id}`),
      });
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="itemId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Finished Item</FormLabel>
                  <Select value={field.value || undefined} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select item…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {itemOptions.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.itemCode} — {o.itemName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="quantity"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Quantity</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.001"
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
            <FormField
              control={form.control}
              name="effectiveFrom"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Effective From</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="effectiveUntil"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Effective Until</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Remarks</FormLabel>
                  <FormControl>
                    <Input placeholder="Optional…" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">Components</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => append({ ...emptyBomComponent })}
            >
              <Plus className="size-4" />
              Add component
            </Button>
          </div>

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Item</th>
                    <th className="w-28 p-3 font-medium">Qty</th>
                    <th className="w-24 p-3 font-medium">Scrap %</th>
                    <th className="w-32 p-3 font-medium">Rate</th>
                    <th className="w-10 p-3" />
                  </tr>
                </thead>
                <tbody>
                  {fields.map((row, i) => (
                    <Fragment key={row.id}>
                    <tr className="border-b">
                      <td className="p-2 align-top">
                        <FormField
                          control={form.control}
                          name={`items.${i}.itemId`}
                          render={({ field }) => (
                            <FormItem>
                              <Select
                                value={field.value || undefined}
                                onValueChange={(v) => {
                                  field.onChange(v);
                                  const opt = itemOptions.find((o) => o.id === v);
                                  const cur = form.getValues(`items.${i}.rate`);
                                  if (opt && (!cur || cur === 0)) {
                                    form.setValue(
                                      `items.${i}.rate`,
                                      opt.valuationRate,
                                    );
                                  }
                                }}
                              >
                                <FormControl>
                                  <SelectTrigger className="w-full">
                                    <SelectValue placeholder="Select item…" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {itemOptions.map((o) => (
                                    <SelectItem key={o.id} value={o.id}>
                                      {o.itemCode} — {o.itemName}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </td>
                      <td className="p-2 align-top">
                        <FormField
                          control={form.control}
                          name={`items.${i}.qty`}
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <Input
                                  type="number"
                                  step="0.001"
                                  min="0"
                                  value={field.value}
                                  onChange={(e) =>
                                    field.onChange(
                                      e.target.value === ""
                                        ? 0
                                        : Number(e.target.value),
                                    )
                                  }
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </td>
                      <td className="p-2 align-top">
                        <FormField
                          control={form.control}
                          name={`items.${i}.scrapPct`}
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <Input
                                  type="number"
                                  step="0.1"
                                  min="0"
                                  max="100"
                                  value={field.value ?? 0}
                                  onChange={(e) =>
                                    field.onChange(
                                      e.target.value === ""
                                        ? 0
                                        : Number(e.target.value),
                                    )
                                  }
                                />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      </td>
                      <td className="p-2 align-top">
                        <FormField
                          control={form.control}
                          name={`items.${i}.rate`}
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={field.value}
                                  onChange={(e) =>
                                    field.onChange(
                                      e.target.value === ""
                                        ? 0
                                        : Number(e.target.value),
                                    )
                                  }
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </td>
                      <td className="p-2 text-right align-middle">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          disabled={fields.length === 1}
                          onClick={() => remove(i)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </td>
                    </tr>
                    <AltRow
                      form={form}
                      index={i}
                      itemOptions={itemOptions}
                      warehouseOptions={warehouseOptions}
                    />
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
          {form.formState.errors.items?.message && (
            <p className="text-sm text-destructive">
              {form.formState.errors.items.message}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : isEdit ? "Save changes" : "Create draft"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
