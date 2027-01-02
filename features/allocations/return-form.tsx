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
import {
  returnFormSchema,
  emptyReturn,
  RETURN_REASONS,
  isReturnWriteOff,
  type ReturnFormValues,
} from "./schema";
import { useAllocationTargets, useCreateReturn } from "./queries";

export function ReturnForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Optional context carried in from elsewhere (e.g. a Work Order's damaged
  // output) — shown as a banner and seeded into the note.
  const ref = searchParams.get("ref") ?? "";
  // A caller can pre-select the reason (e.g. the WO "damaged" link → Damaged).
  const presetReason = searchParams.get("reason") ?? "";
  const { data: targets = [] } = useAllocationTargets(true);
  const { data: warehouses = [] } = useWarehouseOptions();
  const { data: allItems = [] } = useItemOptions();
  const create = useCreateReturn();

  const form = useForm<ReturnFormValues>({
    resolver: zodResolver(returnFormSchema),
    defaultValues: emptyReturn,
  });
  const lines = useFieldArray({ control: form.control, name: "lines" });

  // One team → lock it; many (admin) → pick.
  const soleTeam = targets.length === 1 ? targets[0] : null;
  useEffect(() => {
    if (soleTeam) form.setValue("departmentId", soleTeam.departmentId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soleTeam?.departmentId]);

  // Seed the note with the incoming reference once.
  useEffect(() => {
    if (ref) form.setValue("remarks", `For ${ref}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);

  // Pre-select the reason if a valid one was passed in (e.g. from a WO's
  // damaged link, so it defaults to Damaged / defective, not Excess).
  useEffect(() => {
    if (presetReason && (RETURN_REASONS as readonly string[]).includes(presetReason))
      form.setValue("reason", presetReason);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetReason]);

  const departmentId = form.watch("departmentId");
  const team = targets.find((t) => t.departmentId === departmentId);
  const writeOff = isReturnWriteOff(form.watch("reason"));

  // Items available to return = what's actually in the team's store.
  const { data: stock = [] } = useWarehouseStock(team?.warehouseId || undefined);
  const inStore = stock.filter((s) => s.available > 0);
  const itemOptions = inStore.map((s) => ({
    value: s.itemId,
    label: `${s.itemName} · ${s.itemCode} — ${fmtQty(s.available)} ${s.uom} in store`,
  }));
  const availFor = (itemId: string) =>
    inStore.find((s) => s.itemId === itemId)?.available ?? null;

  // Good stock returns to each item's own home (default) warehouse — shown, not
  // picked. Damaged / for-replacement is written off instead.
  const whName = new Map(warehouses.map((w) => [w.id, w.warehouseName]));
  const homeById = new Map(allItems.map((i) => [i.id, i.defaultWarehouseId]));
  const homeNameFor = (itemId: string) => {
    const h = homeById.get(itemId);
    return h ? (whName.get(h) ?? null) : null;
  };

  function onSubmit(values: ReturnFormValues) {
    create.mutate(values, {
      onSuccess: () => router.push("/manufacturing/allocations"),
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
            home warehouse, damaged / replacement is scrapped).
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">What&apos;s coming back</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {soleTeam ? (
              <FormItem>
                <FormLabel>From team</FormLabel>
                <div className="flex h-9 items-center rounded-md border bg-muted/40 px-3 text-sm font-medium">
                  {soleTeam.departmentName}
                </div>
                <FormDescription>Your store — returning from here.</FormDescription>
              </FormItem>
            ) : (
              <FormField
                control={form.control}
                name="departmentId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>From team</FormLabel>
                    <FormControl>
                      <Combobox
                        options={targets.map((t) => ({
                          value: t.departmentId,
                          label: t.departmentName,
                        }))}
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Which team is returning?"
                        searchPlaceholder="Search teams…"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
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
            {/* Disposition — where it goes, derived from the reason (not picked). */}
            {team &&
              (writeOff ? (
                form.watch("reason") === "Replacement needed" ? (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:col-span-2 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                    <span className="font-medium">Scrap &amp; replace</span> — the
                    faulty one is written off and, on acceptance, Store / Admin can
                    send a fresh replacement so your team keeps the same quantity.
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
                  <span className="font-medium text-foreground">{team.warehouseName}</span>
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
            {!team ? (
              <p className="text-sm text-muted-foreground">Pick a team first.</p>
            ) : inStore.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                This store has no stock to return.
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
                          {itemId && (
                            <p
                              className={
                                "mt-1 text-xs font-medium " +
                                ((avail ?? 0) > 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-600 dark:text-rose-400")
                              }
                            >
                              {(avail ?? 0) > 0
                                ? `${fmtQty(avail ?? 0)} in store — return up to ${fmtQty(avail ?? 0)}`
                                : "0 in store — nothing to return"}
                            </p>
                          )}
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
                              max={avail ?? undefined}
                              aria-invalid={over}
                              className={
                                over
                                  ? "border-amber-500 focus-visible:ring-amber-500"
                                  : undefined
                              }
                              {...field}
                              onChange={(e) => {
                                const raw = e.target.valueAsNumber || 0;
                                // Hard-cap at what's in the store so you can't
                                // return more than exists.
                                field.onChange(
                                  avail != null
                                    ? Math.min(Math.max(raw, 0), avail)
                                    : raw,
                                );
                              }}
                            />
                          </FormControl>
                          {avail != null && (
                            <FormDescription
                              className={
                                over
                                  ? "text-amber-600 dark:text-amber-400"
                                  : undefined
                              }
                            >
                              {over ? `max ${fmtQty(avail)}` : `${fmtQty(avail)} in store`}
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
            onClick={() => router.push("/manufacturing/allocations")}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            <Undo2 className="size-4" />
            {create.isPending ? "Returning…" : "Return materials"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
