"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg, useCrmMe } from "@/modules/crm/use-crm-me";
import {
  COMPLAINT_CATEGORIES, COMPLAINT_CATEGORY_LABELS, COMPLAINT_CHANNELS, COMPLAINT_CHANNEL_LABELS,
  COMPLAINT_PRIORITIES, COMPLAINT_PRIORITY_LABELS, SLA_HOURS,
} from "@/lib/complaint-rules";
import type { Customer360 } from "@/modules/crm/engagement/schema";

type Opt = { value: string; label: string };

function F({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ComplaintForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const { data: me } = useCrmMe();
  const [customers, setCustomers] = useState<Opt[]>([]);
  const [search, setSearch] = useState("");
  const [loaded, setLoaded] = useState<Customer360 | null>(null);
  const [assignees, setAssignees] = useState<Opt[]>([]);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({
    customerId: sp.get("customerId") ?? "", category: "PRODUCT", channel: "CALL", priority: "MEDIUM",
    subject: "", description: "", vehicleId: "", bookingId: sp.get("bookingId") ?? "", assignedToId: "",
  });

  // Customer search (scoped server-side).
  useEffect(() => {
    const t = setTimeout(() => {
      api
        .get<{ rows: { id: string; name: string; mobile: string; code: string }[] }>(`/crm/customers?limit=50${search ? `&search=${encodeURIComponent(search)}` : ""}`)
        .then(({ data }) => setCustomers(data.rows.map((c) => ({ value: c.id, label: `${c.name} · ${c.mobile} · ${c.code}` }))))
        .catch(() => setCustomers([]));
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  // The chosen customer's vehicles & bookings.
  useEffect(() => {
    if (!f.customerId) return;
    api.get<Customer360>(`/crm/customers/${f.customerId}`).then(({ data }) => setLoaded(data)).catch(() => setLoaded(null));
  }, [f.customerId]);

  useEffect(() => {
    if (!me?.canAssignSalesperson || !me.dealerId) return;
    api.get<{ id: string; name: string }[]>(`/crm/salespeople`).then(({ data }) => setAssignees(data.map((u) => ({ value: u.id, label: u.name }))));
  }, [me]);

  // Only trust the loaded 360 while it is for the currently picked customer.
  const cust = f.customerId && loaded?.customer.id === f.customerId ? loaded : null;
  const custOptions = cust && !customers.some((c) => c.value === cust.customer.id)
    ? [{ value: cust.customer.id, label: `${cust.customer.name} · ${cust.customer.mobile} · ${cust.customer.code}` }, ...customers]
    : customers;

  async function submit() {
    setSaving(true);
    try {
      const { data } = await api.post<{ id: string; name: string }>("/crm/complaints", {
        ...f, vehicleId: f.vehicleId || null, bookingId: f.bookingId || null, assignedToId: f.assignedToId || null,
        description: f.description || null,
      });
      toast.success(`Complaint ${data.name} registered`);
      router.push(`/crm/complaints/${data.id}`);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't register the complaint"));
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-sm">Customer &amp; vehicle</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <F label="Customer" hint="Search by name or mobile.">
            <Combobox
              options={custOptions}
              value={f.customerId}
              onChange={(v) => setF({ ...f, customerId: v, vehicleId: "", bookingId: "" })}
              onQueryChange={setSearch}
              placeholder="Pick the customer…"
              searchPlaceholder="Name or mobile…"
            />
          </F>
          <F label="Vehicle (optional)">
            <Select value={f.vehicleId || "none"} onValueChange={(v) => setF({ ...f, vehicleId: v === "none" ? "" : v })} disabled={!cust}>
              <SelectTrigger className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not about a specific vehicle</SelectItem>
                {cust?.vehicles.filter((v) => v.id).map((v) => <SelectItem key={v.id!} value={v.id!}>{v.vin} · {v.model}</SelectItem>)}
              </SelectContent>
            </Select>
          </F>
          <F label="Booking (optional)">
            <Select value={f.bookingId || "none"} onValueChange={(v) => setF({ ...f, bookingId: v === "none" ? "" : v })} disabled={!cust}>
              <SelectTrigger className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not about a booking</SelectItem>
                {cust?.bookings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name} · {b.model}</SelectItem>)}
              </SelectContent>
            </Select>
          </F>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Complaint</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <F label="Category">
            <Select value={f.category} onValueChange={(v) => setF({ ...f, category: v })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{COMPLAINT_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{COMPLAINT_CATEGORY_LABELS[c]}</SelectItem>)}</SelectContent>
            </Select>
          </F>
          <F label="Priority" hint={`Resolve within ${SLA_HOURS[f.priority]} hours.`}>
            <Select value={f.priority} onValueChange={(v) => setF({ ...f, priority: v })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{COMPLAINT_PRIORITIES.map((p) => <SelectItem key={p} value={p}>{COMPLAINT_PRIORITY_LABELS[p]}</SelectItem>)}</SelectContent>
            </Select>
          </F>
          <F label="Raised via">
            <Select value={f.channel} onValueChange={(v) => setF({ ...f, channel: v })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{COMPLAINT_CHANNELS.map((c) => <SelectItem key={c} value={c}>{COMPLAINT_CHANNEL_LABELS[c]}</SelectItem>)}</SelectContent>
            </Select>
          </F>
          <div className="sm:col-span-3">
            <F label="Subject" htmlFor="c-sub">
              <Input id="c-sub" value={f.subject} placeholder="e.g. Charging port not working" onChange={(e) => setF({ ...f, subject: e.target.value })} />
            </F>
          </div>
          <div className="sm:col-span-3">
            <F label="Details" htmlFor="c-desc">
              <Textarea id="c-desc" rows={4} value={f.description} placeholder="What happened, since when, what the customer expects…" onChange={(e) => setF({ ...f, description: e.target.value })} />
            </F>
          </div>
          {assignees.length > 0 && (
            <F label="Assign to (optional)">
              <Combobox options={assignees} value={f.assignedToId} onChange={(v) => setF({ ...f, assignedToId: v })} placeholder="Owner…" searchPlaceholder="Search…" />
            </F>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>Cancel</Button>
        <Button disabled={saving || !f.customerId || f.subject.trim().length < 3} onClick={submit}>
          {saving ? "Registering…" : "Register complaint"}
        </Button>
      </div>
    </div>
  );
}
