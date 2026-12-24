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
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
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
import { useUserOptions } from "@/features/users/queries";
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
  const { data: users = [] } = useUserOptions();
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
  const managerId = form.watch("managerId");
  const coordinatorId = form.watch("coordinatorId");
  const memberIds = form.watch("memberIds");
  const pending = create.isPending || update.isPending;

  function toggleMember(id: string, on: boolean) {
    const set = new Set(memberIds);
    if (on) set.add(id);
    else set.delete(id);
    form.setValue("memberIds", [...set], { shouldDirty: true });
  }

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
            <FormField
              control={form.control}
              name="managerId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Manager</FormLabel>
                  <FormControl>
                    <Combobox
                      options={users.map((u) => ({ value: u.id, label: `${u.name} · ${u.email}` }))}
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      placeholder="Pick a manager…"
                      searchPlaceholder="Search people…"
                    />
                  </FormControl>
                  <FormDescription>
                    Sees and manages this team. Added as a member automatically.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="coordinatorId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Coordinator</FormLabel>
                  <FormControl>
                    <Combobox
                      options={users
                        .filter((u) => u.id !== managerId)
                        .map((u) => ({ value: u.id, label: `${u.name} · ${u.email}` }))}
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      placeholder="Pick a coordinator…"
                      searchPlaceholder="Search people…"
                    />
                  </FormControl>
                  <FormDescription>
                    Second-in-charge who runs the team&apos;s store/resources (e.g.
                    the production store keeper). Added as a member automatically.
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

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Members ({memberIds.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {users.length === 0 ? (
              <p className="text-sm text-muted-foreground">No staff users yet.</p>
            ) : (
              <div className="grid max-h-80 gap-1 overflow-y-auto sm:grid-cols-2">
                {users.map((u) => {
                  const isManager = managerId === u.id;
                  const isCoordinator = coordinatorId === u.id;
                  const locked = isManager || isCoordinator;
                  const checked = memberIds.includes(u.id) || locked;
                  return (
                    <label
                      key={u.id}
                      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/50"
                    >
                      <Checkbox
                        checked={checked}
                        disabled={locked}
                        onCheckedChange={(v) => toggleMember(u.id, !!v)}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {u.name}
                        <span className="text-muted-foreground"> · {u.email}</span>
                      </span>
                      {isManager && (
                        <span className="text-xs text-primary">manager</span>
                      )}
                      {isCoordinator && (
                        <span className="text-xs text-primary">coordinator</span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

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
