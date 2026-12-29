"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Copy, Eye, EyeOff, RefreshCw } from "lucide-react";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsAdmin } from "@/components/session-context";
import { useQueryClient } from "@tanstack/react-query";
import { generatePassword } from "@/lib/password";
import { createUser as createLoginUser, updateUser as updateLoginUser } from "@/features/users/api";
import {
  dealerFormSchema,
  emptyDealer,
  type DealerFormValues,
} from "./schema";
import { useCreateDealer, useDealer, useUpdateDealer, useDistributorOptions } from "./queries";
import { TileSelect } from "@/components/tile-select";
import { api } from "@/lib/axios";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type FieldName = Exclude<keyof DealerFormValues, "disabled">;

function TextField({
  form,
  name,
  label,
  placeholder,
  className,
  type,
}: {
  form: ReturnType<typeof useForm<DealerFormValues>>;
  name: FieldName;
  label: string;
  placeholder?: string;
  className?: string;
  type?: string;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              placeholder={placeholder}
              type={type}
              {...field}
              value={field.value ?? ""}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function DealerForm({ dealerId }: { dealerId?: string }) {
  const router = useRouter();
  const isEdit = !!dealerId;
  const { data: existing, isLoading } = useDealer(dealerId);
  const create = useCreateDealer();
  const update = useUpdateDealer();
  const { data: distributors = [] } = useDistributorOptions();

  const form = useForm<DealerFormValues>({
    resolver: zodResolver(dealerFormSchema),
    defaultValues: emptyDealer,
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        // Spread defaults so no required field (e.g. partyType) is ever
        // undefined after reset — otherwise the form is silently invalid and
        // Save does nothing.
        ...emptyDealer,
        partyType: existing.partyType,
        parentDistributorId: existing.parentDistributorId ?? "",
        code: existing.code,
        logoUrl: existing.logoUrl ?? null,
        bannerUrl: existing.bannerUrl ?? null,
        name: existing.name,
        legalName: existing.legalName ?? "",
        contactPerson: existing.contactPerson ?? "",
        phone: existing.phone ?? "",
        email: existing.email ?? "",
        gstin: existing.gstin ?? "",
        addressLine1: existing.addressLine1 ?? "",
        addressLine2: existing.addressLine2 ?? "",
        city: existing.city ?? "",
        state: existing.state ?? "",
        country: existing.country ?? "",
        postalCode: existing.postalCode ?? "",
        disabled: existing.disabled,
        regionId: existing.regionId ?? "",
        leadCapacity: existing.leadCapacity != null ? String(existing.leadCapacity) : "",
        authorizedModels: existing.authorizedModels ?? "",
        routingPriority: String(existing.routingPriority ?? 0),
        tier: (existing.tier ?? "STANDARD") as DealerFormValues["tier"],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  const isAdmin = useIsAdmin();
  const [regions, setRegions] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    api.get<{ id: string; name: string }[]>("/crm/regions").then(({ data }) => setRegions(data)).catch(() => setRegions([]));
  }, []);
  // Optional: spin up a dealer-portal login alongside a new dealer (admin only —
  // creating users is admin-gated). The password is generated and shown once.
  const [createLogin, setCreateLogin] = useState(true);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [loginPending, setLoginPending] = useState(false);
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  const pending = create.isPending || update.isPending || loginPending;

  function onSubmit(values: DealerFormValues) {
    const done = () => router.push("/dms/dealers");
    if (isEdit && dealerId) {
      update.mutate({ id: dealerId, values }, { onSuccess: done });
      return;
    }

    const wantLogin = isAdmin && createLogin;
    const email = (loginEmail.trim() || values.email || "").trim().toLowerCase();
    if (wantLogin && !email) {
      toast.error("Add a login email (or a dealer email) for the portal login");
      return;
    }

    create.mutate(values, {
      onSuccess: async (dealer) => {
        if (!wantLogin) return done();
        // Dealer saved — now create its portal login with a generated password.
        setLoginPending(true);
        try {
          const user = await createLoginUser({
            name: `${values.name} Portal`,
            email,
            role: "DEALER",
            dealerId: dealer.id,
            disabled: false,
            password: loginPassword, // blank → server auto-generates & returns it
          });
          if (user.tempPassword) {
            setCreated({ email: user.email, password: user.tempPassword });
          } else {
            done();
          }
        } catch (e) {
          toast.error(
            `Dealer saved, but the login failed: ${
              e instanceof Error ? e.message : "unknown error"
            }. Add it from Settings → Users.`,
          );
          done();
        } finally {
          setLoginPending(false);
        }
      },
    });
  }

  const qc = useQueryClient();
  const refreshDealer = () => qc.invalidateQueries({ queryKey: ["dealers"] });

  // Edit mode — reset the existing login's password.
  async function resetLogin() {
    if (!existing?.loginId || !existing.loginEmail || !dealerId) return;
    setLoginPending(true);
    try {
      const password = generatePassword();
      await updateLoginUser(existing.loginId, {
        name: `${existing.name} Portal`,
        email: existing.loginEmail,
        role: "DEALER",
        disabled: false,
        dealerId,
        password,
      });
      setCreated({ email: existing.loginEmail, password });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not reset password");
    } finally {
      setLoginPending(false);
    }
  }

  // Edit mode — create a login for a dealer that has none yet.
  async function createForExisting() {
    const email = (loginEmail.trim() || existing?.email || "").trim().toLowerCase();
    if (!email) return toast.error("Enter a login email");
    if (!dealerId || !existing) return;
    setLoginPending(true);
    try {
      const user = await createLoginUser({
        name: `${existing.name} Portal`,
        email,
        role: "DEALER",
        dealerId,
        disabled: false,
        password: loginPassword,
      });
      if (user.tempPassword) setCreated({ email: user.email, password: user.tempPassword });
      refreshDealer();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create login");
    } finally {
      setLoginPending(false);
    }
  }

  const loginPasswordField = (
    <div className="grid gap-1.5 sm:max-w-sm">
      <label className="text-sm font-medium">Password</label>
      <div className="flex gap-2">
        <Input
          type={showLoginPw ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Leave blank to auto-generate"
          value={loginPassword}
          onChange={(e) => setLoginPassword(e.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="shrink-0"
          title={showLoginPw ? "Hide" : "Show"}
          onClick={() => setShowLoginPw((v) => !v)}
        >
          {showLoginPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="shrink-0"
          onClick={() => {
            setLoginPassword(generatePassword());
            setShowLoginPw(true);
          }}
        >
          <RefreshCw className="size-4" /> Generate
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Leave blank to auto-generate, or click Generate. The password is shown once after saving.
      </p>
    </div>
  );

  if (isEdit && isLoading) return <Skeleton className="h-48 w-full" />;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Dealership</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <TextField form={form} name="code" label="Dealer Code" placeholder="DLR-001" />
            <FormField
              control={form.control}
              name="partyType"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>Type</FormLabel>
                  <FormControl>
                    <TileSelect
                      value={field.value}
                      onChange={field.onChange}
                      columns={2}
                      options={[
                        { value: "DEALER", label: "Dealer", description: "Sells vehicles & parts to end customers" },
                        { value: "DISTRIBUTOR", label: "Distributor", description: "Supplies and manages a network of dealers" },
                      ]}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {form.watch("partyType") === "DEALER" && (
              <FormField
                control={form.control}
                name="parentDistributorId"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2 lg:col-span-3">
                    <FormLabel>Distributor</FormLabel>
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
                    <FormDescription>
                      {distributors.length === 0
                        ? "No distributors yet — add one (Type: Distributor) to group dealers under it."
                        : "The distributor this dealer belongs to. Leave Independent if it stands alone."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <TextField form={form} name="name" label="Name" placeholder="Metro EV Motors" />
            <TextField form={form} name="legalName" label="Legal Name" />
            <TextField form={form} name="gstin" label="GSTIN / Tax ID" />
            <p className="self-end rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
              {isEdit
                ? "Active / suspended / inactive is changed in the approval panel on the dealer page."
                : "A new dealer is submitted for approval — it receives leads and portal access once approved and activated."}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Contact</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <TextField form={form} name="contactPerson" label="Contact Person" />
            <TextField form={form} name="phone" label="Phone" type="tel" />
            <TextField form={form} name="email" label="Email" type="email" placeholder="dealer@example.com" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Address</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <TextField form={form} name="addressLine1" label="Address Line 1" className="sm:col-span-2 lg:col-span-3" />
            <TextField form={form} name="addressLine2" label="Address Line 2" className="sm:col-span-2 lg:col-span-3" />
            <TextField form={form} name="city" label="City" />
            <TextField form={form} name="state" label="State / Province" />
            <TextField form={form} name="postalCode" label="Postal Code" />
            <TextField form={form} name="country" label="Country" />
          </CardContent>
        </Card>

        {/* CRM lead routing (PRD §9): who this dealer can receive leads for. */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">CRM lead routing</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField
              control={form.control}
              name="regionId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Region</FormLabel>
                  <Select value={field.value || "none"} onValueChange={(v) => field.onChange(v === "none" ? "" : v)}>
                    <FormControl>
                      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">No region</SelectItem>
                      {regions.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="tier"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Dealer tier</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="PLATINUM">Platinum</SelectItem>
                      <SelectItem value="GOLD">Gold</SelectItem>
                      <SelectItem value="SILVER">Silver</SelectItem>
                      <SelectItem value="STANDARD">Standard</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <TextField form={form} name="leadCapacity" label="Max open leads" placeholder="Blank = no limit" />
            <TextField form={form} name="routingPriority" label="Routing priority" placeholder="0" />
            <TextField form={form} name="authorizedModels" label="Authorised models" placeholder="Blank = all models" />
            <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-4">
              Leads route only to active dealers that sell the model and have room under their open-lead limit;
              between two dealers for the same PIN the higher priority wins. List models comma-separated.
            </p>
          </CardContent>
        </Card>

        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Dealer portal login</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* CREATE: offer to create the login with the dealer. */}
              {!isEdit && (
                <>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={createLogin}
                      onCheckedChange={(v) => setCreateLogin(v === true)}
                    />
                    Create a portal login for this dealer
                  </label>
                  {createLogin && (
                    <div className="space-y-3">
                      <div className="grid gap-1.5 sm:max-w-sm">
                        <label className="text-sm font-medium">Login email</label>
                        <Input
                          type="email"
                          placeholder="dealer@example.com"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">
                          Defaults to the dealer&apos;s contact email.
                        </p>
                      </div>
                      {loginPasswordField}
                    </div>
                  )}
                </>
              )}

              {/* EDIT: show the existing login, or let them create one. */}
              {isEdit && existing?.loginEmail && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 p-3">
                  <div className="text-sm">
                    <span className="text-muted-foreground">Login: </span>
                    <span className="font-medium">{existing.loginEmail}</span>
                  </div>
                  <Button type="button" variant="outline" size="sm" disabled={loginPending} onClick={resetLogin}>
                    Reset password
                  </Button>
                </div>
              )}
              {isEdit && !existing?.loginEmail && (
                <div className="space-y-3">
                  <div className="grid gap-1.5 sm:max-w-sm">
                    <label className="text-sm font-medium">Login email</label>
                    <Input
                      type="email"
                      placeholder="dealer@example.com"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                    />
                  </div>
                  {loginPasswordField}
                  <Button type="button" disabled={loginPending} onClick={createForExisting}>
                    {loginPending ? "Creating…" : "Create login"}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : isEdit ? "Save changes" : "Create dealer"}
          </Button>
        </div>
      </form>

      <AlertDialog open={!!created}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Dealer login created — copy the password now</AlertDialogTitle>
            <AlertDialogDescription>
              This temporary password is shown only once. Share it with the dealer;
              they can change it later. If lost, reset it from Settings → Users.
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
            <AlertDialogAction onClick={() => router.push("/dms/dealers")}>
              Done
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Form>
  );
}
