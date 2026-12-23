"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2 } from "lucide-react";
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
import { ROLES } from "@/lib/permissions";
import { api } from "@/lib/axios";
import { UserAvatar } from "@/components/user-avatar";

// One grouped "Role" picker. A pick writes BOTH the login role (module access)
// and, for CRM/Dealer people, the CRM tier (record scope). Value is either
// "ROLE" (ERP) or "ROLE|CRM_TIER" (CRM & Dealer). The two underlying fields
// (role + crmRole) stay separate so CRM's region/dealer scoping is unchanged.
const ROLE_GROUPS: {
  label: string;
  options: { value: string; label: string; hint: string }[];
}[] = [
  {
    label: "ERP",
    options: [
      { value: "ADMIN", label: "Super Admin", hint: "Full access; approves BoMs" },
      { value: "DIRECTOR", label: "Director", hint: "Read-only oversight" },
      { value: "PRODUCTION", label: "Production", hint: "Manufacturing & BoMs" },
      { value: "STORE", label: "Store / Inventory", hint: "Stock, receipts, damage" },
      { value: "RND", label: "R&D", hint: "Product design + purchasing" },
      { value: "SELLING", label: "Sales", hint: "Sales orders & delivery" },
      { value: "ACCOUNTS", label: "Finance / Accounts", hint: "Invoices, payments, ledgers" },
    ],
  },
  {
    label: "CRM",
    options: [
      { value: "CRM|CENTRAL_ADMIN", label: "CRM Manager", hint: "Owns the CRM — every dealer & lead" },
      { value: "CRM|CRM_SUPPORT", label: "CRM Support", hint: "Central CRM support" },
      { value: "CRM|REGIONAL_MANAGER", label: "Regional Manager", hint: "Their region's dealers" },
    ],
  },
  {
    label: "Dealer (external)",
    options: [
      { value: "DEALER", label: "Dealer Portal", hint: "External login — sees only their own dealership" },
    ],
  },
];
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { isProductionStore } from "@/features/warehouses/schema";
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
        warehouseId: existing.warehouseId ?? "",
        crmRole: (existing.crmRole as UserFormValues["crmRole"]) ?? "",
        regionId: existing.regionId ?? "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  const role = form.watch("role");
  const crmRole = form.watch("crmRole");
  const dealers = useDealerOptions();
  const { data: warehouses = [] } = useWarehouseOptions();
  const productionStores = warehouses.filter((w) => isProductionStore(w.warehouseType));
  const [regions, setRegions] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    api.get<{ id: string; name: string }[]>("/crm/regions").then(({ data }) => setRegions(data)).catch(() => setRegions([]));
  }, []);
  // A brand-new dealership's first login is created with the dealership. Extra
  // logins for an existing dealership (owner, manager, salespeople) are made
  // here once its dealership is picked.
  const dealerRedirect = !isEdit && role === "DEALER" && !form.watch("dealerId");

  const pending = create.isPending || update.isPending;
  const [created, setCreated] = useState<{ email: string; password: string } | null>(
    null,
  );
  const [showPw, setShowPw] = useState(false);

  function onSubmit(values: UserFormValues) {
    if (values.role === "DEALER" && !values.dealerId) {
      form.setError("dealerId", { message: "Pick a dealer for a Dealer Portal login" });
      return;
    }
    const done = () => router.push("/settings/users");

    if (isEdit && userId) {
      // On a password reset, surface it once so the admin can hand it over.
      update.mutate(
        { id: userId, values },
        {
          onSuccess: () =>
            values.password
              ? setCreated({ email: values.email, password: values.password })
              : done(),
        },
      );
    } else {
      // Blank password → the server auto-generates and returns a temp one.
      create.mutate(values, {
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
            {!dealerRedirect && (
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
            )}
            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Role</FormLabel>
                  <Select
                    // Composite: a CRM/Dealer pick carries its tier as "ROLE|TIER".
                    // Dealer collapses to a single option (ignore any legacy
                    // tier); CRM carries its tier; ERP is just the role.
                    value={
                      field.value === "DEALER"
                        ? "DEALER"
                        : crmRole
                          ? `${field.value}|${crmRole}`
                          : field.value
                    }
                    onValueChange={(v) => {
                      const [r, tier] = v.split("|");
                      field.onChange(r as UserFormValues["role"]);
                      form.setValue(
                        "crmRole",
                        (tier ?? "") as UserFormValues["crmRole"],
                        { shouldDirty: true },
                      );
                      if (tier !== "REGIONAL_MANAGER")
                        form.setValue("regionId", "", { shouldDirty: true });
                    }}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select a role" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {ROLE_GROUPS.map((g, gi) => (
                        <SelectGroup key={g.label}>
                          {gi > 0 && <SelectSeparator />}
                          <SelectLabel>{g.label}</SelectLabel>
                          {g.options.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label} — {o.hint}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    What this person does — an ERP module, the CRM, or an
                    external dealer login.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {dealerRedirect && (
              <div className="flex flex-col items-start gap-3 rounded-lg border bg-muted/30 p-4 sm:col-span-2">
                <div className="flex items-start gap-2">
                  <Building2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    Adding staff to an existing dealership? Pick it below. A brand-new
                    dealership&apos;s first login is created with the dealership itself.
                  </p>
                </div>
                <Button asChild>
                  <Link href="/dms/dealers/new">
                    Add a dealership <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </div>
            )}
            {role === "DEALER" && (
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
            )}
            {role === "PRODUCTION" && (
              <FormField
                control={form.control}
                name="warehouseId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Production store</FormLabel>
                    <Select value={field.value || ""} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Pick the store this team member works in" />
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
                        : "Their stock view is scoped to this store only. Leave blank to let them see all production stores."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {crmRole === "REGIONAL_MANAGER" && (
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
          {!dealerRedirect && (
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : isEdit ? "Save changes" : "Create user"}
            </Button>
          )}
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
