"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { Combobox } from "@/components/ui/combobox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useItemOptions } from "@/features/items/queries";
import {
  planFormSchema,
  emptyPlan,
  emptyPlanLine,
  type PlanFormValues,
} from "./schema";
import { usePlan, useCreatePlan, useUpdatePlan } from "./queries";

export function PlanForm({ planId }: { planId?: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const isEdit = !!planId;
  const { data: existing } = usePlan(planId);
  // A production plan builds products — only offer finished goods.
  const { data: itemOptions = [] } = useItemOptions("product");
  const create = useCreatePlan();
  const update = useUpdatePlan();

  const form = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: emptyPlan,
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        fromDate: existing.fromDate ? existing.fromDate.slice(0, 10) : "",
        toDate: existing.toDate ? existing.toDate.slice(0, 10) : "",
        remarks: existing.remarks ?? "",
        items: existing.items.map((it) => ({
          itemId: it.itemId,
          bomId: it.bomId ?? "",
          qty: it.qty,
        })),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  // Prefill the first line when arriving from a "Plan build" link
  // (Finished Goods → ?item=…, Build Requests → ?qty=…).
  useEffect(() => {
    if (isEdit) return;
    const item = sp.get("item");
    const qty = sp.get("qty");
    if (!item && !qty) return;
    form.reset({
      fromDate: "",
      toDate: "",
      remarks: "",
      items: [
        {
          ...emptyPlanLine,
          itemId: item ?? "",
          qty: qty ? Number(qty) || 1 : 1,
        },
      ],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit]);

  const pending = create.isPending || update.isPending;

  function onSubmit(values: PlanFormValues) {
    if (isEdit && planId) {
      update.mutate(
        { id: planId, values },
        {
          onSuccess: () =>
            router.push(`/manufacturing/production-plans/${planId}`),
        },
      );
    } else {
      create.mutate(values, {
        onSuccess: (r) =>
          router.push(`/manufacturing/production-plans/${r.id}`),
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
              name="fromDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>From date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="toDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>To date</FormLabel>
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
            <h2 className="text-sm font-medium">Items to produce</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => append({ ...emptyPlanLine })}
            >
              <Plus className="size-4" />
              Add line
            </Button>
          </div>

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Finished Item</th>
                    <th className="w-32 p-3 font-medium">Qty</th>
                    <th className="w-10 p-3" />
                  </tr>
                </thead>
                <tbody>
                  {fields.map((row, i) => (
                    <tr key={row.id} className="border-b last:border-0">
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
                                onChange={field.onChange}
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
          <p className="text-xs text-muted-foreground">
            The active approved BOM for each finished item is used automatically
            to compute material requirements and generate work orders.
          </p>
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : isEdit ? "Save changes" : "Create plan"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
