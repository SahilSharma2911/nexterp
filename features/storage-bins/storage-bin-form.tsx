"use client";

import { useEffect, useState } from "react";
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
import { useRackOptions } from "@/features/racks/queries";
import {
  emptyStorageBin,
  storageBinFormSchema,
  type StorageBinFormValues,
} from "./schema";
import {
  useCreateStorageBin,
  useStorageBin,
  useUpdateStorageBin,
} from "./queries";

export function StorageBinForm({
  binId,
  defaultRackId,
}: {
  binId?: string;
  defaultRackId?: string;
}) {
  const router = useRouter();
  const isEdit = !!binId;
  const { data: existing, isLoading } = useStorageBin(binId);
  const { data: warehouses = [] } = useWarehouseOptions();
  const { data: allRacks = [] } = useRackOptions();
  const create = useCreateStorageBin();
  const update = useUpdateStorageBin();

  // Warehouse is an optional local filter for the rack picker; only rackId is
  // persisted. defaultRackId (create-from-rack) is seeded as the form default.
  const [warehouseId, setWarehouseId] = useState("");

  const form = useForm<StorageBinFormValues>({
    resolver: zodResolver(storageBinFormSchema),
    defaultValues: { ...emptyStorageBin, rackId: defaultRackId ?? "" },
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        code: existing.code,
        name: existing.name ?? "",
        rackId: existing.rackId,
        disabled: existing.disabled,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  const rackOpts = allRacks.filter(
    (r) => !warehouseId || r.warehouseId === warehouseId,
  );

  const pending = create.isPending || update.isPending;

  function onSubmit(values: StorageBinFormValues) {
    const done = () => router.push("/stock/bins");
    if (isEdit && binId) {
      update.mutate({ id: binId, values }, { onSuccess: done });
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
            <CardTitle className="text-sm">Bin details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormItem>
              <FormLabel>Warehouse</FormLabel>
              <Combobox
                options={warehouses.map((w) => ({
                  value: w.id,
                  label: w.warehouseName,
                }))}
                value={warehouseId}
                onChange={(v) => {
                  setWarehouseId(v);
                  form.setValue("rackId", "", { shouldValidate: false });
                }}
                placeholder="Select a warehouse…"
                searchPlaceholder="Search warehouses…"
              />
              <FormDescription>Filters the racks below.</FormDescription>
            </FormItem>
            <FormField
              control={form.control}
              name="rackId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Rack</FormLabel>
                  <FormControl>
                    <Combobox
                      options={rackOpts.map((r) => ({
                        value: r.id,
                        label: warehouseId ? r.code : r.label,
                      }))}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder={
                        warehouseId ? "Select a rack…" : "Pick a warehouse first"
                      }
                      searchPlaceholder="Search racks…"
                      emptyText="No racks — create one first"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Bin Code</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. A-1-03" {...field} />
                  </FormControl>
                  <FormDescription>Unique within the rack.</FormDescription>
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
                    <Input placeholder="Optional label" {...field} />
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
            {pending ? "Saving…" : isEdit ? "Save changes" : "Create bin"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
