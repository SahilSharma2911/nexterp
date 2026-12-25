"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Copy, Eye, EyeOff, RefreshCw } from "lucide-react";
import { generatePassword } from "@/lib/password";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TileSelect } from "@/components/tile-select";
import { ROLES } from "@/lib/permissions";
import { api } from "@/lib/axios";
import { UserAvatar } from "@/components/user-avatar";
import { useDealerOptions, useDistributorOptions } from "@/modules/dms/dealers/queries";
import * as dealersApi from "@/modules/dms/dealers/api";
import { emptyDealer } from "@/modules/dms/dealers/schema";
import { useDepartmentOptions } from "@/features/departments/queries";
import { ACCESS_ROLE_LABELS } from "@/features/departments/schema";
import { emptyUser, userFormSchema, type UserFormValues } from "./schema";
import { useCreateUser, useUpdateUser, useUser } from "./queries";

export function UserForm({ userId }: { userId?: string }) {
  const router = useRouter();
  const isEdit = !!userId;
  const { data: existing, isLoading } = useUser(userId);
  const create = useCreateUser();
  const update = useUpdateUser();

  const form = useForm<UserFormValues>({
    resolver: zodResolver(userFormSchema),
    defaultValues: emptyUser,
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        name: existing.name,
        email: existing.email,
        role: existing.role,
        password: "",
        disabled: existing.disabled,
        dealerId: existing.dealerId ?? "",
        departmentId: existing.departmentId ?? "",
        position: existing.isDepartmentManager
          ? "manager"
          : existing.isDepartmentCoordinator
            ? "coordinator"
            : "member",
        crmRole: (existing.crmRole as UserFormValues["crmRole"]) ?? "",
        regionId: existing.regionId ?? "",
      });
      setAccountKind(existing.role === "DEALER" ? "dealer" : "staff");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  // "Staff" (internal, department-driven access) vs "Dealer portal" (external).
  const [accountKind, setAccountKind] = useState<"staff" | "dealer">("staff");
  // For a dealer portal account: create a brand-new dealer/distributor, or add a
  // login to an existing one.
  const [dealerMode, setDealerMode] = useState<"new" | "existing">("new");
  const role = form.watch("role");
  const crmRole = form.watch("crmRole");
  const departmentId = form.watch("departmentId");
  const dealers = useDealerOptions();
  const { data: distributors = [] } = useDistributorOptions();
  const { data: departments = [] } = useDepartmentOptions();
  // Group the department picker by access level so it's clear the department is
  // what sets a user's access. Leadership (Management, Oversight) at the top,
  // then the operational teams.
  const deptsByLevel = [
    "ADMIN", "DIRECTOR", "PRODUCTION", "STORE", "RND", "SELLING", "ACCOUNTS", "CRM",
  ]
    .map((lvl) => ({
      label: ACCESS_ROLE_LABELS[lvl] ?? lvl,
      depts: departments.filter((d) => d.accessRole === lvl),
    }))
    .filter((g) => g.depts.length > 0);
  const selectedDept = departments.find((d) => d.id === departmentId);
  const deptIsCrm = selectedDept?.accessRole === "CRM";
  const [regions, setRegions] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    api.get<{ id: string; name: string }[]>("/crm/regions").then(({ data }) => setRegions(data)).catch(() => setRegions([]));
  }, []);
  // Keep the stored role coherent with the chosen account kind / department.
  // (The server re-derives staff roles from the department, so this is for
  // display + the dealer guard.)
  useEffect(() => {
    if (accountKind === "dealer") {
      if (role !== "DEALER") form.setValue("role", "DEALER", { shouldDirty: true });
    } else if (selectedDept) {
      form.setValue("role", selectedDept.accessRole as UserFormValues["role"], {
        shouldDirty: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountKind, selectedDept?.accessRole]);

  const [creatingDealer, setCreatingDealer] = useState(false);
  const pending = create.isPending || update.isPending || creatingDealer;
  const [created, setCreated] = useState<{ email: string; password: string } | null>(
    null,
  );
  const [showPw, setShowPw] = useState(false);

  async function onSubmit(values: UserFormValues) {
    if (accountKind === "staff" && !values.departmentId) {
      form.setError("departmentId", { message: "Pick a department — it sets their access" });
      return;
    }
    if (accountKind === "dealer" && dealerMode === "existing" && !values.dealerId) {
      form.setError("dealerId", { message: "Pick the dealership this login belongs to" });
      return;
    }
    if (accountKind === "dealer" && dealerMode === "new") {
      if (!values.name.trim()) {
        form.setError("name", { message: "Enter the dealer / distributor name" });
        return;
      }
      if (!values.dealerCode?.trim()) {
        form.setError("dealerCode", { message: "Enter a code" });
        return;
      }
    }
    const done = () => router.push("/settings/users");

    // External onboarding: spin up the dealer/distributor first, then attach the
    // login to it. Essentials only — the full profile is edited on its page.
    let dealerId = values.dealerId;
    if (!isEdit && accountKind === "dealer" && dealerMode === "new") {
      try {
        setCreatingDealer(true);
        const created = await dealersApi.createDealer({
          ...emptyDealer,
          partyType: values.dealerPartyType ?? "DEALER",
          name: values.name.trim(),
          code: values.dealerCode!.trim(),
          parentDistributorId:
            values.dealerPartyType === "DEALER" ? values.parentDistributorId || "" : "",
        });
        dealerId = created.id;
      } catch (e) {
        form.setError("dealerCode", {
          message:
            (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
            "Couldn't create the dealer",
        });
        return;
      } finally {
        setCreatingDealer(false);
      }
    }

    const payload = { ...values, dealerId };

    if (isEdit && userId) {
      // On a password reset, surface it once so the admin can hand it over.
      update.mutate(
        { id: userId, values: payload },
        {
          onSuccess: () =>
            payload.password
              ? setCreated({ email: payload.email, password: payload.password })
              : done(),
        },
      );
    } else {
      // Blank password → the server auto-generates and returns a temp one.
      create.mutate(payload, {
        onSuccess: (data) => {
          if (data.tempPassword) {
            setCreated({ email: data.email, password: data.tempPassword });
          } else {
            done();
          }
        },
      });
    }
  }

  if (isEdit && isLoading) return <Skeleton className="h-48 w-full" />;

  const roleLabel = existing
    ? (ROLES.find((r) => r.value === existing.role)?.label ?? existing.role)
    : "";

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {isEdit && existing && (
          <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
            <div className="h-28">
              {existing.bannerUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={existing.bannerUrl} alt="" className="size-full object-cover" />
              ) : (
                <div className="size-full bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900" />
              )}
            </div>
            <div className="-mt-10 flex items-end gap-4 px-6 pb-4">
              <UserAvatar
                name={existing.name}
                src={existing.avatarUrl}
                className="size-20 text-xl ring-4 ring-background shadow-md"
              />
              <div className="flex-1 pb-1">
                <h2 className="text-lg font-bold tracking-tight">{existing.name}</h2>
                <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                  <span>{existing.email}</span>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                    {roleLabel}
                  </span>
                  {existing.dealerName && <span>· {existing.dealerName}</span>}
                </p>
              </div>
            </div>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Account</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Jane Doe" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="off"
                      placeholder="jane@company.com"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {isEdit ? "New password" : "Password"}
                  </FormLabel>
                  <div className="flex gap-2">
                    <FormControl>
                      <Input
                        type={showPw ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder={
                          isEdit ? "Leave blank to keep" : "Leave blank to auto-generate"
                        }
                        {...field}
                      />
                    </FormControl>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="shrink-0"
                      title={showPw ? "Hide" : "Show"}
                      onClick={() => setShowPw((v) => !v)}
                    >
                      {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => {
                        field.onChange(generatePassword());
                        setShowPw(true);
                      }}
                    >
                      <RefreshCw className="size-4" /> Generate
                    </Button>
                  </div>
                  <FormDescription>
                    {isEdit
                      ? "Leave blank to keep the current password, or Generate a new one to reset it (shown once on save)."
                      : "Leave blank to auto-generate, or click Generate. The password is shown once after saving."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {/* Account type decides everything else: internal staff get their
                access from a department; a dealer login is external. */}
            <FormItem className="sm:col-span-2">
              <FormLabel>Account type</FormLabel>
              <TileSelect
                value={accountKind}
                onChange={(v) => {
                  setAccountKind(v as "staff" | "dealer");
                  // Clear the other branch's fields so stale values don't linger.
                  if (v === "dealer") {
                    form.setValue("departmentId", "", { shouldDirty: true });
                    form.setValue("position", "member", { shouldDirty: true });
                  } else {
                    form.setValue("dealerId", "", { shouldDirty: true });
                    form.setValue("crmRole", "", { shouldDirty: true });
                  }
                }}
                columns={2}
                options={[
                  { value: "staff", label: "Staff", description: "Internal team member — access comes from their department" },
                  { value: "dealer", label: "Dealer portal", description: "External login — sees only its own dealership" },
                ]}
              />
            </FormItem>

            {accountKind === "staff" && (
              <>
                <FormField
                  control={form.control}
                  name="departmentId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Department</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Select a department" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {deptsByLevel.map((g, i) => (
                            <SelectGroup key={g.label}>
                              {i > 0 && <SelectSeparator />}
                              <SelectLabel className="text-primary">{g.label}</SelectLabel>
                              {g.depts.map((d) => (
                                <SelectItem key={d.id} value={d.id}>
                                  {d.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        {departments.length === 0
                          ? "No departments yet — create one first."
                          : selectedDept
                            ? `Grouped by access level. This team gives ${ACCESS_ROLE_LABELS[selectedDept.accessRole] ?? selectedDept.accessRole} access.`
                            : "Required — grouped by access level; the team you pick sets this user's access."}{" "}
                        Don&apos;t know their team?{" "}
                        <Link
                          href="/settings/departments/new"
                          className="font-medium text-primary hover:underline"
                        >
                          Create a department
                        </Link>
                        .
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="position"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Position</FormLabel>
                      <Select
                        value={field.value || "member"}
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="member">Member</SelectItem>
                          <SelectItem value="manager">Manager</SelectItem>
                          <SelectItem value="coordinator">Coordinator</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        A <span className="font-medium">manager</span> leads the whole
                        team; a <span className="font-medium">coordinator</span> is the
                        second-in-charge who runs its store / resources. One of each per
                        team.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}
            {accountKind === "dealer" && (
              <div className="space-y-4 rounded-lg border bg-muted/20 p-4 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    {dealerMode === "new"
                      ? "New dealer / distributor"
                      : "Existing dealership"}
                  </p>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={() =>
                      setDealerMode((m) => (m === "new" ? "existing" : "new"))
                    }
                  >
                    {dealerMode === "new"
                      ? "Add a login to an existing one"
                      : "Create a new one instead"}
                  </Button>
                </div>

                {dealerMode === "existing" ? (
                  <FormField
                    control={form.control}
                    name="dealerId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Dealership</FormLabel>
                        <Select value={field.value || ""} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Select the dealer this login belongs to" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {dealers.data?.map((dlr) => (
                              <SelectItem key={dlr.id} value={dlr.id}>
                                {dlr.name} — {dlr.code}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ) : (
                  <>
                    <FormField
                      control={form.control}
                      name="dealerPartyType"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Type</FormLabel>
                          <FormControl>
                            <TileSelect
                              value={field.value ?? "DEALER"}
                              onChange={field.onChange}
                              columns={2}
                              options={[
                                { value: "DEALER", label: "Dealer", description: "Sells to end customers" },
                                { value: "DISTRIBUTOR", label: "Distributor", description: "Supplies a network of dealers" },
                              ]}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    {form.watch("dealerPartyType") === "DEALER" && (
                      <FormField
                        control={form.control}
                        name="parentDistributorId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Belongs to distributor</FormLabel>
                            <Select
                              value={field.value || "none"}
                              onValueChange={(v) => field.onChange(v === "none" ? "" : v)}
                            >
                              <FormControl>
                                <SelectTrigger className="w-full">
                                  <SelectValue />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="none">Independent — no distributor</SelectItem>
                                {distributors.map((d) => (
                                  <SelectItem key={d.id} value={d.id}>
                                    {d.name} — {d.code}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}
                    <FormField
                      control={form.control}
                      name="dealerCode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            {form.watch("dealerPartyType") === "DISTRIBUTOR"
                              ? "Distributor code"
                              : "Dealer code"}
                          </FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. DLR-05" {...field} />
                          </FormControl>
                          <FormDescription>
                            Uses the <strong>Name</strong> above as the business name.
                            Address, GSTIN &amp; routing are set later on its page.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </>
                )}
              </div>
            )}
            {accountKind === "staff" && deptIsCrm && (
              <FormField
                control={form.control}
                name="crmRole"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>CRM tier</FormLabel>
                    <Select
                      value={field.value || ""}
                      onValueChange={(v) => {
                        field.onChange(v);
                        if (v !== "REGIONAL_MANAGER")
                          form.setValue("regionId", "", { shouldDirty: true });
                      }}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Central admin / support / regional" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="CENTRAL_ADMIN">CRM Manager (central)</SelectItem>
                        <SelectItem value="CRM_SUPPORT">CRM Support</SelectItem>
                        <SelectItem value="REGIONAL_MANAGER">Regional Manager</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Record scope within the CRM (central, support, or a region).
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {accountKind === "staff" && deptIsCrm && crmRole === "REGIONAL_MANAGER" && (
              <FormField
                control={form.control}
                name="regionId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Region</FormLabel>
                    <Select value={field.value || ""} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full"><SelectValue placeholder="Region this manager looks after" /></SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {regions.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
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
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormLabel className="font-normal">
                    Disabled (cannot sign in)
                  </FormLabel>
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
            {pending ? "Saving…" : isEdit ? "Save changes" : "Create user"}
          </Button>
        </div>
      </form>

      <AlertDialog open={!!created}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isEdit ? "Password reset — copy it now" : "User created — copy the password now"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This temporary password is shown only once. Share it with the user;
              they can change it later. If lost, reset it from the user&apos;s Edit page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {created && (
            <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
              <div>
                <span className="text-muted-foreground">Email: </span>
                <span className="font-medium">{created.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <code className="rounded bg-background px-2 py-1 font-mono text-base">
                  {created.password}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(created.password);
                    toast.success("Password copied");
                  }}
                >
                  <Copy className="size-4" /> Copy
                </Button>
              </div>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => router.push("/settings/users")}>
              Done
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Form>
  );
}
