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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useBomOptions } from "@/features/bom/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { useAllocationTargets } from "@/features/allocations/queries";
import {
  emptyWorkOrder,
  workOrderFormSchema,
  type WorkOrderFormValues,
} from "./schema";
import { useCreateWorkOrder } from "./queries";

export function WorkOrderForm({ defaultBomId }: { defaultBomId?: string }) {
  const router = useRouter();
  const { data: bomOptions = [] } = useBomOptions();
  const { data: warehouseOptions = [] } = useWarehouseOptions();
  // A Work Order builds ONLY from a Production store (a WIP warehouse). Scope the
  // picker to the user's OWN team(s): a production user sees just their store,
  // Admin/Director see all — so a team can't build from another team's store.
  const { data: myTeams = [] } = useAllocationTargets(true);
  const create = useCreateWorkOrder();

  const form = useForm<WorkOrderFormValues>({
    resolver: zodResolver(workOrderFormSchema),
    defaultValues: { ...emptyWorkOrder, bomId: defaultBomId ?? "" },
  });

  // Components are issued from, and finished goods received into, factory/company
  // stores — never a dealer's shop — so keep dealer warehouses out of both pickers.
  const storeOptions = warehouseOptions.filter((w) => w.warehouseKind !== "Dealer");
  const productionOptions = myTeams.map((t) => ({
    id: t.warehouseId,
    name: t.departmentName ?? t.warehouseName,
  }));
  const soleStore = productionOptions.length === 1 ? productionOptions[0] : null;

  // Components already know their own warehouse (BOM "Issue from", else the item's
  // Default Warehouse), so the Work Order only needs a destination. Pre-fill it to
  // "Finished Goods" so the user isn't faced with a blank required dropdown.
  useEffect(() => {
    if (storeOptions.length === 0) return;
    if (!form.getValues("fgWarehouseId")) {
      const fg =
        storeOptions.find((w) =>
          w.warehouseName.toLowerCase().includes("finished"),
        ) ?? storeOptions[0];
      if (fg) form.setValue("fgWarehouseId", fg.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeOptions.length]);

  // One team → lock the production store to it (nothing to choose).
  useEffect(() => {
    if (soleStore && !form.getValues("sourceWarehouseId"))
      form.setValue("sourceWarehouseId", soleStore.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soleStore?.id]);

  function onSubmit(values: WorkOrderFormValues) {
    create.mutate(values, {
      onSuccess: (r) => router.push(`/manufacturing/work-order/${r.id}`),
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="bomId"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>BOM</FormLabel>
                  <Select value={field.value || undefined} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a submitted BOM…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {bomOptions.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name} · {b.itemCode} — {b.itemName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {bomOptions.length === 0 && (
                    <FormDescription>
                      No active submitted BOMs yet — create and submit a BOM
                      first.
                    </FormDescription>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="qty"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Quantity to Manufacture</FormLabel>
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

            <FormField
              control={form.control}
              name="useMultiLevelBom"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2 space-y-0 self-end rounded-lg border bg-muted/30 p-3">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormLabel className="font-normal">
                    Use multi-level BOM (explode to raw materials)
                  </FormLabel>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="sourceWarehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Production store (build from)</FormLabel>
                  <Select
                    value={field.value ?? undefined}
                    onValueChange={field.onChange}
                    disabled={!!soleStore}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a production store…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {productionOptions.map((w) => (
                        <SelectItem key={w.id} value={w.id}>
                          {w.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    {productionOptions.length === 0
                      ? "You're not on a production team with a store — ask an admin to add you to one."
                      : soleStore
                        ? `Your team's store — the Work Order builds from ${soleStore.name}. Materials are consumed from here (grant them to production first).`
                        : "Components are consumed from this store — materials must be granted to production first (not from main inventory)."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="fgWarehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Finished Goods Warehouse (put vehicle in)</FormLabel>
                  <Select
                    value={field.value ?? undefined}
                    onValueChange={field.onChange}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {storeOptions.map((w) => (
                        <SelectItem key={w.id} value={w.id}>
                          {w.warehouseName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    The finished vehicle is stocked here when you record production.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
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

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create Work Order"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
