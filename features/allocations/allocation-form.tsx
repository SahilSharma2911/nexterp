"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useForm,
  useFieldArray,
  useWatch,
  type Control,
  type UseFormReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, Boxes, ArrowRight, Warehouse } from "lucide-react";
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
import { Lock } from "lucide-react";
import { fmtQty } from "@/lib/format";
import { useCanWrite } from "@/components/session-context";
import type { WarehouseOption } from "@/features/warehouses/schema";
import { useWarehouseOptions, useWarehouseStock } from "@/features/warehouses/queries";
import {
  allocationFormSchema,
  emptyAllocation,
  emptyAllocationLine,
  type AllocationFormValues,
} from "./schema";
import { useAllocationTargets, useCreateAllocation } from "./queries";

// One material line — picks its own source warehouse, then an item from that
// warehouse's live stock. Kept as its own component so each row can load its
// warehouse's stock independently (hook-per-row).
function LineRow({
  form,
  index,
  sourceOptions,
  onRemove,
  canRemove,
}: {
  form: UseFormReturn<AllocationFormValues>;
  index: number;
  sourceOptions: WarehouseOption[];
  onRemove: () => void;
  canRemove: boolean;
}) {
  const control = form.control as Control<AllocationFormValues>;
  const source = useWatch({ control, name: `lines.${index}.sourceWarehouseId` });
  const itemId = useWatch({ control, name: `lines.${index}.itemId` });
  const qty = useWatch({ control, name: `lines.${index}.qty` });

  const { data: stock = [], isFetching } = useWarehouseStock(source || undefined);
  const inStock = stock.filter((s) => s.available > 0);
  const itemOptions = inStock.map((s) => ({
    value: s.itemId,
    label: `${s.itemName} · ${s.itemCode} — ${fmtQty(s.available)} ${s.uom} free`,
  }));
  const avail = inStock.find((s) => s.itemId === itemId)?.available ?? null;
  const over = avail != null && qty > avail;
  const picked = inStock.find((s) => s.itemId === itemId) ?? null;

  return (
    <div className="flex flex-wrap items-start gap-2 rounded-lg border bg-muted/20 p-2.5 sm:flex-nowrap">
      <FormField
        control={form.control}
        name={`lines.${index}.sourceWarehouseId`}
        render={({ field }) => (
          <FormItem className="w-full sm:w-52">
            <Select
              value={field.value}
              onValueChange={(v) => {
                field.onChange(v);
                // The previously-picked item may not exist in the new warehouse.
                form.setValue(`lines.${index}.itemId`, "", { shouldDirty: true });
              }}
            >
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="From warehouse" />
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
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name={`lines.${index}.itemId`}
        render={({ field }) => (
          <FormItem className="min-w-0 flex-1">
            <FormControl>
              <Combobox
                options={itemOptions}
                value={field.value}
                onChange={field.onChange}
                placeholder={
                  !source
                    ? "Pick a warehouse first"
                    : isFetching
                      ? "Loading stock…"
                      : inStock.length === 0
                        ? "No free stock here"
                        : "Pick a material…"
                }
                searchPlaceholder="Search items in this warehouse…"
              />
            </FormControl>
            {itemId && avail != null && (
              <p
                className={
                  "mt-1 text-xs font-medium " +
                  (avail > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400")
                }
              >
                {avail > 0
                  ? `${fmtQty(avail)}${picked ? ` ${picked.uom}` : ""} available — allocate up to ${fmtQty(avail)}`
                  : "0 available — nothing to allocate"}
              </p>
            )}
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name={`lines.${index}.qty`}
        render={({ field }) => (
          <FormItem className="w-24">
            <FormControl>
              <Input
                type="number"
                min={0}
                max={avail ?? undefined}
                step="any"
                aria-invalid={over || undefined}
                className={over ? "border-amber-500 focus-visible:ring-amber-500" : undefined}
                {...field}
                onChange={(e) => {
                  const raw = e.target.valueAsNumber || 0;
                  // Hard-cap at the warehouse's free stock so you can't over-allocate.
                  field.onChange(
                    avail != null ? Math.min(Math.max(raw, 0), avail) : raw,
                  );
                }}
              />
            </FormControl>
            {over && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">max {fmtQty(avail)}</p>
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
        onClick={onRemove}
        disabled={!canRemove}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}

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

  const canAllocate = useCanWrite("stock");
  const departmentId = useWatch({ control: form.control, name: "departmentId" });
  const team = targets.find((t) => t.departmentId === departmentId);

  // A source can be any warehouse except the team's own store.
  const sourceOptions = warehouses.filter((w) => w.id !== team?.warehouseId);

  function addLine() {
    const last = form.getValues("lines").at(-1);
    lines.append({
      ...emptyAllocationLine,
      sourceWarehouseId: last?.sourceWarehouseId ?? "",
    });
  }

  function onSubmit(values: AllocationFormValues) {
    create.mutate(values, {
      onSuccess: () => router.push("/manufacturing/allocations"),
    });
  }

  if (!canAllocate) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border bg-muted/30 p-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-muted">
          <Lock className="size-6 text-muted-foreground" />
        </span>
        <div>
          <p className="font-medium">Allocating isn&apos;t available to your team</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Only Store / Admin push materials into a team&apos;s store. Short on
            stock? Raise a request instead.
          </p>
        </div>
        <Button asChild>
          <Link href="/manufacturing/allocations/requests/new">Request materials</Link>
        </Button>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Where it goes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <FormField
              control={form.control}
              name="departmentId"
              render={({ field }) => (
                <FormItem className="sm:max-w-md">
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
            {team && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Warehouse className="size-4" />
                Everything below is delivered into
                <ArrowRight className="size-4" />
                <span className="font-medium text-foreground">{team.warehouseName}</span>
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm">Materials</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Each line is drawn from its own warehouse — mix sources freely.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={addLine}>
              <Plus className="size-4" /> Add item
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="hidden gap-2 px-2.5 text-[11px] font-medium text-muted-foreground sm:flex">
              <span className="w-52">Source warehouse</span>
              <span className="flex-1">Material</span>
              <span className="w-24">Qty</span>
              <span className="w-9" />
            </div>
            {lines.fields.map((row, i) => (
              <LineRow
                key={row.id}
                form={form}
                index={i}
                sourceOptions={sourceOptions}
                onRemove={() => lines.remove(i)}
                canRemove={lines.fields.length > 1}
              />
            ))}
            {lines.fields.length === 0 && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Boxes className="size-4" /> Add at least one material.
              </p>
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
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Allocating…" : "Allocate materials"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
