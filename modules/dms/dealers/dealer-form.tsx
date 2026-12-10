"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Copy } from "lucide-react";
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
import { ImageUpload } from "@/components/image-upload";
import { useIsAdmin } from "@/components/session-context";
import { createUser as createLoginUser } from "@/features/users/api";
import {
  dealerFormSchema,
  emptyDealer,
  type DealerFormValues,
} from "./schema";
import { useCreateDealer, useDealer, useUpdateDealer } from "./queries";
import { TileSelect } from "@/components/tile-select";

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

  const form = useForm<DealerFormValues>({
    resolver: zodResolver(dealerFormSchema),
    defaultValues: emptyDealer,
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        code: existing.code,
        logoUrl: existing.logoUrl ?? null,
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
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  const isAdmin = useIsAdmin();
  // Optional: spin up a dealer-portal login alongside a new dealer (admin only —
  // creating users is admin-gated). The password is generated and shown once.
  const [createLogin, setCreateLogin] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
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
            password: "", // blank → server generates and returns a temp one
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

  if (isEdit && isLoading) return <Skeleton className="h-48 w-full" />;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Dealership</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="logoUrl"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>Logo</FormLabel>
                  <FormControl>
                    <ImageUpload value={field.value} onChange={field.onChange} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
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
            <TextField form={form} name="name" label="Name" placeholder="Metro EV Motors" />
            <TextField form={form} name="legalName" label="Legal Name" />
            <TextField form={form} name="gstin" label="GSTIN / Tax ID" />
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
                  <FormLabel className="font-normal">Disabled</FormLabel>
                </FormItem>
              )}
            />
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

        {!isEdit && isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Dealer portal login</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={createLogin}
                  onCheckedChange={(v) => setCreateLogin(v === true)}
                />
                Create a portal login for this dealer
              </label>
              {createLogin && (
                <div className="grid gap-1.5 sm:max-w-sm">
                  <label className="text-sm font-medium">Login email</label>
                  <Input
                    type="email"
                    placeholder="dealer@example.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Defaults to the dealer&apos;s contact email. A strong password is
                    generated and shown once after saving — hand it to the dealer.
                  </p>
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
