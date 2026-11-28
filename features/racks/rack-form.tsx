"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
import { Combobox } from "@/components/ui/combobox";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { emptyRack, rackFormSchema, type RackFormValues } from "./schema";
import { useCreateRack, useRack, useUpdateRack } from "./queries";

export function RackForm({
  rackId,
  defaultWarehouseId,
}: {
  rackId?: string;
  defaultWarehouseId?: string;
}) {
  const router = useRouter();
  const isEdit = !!rackId;
  const { data: existing, isLoading } = useRack(rackId);
  const { data: warehouses = [] } = useWarehouseOptions();
  const create = useCreateRack();
  const update = useUpdateRack();

  const form = useForm<RackFormValues>({
    resolver: zodResolver(rackFormSchema),
    defaultValues: { ...emptyRack, warehouseId: defaultWarehouseId ?? "" },
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        code: existing.code,
        name: existing.name ?? "",
        aisle: existing.aisle ?? "",
        warehouseId: existing.warehouseId,
        disabled: existing.disabled,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  const pending = create.isPending || update.isPending;

  function onSubmit(values: RackFormValues) {
    const done = () => router.push("/stock/racks");
    if (isEdit && rackId) {
      update.mutate({ id: rackId, values }, { onSuccess: done });
    } else {
      create.mutate(values, { onSuccess: done });
    }
  }

  if (isEdit && isLoading) return <Skeleton className="h-48 w-full" />;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Rack details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="warehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Warehouse</FormLabel>
                  <FormControl>
                    <Combobox
                      options={warehouses.map((w) => ({
                        value: w.id,
                        label: w.warehouseName,
                      }))}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Select a warehouse…"
                      searchPlaceholder="Search warehouses…"
                    />
                  </FormControl>
                  <FormDescription>Where this rack lives.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Rack Code</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. A, R-01" {...field} />
                  </FormControl>
                  <FormDescription>Unique within the warehouse.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Optional, e.g. Front aisle" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="aisle"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Aisle / Zone</FormLabel>
                  <FormControl>
                    <Input placeholder="Optional" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="disabled"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2 space-y-0 self-end rounded-lg border bg-muted/30 p-3">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormLabel className="font-normal">Disabled</FormLabel>
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : isEdit ? "Save changes" : "Create rack"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
