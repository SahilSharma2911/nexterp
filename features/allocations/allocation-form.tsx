"use client";

import { useRouter } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, Boxes, ArrowRight } from "lucide-react";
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
import { useWarehouseOptions, useWarehouseStock } from "@/features/warehouses/queries";
import {
  allocationFormSchema,
  emptyAllocation,
  emptyAllocationLine,
  type AllocationFormValues,
} from "./schema";
import { useAllocationTargets, useCreateAllocation } from "./queries";

export function AllocationForm() {
  const router = useRouter();
  const { data: targets = [] } = useAllocationTargets();
  const { data: warehouses = [] } = useWarehouseOptions();
  const create = useCreateAllocation();

  const form = useForm<AllocationFormValues>({
    resolver: zodResolver(allocationFormSchema),
    defaultValues: emptyAllocation,
  });
  const lines = useFieldArray({ control: form.control, name: "lines" });

  const departmentId = form.watch("departmentId");
  const sourceWarehouseId = form.watch("sourceWarehouseId");
  const team = targets.find((t) => t.departmentId === departmentId);

  // Only materials actually in the source warehouse can be allocated — the
  // picker and available quantities come straight from its live stock.
  const { data: stock = [], isFetching: stockLoading } =
    useWarehouseStock(sourceWarehouseId || undefined);
  const inStock = stock.filter((s) => s.available > 0);
  const itemOptions = inStock.map((s) => ({
    value: s.itemId,
    label: `${s.itemName} · ${s.itemCode} — ${fmtQty(s.available)} ${s.uom} free`,
  }));
  const availFor = (itemId: string) =>
    inStock.find((s) => s.itemId === itemId)?.available ?? null;

  // The source can't be the team's own store.
  const sourceOptions = warehouses.filter((w) => w.id !== team?.warehouseId);

  function onSubmit(values: AllocationFormValues) {
    create.mutate(values, {
      onSuccess: () => router.push("/manufacturing/allocations"),
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Where it goes</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="departmentId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Team</FormLabel>
                  <FormControl>
                    <Combobox
                      options={targets.map((t) => ({
                        value: t.departmentId,
                        label: `${t.departmentName} — ${t.warehouseName}`,
                      }))}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Pick a production team…"
                      searchPlaceholder="Search teams…"
                    />
                  </FormControl>
                  <FormDescription>
                    {targets.length === 0
                      ? "No production teams yet — create a Production department first."
                      : "Materials land in this team's store, ready to build from."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="sourceWarehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>From warehouse</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Pick a source warehouse" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {sourceOptions.map((w) => (
                        <SelectItem key={w.id} value={w.id}>
                          {w.warehouseName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>Stock is drawn from here.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {team && sourceWarehouseId && (
              <p className="sm:col-span-2 flex items-center gap-2 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">
                  {sourceOptions.find((w) => w.id === sourceWarehouseId)?.warehouseName}
                </span>
                <ArrowRight className="size-4" />
                <span className="font-medium text-foreground">{team.warehouseName}</span>
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Materials</CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => lines.append({ ...emptyAllocationLine })}
            >
              <Plus className="size-4" /> Add item
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {!sourceWarehouseId ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Boxes className="size-4" /> Pick a source warehouse to choose from
                its stock.
              </p>
            ) : inStock.length === 0 && !stockLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Boxes className="size-4" /> This warehouse has no free stock to
                allocate.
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
                        <FormItem className="flex-1">
                          <FormControl>
                            <Combobox
                              options={itemOptions}
                              value={field.value}
                              onChange={field.onChange}
                              placeholder="Pick a material…"
                              searchPlaceholder="Search items in this warehouse…"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`lines.${i}.qty`}
                      render={({ field }) => (
                        <FormItem className="w-32">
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
                            <FormDescription
                              className={over ? "text-destructive" : undefined}
                            >
                              {over ? "over " : ""}
                              {fmtQty(avail)} free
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
                      className="mt-0.5"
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
                      placeholder="Why this allocation…"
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
            onClick={() => router.push("/manufacturing/allocations")}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending || !sourceWarehouseId}>
            {create.isPending ? "Allocating…" : "Allocate materials"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
