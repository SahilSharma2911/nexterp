"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Users } from "lucide-react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ImageUpload } from "@/components/image-upload";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { isProductionStore } from "@/features/warehouses/schema";
import {
  ACCESS_LEVELS,
  departmentFormSchema,
  emptyDepartment,
  type DepartmentFormValues,
} from "./schema";
import {
  useCreateDepartment,
  useDepartment,
  useUpdateDepartment,
} from "./queries";

export function DepartmentForm({ departmentId }: { departmentId?: string }) {
  const router = useRouter();
  const isEdit = !!departmentId;
  const { data: existing, isLoading } = useDepartment(departmentId);
  const { data: warehouses = [] } = useWarehouseOptions();
  const productionStores = warehouses.filter((w) => isProductionStore(w.warehouseType));
  const create = useCreateDepartment();
  const update = useUpdateDepartment();

  const form = useForm<DepartmentFormValues>({
    resolver: zodResolver(departmentFormSchema),
    defaultValues: emptyDepartment,
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        name: existing.name,
        accessRole: existing.accessRole,
        imageUrl: existing.imageUrl ?? null,
        managerId: existing.managerId ?? "",
        coordinatorId: existing.coordinatorId ?? "",
        warehouseId: existing.warehouseId ?? "",
        memberIds: existing.members.map((m) => m.id),
        disabled: existing.disabled,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  const accessRole = form.watch("accessRole");
  const pending = create.isPending || update.isPending;

  function onSubmit(values: DepartmentFormValues) {
    const done = () => router.push("/settings/departments");
    if (isEdit && departmentId) {
      update.mutate({ id: departmentId, values }, { onSuccess: done });
    } else {
      create.mutate(values, { onSuccess: done });
    }
  }

  if (isEdit && isLoading) return <Skeleton className="h-64 w-full" />;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Department</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="imageUrl"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Team photo</FormLabel>
                  <FormControl>
                    <ImageUpload value={field.value} onChange={field.onChange} />
                  </FormControl>
                  <FormDescription>
                    Shown on the department card and its detail page.
                  </FormDescription>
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
                    <Input placeholder="e.g. Assembly Line" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="accessRole"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Access level</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {ACCESS_LEVELS.map((a) => (
                        <SelectItem key={a.value} value={a.value}>
                          {a.label} — {a.hint}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Everyone on this team gets this access automatically.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {accessRole === "PRODUCTION" && (
              <FormField
                control={form.control}
                name="warehouseId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Production store</FormLabel>
                    <Select value={field.value || ""} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="No store linked" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {productionStores.map((w) => (
                          <SelectItem key={w.id} value={w.id}>
                            {w.warehouseName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {productionStores.length === 0
                        ? "No production store yet — create a warehouse with type 'Work In Progress' first."
                        : "The team builds from, and its members see, this WIP store."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="disabled"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2 space-y-0 self-end rounded-lg border bg-muted/30 p-3">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <FormLabel className="font-normal">Disabled</FormLabel>
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* People aren't assigned here — they're added from Users, where each
            person picks this team and whether they're its manager / coordinator. */}
        <div className="flex items-start gap-2 rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          <Users className="mt-0.5 size-4 shrink-0" />
          <p>
            Just set up the team here. Add people to it from{" "}
            <Link href="/settings/users/new" className="font-medium text-primary hover:underline">
              Settings › Users
            </Link>{" "}
            — each person picks their department there, and whether they&apos;re
            its manager or coordinator.
          </p>
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.push("/settings/departments")}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : isEdit ? "Save changes" : "Create department"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
