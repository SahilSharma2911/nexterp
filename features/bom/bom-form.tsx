"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { api } from "@/lib/axios";

type DefaultBomComponent = {
  itemId: string;
  qty: number;
  rate: number;
  warehouseId: string;
  remarks: string;
  alternativeItemIds: string[];
};
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, X } from "lucide-react";
import { Combobox } from "@/components/ui/combobox";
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
import { useFormDraft } from "@/components/form-draft";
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
                  { value: "", label: "Use Work Order source" },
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
  // Finished Item = a product (BoM output); components/alternatives = items that
  // can be a BoM component. Two scoped lists so each picker only offers valid
  // choices (matches the server's assertBomItemsAllowed guard).
  const { data: fgOptions = [] } = useItemOptions("product");
  const { data: itemOptions = [] } = useItemOptions("bomComponent");
  const { data: warehouseOptions = [] } = useWarehouseOptions();
  const create = useCreateBom();
  const update = useUpdateBom();

  const form = useForm<BomFormValues>({
    resolver: zodResolver(bomFormSchema),
    defaultValues: emptyBom,
  });
  const { fields, append, remove, replace } = useFieldArray({
    control: form.control,
    name: "items",
  });
  const [prefilled, setPrefilled] = useState(false);
  const selectedItemId = form.watch("itemId");
  // "Create BoM" from a product pre-selects it (which triggers the auto-fill).
  const sp = useSearchParams();
  const presetItemId = sp.get("itemId");
  // When opened to fulfil an action request, link back + mark it fulfilled.
  const fulfilRequestId = sp.get("requestId");
  useEffect(() => {
    if (!isEdit && presetItemId && !form.getValues("itemId"))
      form.setValue("itemId", presetItemId, { shouldDirty: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetItemId, isEdit]);

  // New BoM: when a product is picked and no components are entered yet,
  // pre-fill from that product's current default BoM (editable). Won't clobber
  // rows the user already started.
  useEffect(() => {
    // When fulfilling a request, the request effect below owns the pre-fill.
    if (isEdit || !selectedItemId || fulfilRequestId) return;
    const cur = form.getValues("items");
    const empty = cur.length <= 1 && !cur[0]?.itemId;
    if (!empty) return;
    let cancelled = false;
    api
      .get<DefaultBomComponent[]>(`/boms/default-components?itemId=${selectedItemId}`)
      .then(({ data }) => {
        if (cancelled || !data.length) return;
        replace(
          data.map((c) => ({
            itemId: c.itemId,
            qty: c.qty,
            rate: c.rate,
            warehouseId: c.warehouseId,
            remarks: c.remarks,
            alternativeItemIds: c.alternativeItemIds,
          })),
        );
        setPrefilled(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedItemId, isEdit]);

  // Fulfilling a request: pre-fill from the requester's optional BoM draft
  // (quantity / remarks / components). If they left the draft blank, fall back
  // to the product's default BoM. Everything stays editable.
  const reqDraftApplied = useRef(false);
  useEffect(() => {
    if (isEdit || !fulfilRequestId || reqDraftApplied.current) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get<{
          draft?: {
            quantity?: number;
            remarks?: string;
            components?: { itemId: string; qty: number }[];
          } | null;
        }>(`/approvals/${fulfilRequestId}`);
        if (cancelled) return;
        reqDraftApplied.current = true;
        const draft = data?.draft ?? null;
        if (draft?.quantity && draft.quantity > 0)
          form.setValue("quantity", draft.quantity, { shouldDirty: true });
        if (draft?.remarks)
          form.setValue("remarks", draft.remarks, { shouldDirty: true });
        const dc = draft?.components ?? [];
        if (dc.length) {
          replace(
            dc.map((c) => ({
              itemId: c.itemId,
              qty: c.qty > 0 ? c.qty : 1,
              // Rate from the item's valuation (server also backfills on save).
              rate: itemOptions.find((o) => o.id === c.itemId)?.valuationRate ?? 0,
              warehouseId: "",
              remarks: "",
              alternativeItemIds: [],
            })),
          );
          setPrefilled(true);
        } else if (selectedItemId) {
          // No draft components → use the product's default BoM.
          const res = await api.get<DefaultBomComponent[]>(
            `/boms/default-components?itemId=${selectedItemId}`,
          );
          if (cancelled || !res.data.length) return;
          replace(
            res.data.map((c) => ({
              itemId: c.itemId,
              qty: c.qty,
              rate: c.rate,
              warehouseId: c.warehouseId,
              remarks: c.remarks,
              alternativeItemIds: c.alternativeItemIds,
            })),
          );
          setPrefilled(true);
        }
      } catch {
        // ignore — the form still works empty
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fulfilRequestId, selectedItemId, isEdit]);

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
  // Local autosave — a new BoM can be long; don't lose it to a power cut.
  const draft = useFormDraft("bom-new", form, { enabled: !isEdit });

  function onSubmit(values: BomFormValues) {
    if (isEdit && bomId) {
      update.mutate(
        { id: bomId, values },
        { onSuccess: (r) => router.push(`/manufacturing/bom/${r.id}`) },
      );
    } else {
      create.mutate(values, {
        onSuccess: async (r) => {
          draft.clear();
          // Creating the BoM fulfils the request that asked for it.
          if (fulfilRequestId) {
            await api
              .post(`/approvals/${fulfilRequestId}/act`, {
                action: "fulfil",
                resultDocType: "Bom",
                resultDocId: r.id,
              })
              .catch(() => {});
          }
          router.push(`/manufacturing/bom/${r.id}`);
        },
      });
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {draft.bar}
        {fulfilRequestId && !isEdit && (
          <div className="rounded-lg border border-violet-300 bg-violet-50 p-3 text-sm text-violet-900 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200">
            Fulfilling a request — creating this BoM marks the request as done and
            links it back automatically.
          </div>
        )}
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="itemId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Finished Item</FormLabel>
                  <Combobox
                    options={fgOptions.map((o) => ({
                      value: o.id,
                      label: `${o.itemCode} — ${o.itemName}`,
                    }))}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select product…"
                    searchPlaceholder="Search products…"
                  />
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="quantity"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Produces (units)</FormLabel>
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
                  <FormDescription>
                    How many finished units this BoM is for. Enter component
                    quantities below <strong>per unit</strong> — the bill and cost
                    scale by this number.
                  </FormDescription>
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
          {prefilled && (
            <p className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
              Pre-filled from this product&apos;s current BoM — edit, add or
              remove components as needed.
            </p>
          )}

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Item</th>
                    <th className="w-28 p-3 font-medium">Qty / unit</th>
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
                              <Combobox
                                options={itemOptions.map((o) => ({
                                  value: o.id,
                                  label: `${o.itemCode} — ${o.itemName}`,
                                }))}
                                value={field.value}
                                onChange={(v) => {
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
                                placeholder="Select item…"
                                searchPlaceholder="Search items…"
                              />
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
                                  step="any"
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
                          name={`items.${i}.rate`}
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <Input
                                  type="number"
                                  step="any"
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
          {/* Repeat the add button under the list so you don't scroll back up. */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => append({ ...emptyBomComponent })}
          >
            <Plus className="size-4" />
            Add component
          </Button>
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
