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
  FAULT_SEVERITIES,
  SEVERITY_LABELS,
  WARRANTY_COMPONENTS,
  emptyFaultCode,
  faultCodeFormSchema,
  type FaultCodeFormValues,
} from "./schema";
import {
  useCreateFaultCode,
  useFaultCode,
  useUpdateFaultCode,
} from "./queries";

export function FaultCodeForm({ faultCodeId }: { faultCodeId?: string } = {}) {
  const router = useRouter();
  const isEdit = !!faultCodeId;
  const { data: existing, isLoading } = useFaultCode(faultCodeId);
  const create = useCreateFaultCode();
  const update = useUpdateFaultCode();

  const form = useForm<FaultCodeFormValues>({
    resolver: zodResolver(faultCodeFormSchema),
    defaultValues: emptyFaultCode,
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        code: existing.code,
        description: existing.description,
        component: existing.component ?? "",
        category: existing.category ?? "",
        severity: existing.severity,
        coverageCategory: existing.coverageCategory ?? "",
        applicableModels: existing.applicableModels.join(", "),
        oemResponsible: existing.oemResponsible,
        eligibilityNote: existing.eligibilityNote ?? "",
        active: existing.active,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  const pending = create.isPending || update.isPending;

  function onSubmit(values: FaultCodeFormValues) {
    const done = () => router.push("/dms/warranties/fault-codes");
    if (isEdit && faultCodeId)
      update.mutate({ id: faultCodeId, values }, { onSuccess: done });
    else create.mutate(values, { onSuccess: done });
  }

  if (isEdit && isLoading) return <Skeleton className="h-48 w-full" />;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Fault code</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Code</FormLabel>
                  <FormControl>
                    <Input placeholder="P0A46" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="sm:col-span-1 lg:col-span-2">
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Input placeholder="DC-DC Converter Performance" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="component"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Component</FormLabel>
                  <Select
                    value={field.value ?? ""}
                    onValueChange={(v) => field.onChange(v === "none" ? "" : v)}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="—" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">—</SelectItem>
                      {WARRANTY_COMPONENTS.map((c) => (
                        <SelectItem key={c} value={c}>
                          {COMPONENT_LABELS[c]}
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
              name="severity"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Severity</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {FAULT_SEVERITIES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {SEVERITY_LABELS[s]}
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
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Category</FormLabel>
                  <FormControl>
                    <Input placeholder="HV Battery" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="coverageCategory"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Coverage category</FormLabel>
                  <FormControl>
                    <Input placeholder="Battery warranty" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="applicableModels"
              render={({ field }) => (
                <FormItem className="lg:col-span-2">
                  <FormLabel>Applicable models</FormLabel>
                  <FormControl>
                    <Input placeholder="City EV, City EV Pro" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormDescription>Comma-separated. Leave blank for all.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="eligibilityNote"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>Eligibility note</FormLabel>
                  <FormControl>
                    <Input placeholder="Claim guidance…" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="oemResponsible"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2 space-y-0">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <FormLabel className="font-normal">OEM responsible</FormLabel>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="active"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2 space-y-0">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <FormLabel className="font-normal">Active</FormLabel>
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
            {pending ? "Saving…" : isEdit ? "Save changes" : "Create fault code"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
