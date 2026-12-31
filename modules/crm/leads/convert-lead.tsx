"use client";

import { BackLink } from "@/components/back-link";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UserCheck } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { errMsg } from "@/modules/crm/use-crm-me";
import type { LeadDetail } from "./schema";

type Form = { name: string; email: string; pinCode: string; altMobile: string; city: string; state: string; address: string };

// Same rules the server applies — shown as you type, enforced there.
function errorsOf(f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {};
  if (!f.name.trim()) e.name = "Name is required";
  if (!f.email.trim()) e.email = "Email is required";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Enter a valid email";
  if (!/^\d{6}$/.test(f.pinCode.trim())) e.pinCode = "Enter the 6-digit PIN code";
  if (f.altMobile.trim() && f.altMobile.replace(/\D/g, "").slice(-10).length !== 10) e.altMobile = "Alternate mobile must be 10 digits";
  return e;
}

/** Full page: confirm the person's details and make this lead a customer. */
export function ConvertLeadForm({ leadId }: { leadId: string }) {
  const router = useRouter();
  const backHref = `/crm/leads/${leadId}`;
  const [lead, setLead] = useState<LeadDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Form>({ name: "", email: "", pinCode: "", altMobile: "", city: "", state: "", address: "" });
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get<LeadDetail>(`/crm/leads/${leadId}`)
      .then(({ data }) => {
        setLead(data);
        const c = data.customer;
        setForm({
          name: c.name, email: c.email ?? "", pinCode: c.pinCode ?? "", altMobile: c.altMobile ?? "",
          city: c.city ?? "", state: c.state ?? "", address: c.address ?? "",
        });
      })
      .catch((e) => setError(errMsg(e, "Lead not found")));
  }, [leadId]);

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!lead) return <Skeleton className="h-64 w-full" />;

  if (lead.customer.convertedAt)
    return (
      <div className="max-w-3xl space-y-4">
        <BackLink fallbackHref={backHref} fallbackLabel={lead.name} />
        <p className="rounded-lg border p-6 text-sm text-muted-foreground">
          {lead.customer.name} is already a customer ({lead.customer.code}).{" "}
          <Link href={`/crm/customers/${lead.customer.id}`} className="text-primary hover:underline">Open Customer 360</Link>
        </p>
      </div>
    );

  const errs = errorsOf(form);
  const show = (k: keyof Form) => (touched ? errs[k] : undefined);
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const blocked =
    lead.status === "LOST" ? "This lead is marked lost — re-open it before converting."
    : lead.dealerId && lead.acceptanceStatus === "PENDING" ? "The dealership has to accept this lead before it can be converted."
    : null;

  async function convert() {
    setTouched(true);
    if (Object.keys(errs).length) { toast.error("Fill in the highlighted details first."); return; }
    setSaving(true);
    try {
      const { data } = await api.post<{ customerId: string; code: string }>(`/crm/leads/${leadId}/convert`, {
        ...form, altMobile: form.altMobile || null, city: form.city || null, state: form.state || null, address: form.address || null,
      });
      toast.success(`${form.name} is now a customer (${data.code})`);
      router.push(`/crm/customers/${data.customerId}`);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't convert"));
    } finally {
      setSaving(false);
    }
  }

  const field = (k: keyof Form, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-2">
      <Label htmlFor={`cv-${k}`}>{label}</Label>
      <Input id={`cv-${k}`} value={form[k]} onChange={set(k)} aria-invalid={!!show(k)} {...props} />
      {show(k) && <p className="text-xs text-destructive">{show(k)}</p>}
    </div>
  );

  return (
    <div className="max-w-3xl space-y-4">
      <BackLink fallbackHref={backHref} fallbackLabel={lead.name} />
      {blocked && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">{blocked}</p>}
      <Card>
        <CardContent className="space-y-5">
          <div>
            <p className="text-sm font-semibold">{lead.name} · {lead.customer.mobile}{lead.interestedModel ? ` · ${lead.interestedModel}` : ""}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Check the details with the customer. Name, email and PIN code are needed for booking, delivery and warranty.
              Once converted they are listed under Customers.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">{field("name", "Full name *")}</div>
            {field("email", "Email *", { type: "email", inputMode: "email" })}
            {field("pinCode", "PIN code *", { inputMode: "numeric", maxLength: 6 })}
            {field("altMobile", "Alternate mobile", { inputMode: "tel" })}
            {field("city", "City")}
            {field("state", "State")}
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="cv-address">Address</Label>
              <Textarea id="cv-address" rows={2} value={form.address} onChange={set("address")} />
            </div>
          </div>
        </CardContent>
      </Card>
      <div className="flex justify-end gap-2">
        <Button asChild variant="outline"><Link href={backHref}>Cancel</Link></Button>
        <Button disabled={saving || !!blocked} onClick={convert}>
          <UserCheck className="size-4" /> {saving ? "Converting…" : "Convert to customer"}
        </Button>
      </div>
    </div>
  );
}
