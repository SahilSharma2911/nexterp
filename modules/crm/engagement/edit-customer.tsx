"use client";

import { BackLink } from "@/components/back-link";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg } from "@/modules/crm/use-crm-me";
import type { Customer360 } from "./schema";
import { CHANNEL_LABEL } from "./customer-360";

/** Full-page edit of a customer's contact details (opened from Customer 360). */
export function EditCustomerForm({ customerId }: { customerId: string }) {
  const router = useRouter();
  const backHref = `/crm/customers/${customerId}`;
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", altMobile: "", city: "", state: "", pinCode: "", preferredChannel: "", preferredContactTime: "" });

  useEffect(() => {
    api
      .get<Customer360>(`/crm/customers/${customerId}`)
      .then(({ data }) => {
        const c = data.customer;
        setCode(`${c.name} · ${c.code}`);
        setForm({
          name: c.name, email: c.email ?? "", altMobile: c.altMobile ?? "",
          city: c.city ?? "", state: c.state ?? "", pinCode: c.pinCode ?? "",
          preferredChannel: c.preferredChannel ?? "", preferredContactTime: c.preferredContactTime ?? "",
        });
      })
      .catch((e) => setError(errMsg(e, "Customer not found")));
  }, [customerId]);

  async function save() {
    setSaving(true);
    try {
      await api.patch<Customer360>(`/crm/customers/${customerId}`, { ...form, preferredChannel: form.preferredChannel || null });
      toast.success("Customer updated");
      router.push(backHref);
    } catch (e) {
      toast.error(errMsg(e, "Update failed"));
    } finally {
      setSaving(false);
    }
  }

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (code === null) return <Skeleton className="h-64 w-full" />;

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="space-y-4">
      <BackLink fallbackHref={backHref} fallbackLabel="Customer 360" />
      <Card>
        <CardContent className="space-y-5">
          <div>
            <p className="text-sm font-semibold">{code}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Mobile is the identity key — change it via the duplicates / merge flow, not here.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="c-name">Name</Label>
              <Input id="c-name" value={form.name} onChange={set("name")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-email">Email</Label>
              <Input id="c-email" value={form.email} onChange={set("email")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-alt">Alternate mobile</Label>
              <Input id="c-alt" value={form.altMobile} onChange={set("altMobile")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-city">City</Label>
              <Input id="c-city" value={form.city} onChange={set("city")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-state">State</Label>
              <Input id="c-state" value={form.state} onChange={set("state")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-pin">PIN code</Label>
              <Input id="c-pin" value={form.pinCode} onChange={set("pinCode")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-pch">Preferred channel</Label>
              <Select value={form.preferredChannel || "none"} onValueChange={(v) => setForm((f) => ({ ...f, preferredChannel: v === "none" ? "" : v }))}>
                <SelectTrigger id="c-pch" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not set</SelectItem>
                  {Object.entries(CHANNEL_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="c-pct">Preferred contact time</Label>
              <Input id="c-pct" placeholder="e.g. 10 AM – 12 PM" value={form.preferredContactTime} onChange={set("preferredContactTime")} />
            </div>
          </div>
        </CardContent>
      </Card>
      <div className="flex justify-end gap-2">
        <Button asChild variant="outline"><Link href={backHref}>Cancel</Link></Button>
        <Button disabled={saving || !form.name.trim()} onClick={save}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}
