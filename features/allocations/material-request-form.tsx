"use client";

import { useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, Info } from "lucide-react";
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
import { useItemOptions } from "@/features/items/queries";
import {
  materialRequestFormSchema,
  emptyMaterialRequest,
  type MaterialRequestFormValues,
} from "./schema";
import { useAllocationTargets, useCreateMaterialRequest } from "./queries";

export function MaterialRequestForm() {
  const router = useRouter();
  // Scoped to the user's own team(s): a production user gets just theirs, so we
  // can pre-select it; an admin gets all and picks.
  const { data: targets = [] } = useAllocationTargets(true);
  const { data: items = [] } = useItemOptions();
  const create = useCreateMaterialRequest();

  // Deep-link prefill: ?items=<itemId>:<qty>,… seeds the lines; ?ref=<text>
  // notes where it came from (a Work Order / material plan shortage).
  const sp = useSearchParams();
  const refText = sp.get("ref") ?? "";
  const prefill = useMemo(() => {
    const raw = sp.get("items") ?? "";
    const lines = raw
      .split(",")
      .map((s) => {
        const [itemId, q] = s.split(":");
        return { itemId: itemId?.trim() ?? "", qty: Math.max(1, Math.ceil(Number(q) || 1)) };
      })
      .filter((l) => l.itemId);
    return lines.length ? lines : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const form = useForm<MaterialRequestFormValues>({
    resolver: zodResolver(materialRequestFormSchema),
    defaultValues: {
      ...emptyMaterialRequest,
      remarks: refText ? `For ${refText}` : "",
      lines: prefill ?? emptyMaterialRequest.lines,
    },
  });
  const lines = useFieldArray({ control: form.control, name: "lines" });
  const itemOptions = items.map((i) => ({
    value: i.id,
    label: `${i.itemName} · ${i.itemCode}`,
  }));

  // One team → it's clearly yours; lock it in. Many (admin) → let them choose.
  const soleTeam = targets.length === 1 ? targets[0] : null;
  useEffect(() => {
    if (soleTeam) form.setValue("departmentId", soleTeam.departmentId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soleTeam?.departmentId]);

  function onSubmit(values: MaterialRequestFormValues) {
    create.mutate(values, {
      // Land on the manufacturing-side detail — a production team can't open
      // Buying, so never send them there.
      onSuccess: (res) =>
        router.push(`/manufacturing/allocations/requisitions/${res.id}`),
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            This raises a <span className="font-medium">purchase requisition</span>{" "}
            that goes to Purchasing to procure — track it under{" "}
            <span className="font-medium">Material requests</span>. Short on stock
            another team already holds? Ask an admin to allocate it to you.
          </p>
        </div>

        {refText && (
          <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
            <span className="text-muted-foreground">Raising for</span>{" "}
            <span className="font-medium">{refText}</span>
            <span className="text-muted-foreground">
              {" "}
              — materials prefilled below; adjust if needed.
            </span>
          </p>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Request details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {soleTeam ? (
              <FormItem>
                <FormLabel>Team</FormLabel>
                <div className="flex h-9 items-center rounded-md border bg-muted/40 px-3 text-sm font-medium">
                  {soleTeam.departmentName}
                </div>
                <FormDescription>Your team — requested for you.</FormDescription>
              </FormItem>
            ) : (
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
                          label: t.departmentName,
                        }))}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        placeholder="Which production team is this for?"
                        searchPlaceholder="Search teams…"
                      />
                    </FormControl>
                    <FormDescription>Tags the request to a team.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="requiredBy"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Required by (optional)</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Materials to procure</CardTitle>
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
            {lines.fields.map((row, i) => (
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
                          placeholder="Pick a material…"
                          searchPlaceholder="Search items…"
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
                    <FormItem className="w-28">
                      <FormControl>
                        <Input
                          type="number"
                          min={0}
                          step="any"
                          {...field}
                          onChange={(e) => field.onChange(e.target.valueAsNumber || 0)}
                        />
                      </FormControl>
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
            ))}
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
                      placeholder="Why / for which build…"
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
            {create.isPending ? "Raising…" : "Raise request → Purchasing"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
