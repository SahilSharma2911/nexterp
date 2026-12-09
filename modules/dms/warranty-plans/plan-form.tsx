"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  COMPONENT_LABELS,
  WARRANTY_COMPONENTS,
  emptyPlanCoverage,
  emptyWarrantyPlan,
  warrantyPlanFormSchema,
  type WarrantyComponent,
  type WarrantyPlanFormValues,
} from "./schema";
import {
  useCreateWarrantyPlan,
  useUpdateWarrantyPlan,
  useWarrantyPlan,
} from "./queries";

function numChange(onChange: (v: number | null) => void, allowNull = false) {
  return (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.value === "") onChange(allowNull ? null : 0);
    else onChange(Number(e.target.value));
  };
}

export function WarrantyPlanForm({ planId }: { planId?: string } = {}) {
  const router = useRouter();
  const isEdit = !!planId;
  const { data: existing, isLoading } = useWarrantyPlan(planId);
  const create = useCreateWarrantyPlan();
  const update = useUpdateWarrantyPlan();

  const form = useForm<WarrantyPlanFormValues>({
    resolver: zodResolver(warrantyPlanFormSchema),
    defaultValues: emptyWarrantyPlan,
  });
  const coverages = useFieldArray({ control: form.control, name: "coverages" });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        code: existing.code,
        name: existing.name,
        description: existing.description ?? "",
        active: existing.active,
        coverages: (existing.coverages ?? []).map((c) => ({
          component: c.component as WarrantyComponent,
          months: c.months,
          kmLimit: c.kmLimit,
          soHThreshold: c.soHThreshold,
          claimablePct: c.claimablePct,
          transferable: c.transferable,
          notes: c.notes ?? "",
        })),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  const pending = create.isPending || update.isPending;

  function onSubmit(values: WarrantyPlanFormValues) {
    const done = () => router.push("/dms/warranties/plans");
    if (isEdit && planId) update.mutate({ id: planId, values }, { onSuccess: done });
    else create.mutate(values, { onSuccess: done });
  }

  if (isEdit && isLoading) return <Skeleton className="h-48 w-full" />;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Plan</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField
              control={form.control}
              name="code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Code</FormLabel>
                  <FormControl>
                    <Input placeholder="WP-STD" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem className="sm:col-span-1 lg:col-span-2">
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Standard EV Warranty" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="active"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2 space-y-0 pt-7">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <FormLabel className="font-normal">Active</FormLabel>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-4">
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Input placeholder="Optional…" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-sm">Component coverage</CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => coverages.append({ ...emptyPlanCoverage })}
            >
              <Plus className="size-4" /> Add coverage
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {form.formState.errors.coverages?.message && (
              <p className="text-sm text-destructive">
                {form.formState.errors.coverages.message}
              </p>
            )}
            {coverages.fields.map((row, i) => (
              <div
                key={row.id}
                className="grid items-end gap-2 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-7"
              >
                <FormField
                  control={form.control}
                  name={`coverages.${i}.component`}
                  render={({ field }) => (
                    <FormItem className="lg:col-span-2">
                      <FormLabel className="text-xs">Component</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {WARRANTY_COMPONENTS.map((c) => (
                            <SelectItem key={c} value={c}>
                              {COMPONENT_LABELS[c]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`coverages.${i}.months`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Months</FormLabel>
                      <FormControl>
                        <Input type="number" min="1" value={field.value} onChange={numChange(field.onChange)} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`coverages.${i}.kmLimit`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Km limit</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          placeholder="—"
                          value={field.value ?? ""}
                          onChange={numChange(field.onChange, true)}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`coverages.${i}.soHThreshold`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">SoH %</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          placeholder="—"
                          value={field.value ?? ""}
                          onChange={numChange(field.onChange, true)}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`coverages.${i}.claimablePct`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Claimable %</FormLabel>
                      <FormControl>
                        <Input type="number" min="0" max="100" value={field.value} onChange={numChange(field.onChange)} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <div className="flex items-center justify-between gap-2">
                  <FormField
                    control={form.control}
                    name={`coverages.${i}.transferable`}
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center gap-1.5 space-y-0">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <FormLabel className="text-xs font-normal">Transfers</FormLabel>
                      </FormItem>
                    )}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9"
                    onClick={() => coverages.remove(i)}
                    disabled={coverages.fields.length === 1}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            ))}
            <FormDescription>
              Each line is one component&apos;s coverage. A vehicle&apos;s
              warranty will be generated from these when the plan is applied.
            </FormDescription>
          </CardContent>
        </Card>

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
