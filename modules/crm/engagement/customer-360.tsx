"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Users, Car, ClipboardList, Bell, ArrowLeft, Pencil } from "lucide-react";
import { fmtDateTime, fmtMoney } from "@/lib/format";
import { BK_STATUS_LABELS, QT_STATUS_LABELS } from "@/modules/crm/sales/schema";
import { STATUS_LABELS } from "@/modules/crm/leads/schema";
import { errMsg } from "@/modules/crm/use-crm-me";
import { TD_STATUS_LABELS, type Customer360 } from "./schema";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-[11px] text-muted-foreground">{label}</p><p className="text-sm font-medium">{value ?? "—"}</p></div>;
}

export function Customer360View({ customerId }: { customerId: string }) {
  const [d, setD] = useState<Customer360 | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", altMobile: "", city: "", state: "", pinCode: "" });
  useEffect(() => {
    api.get<Customer360>(`/crm/customers/${customerId}`).then(({ data }) => setD(data)).catch((e) => setError(errMsg(e, "Customer not found")));
  }, [customerId]);

  function openEdit() {
    if (!d) return;
    const c = d.customer;
    setForm({
      name: c.name, email: c.email ?? "", altMobile: c.altMobile ?? "",
      city: c.city ?? "", state: c.state ?? "", pinCode: c.pinCode ?? "",
    });
    setEditOpen(true);
  }
  async function saveEdit() {
    setSaving(true);
    try {
      const { data } = await api.patch<Customer360>(`/crm/customers/${customerId}`, form);
      setD(data);
      setEditOpen(false);
      toast.success("Customer updated");
    } catch (e) {
      toast.error(errMsg(e, "Update failed"));
    } finally {
      setSaving(false);
    }
  }
  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!d) return <Skeleton className="h-64 w-full" />;

  const kpis: StatItem[] = [
    { label: "Leads", value: d.counts.leads, icon: Users, color: "blue" },
    { label: "Test drives", value: d.counts.testDrives, icon: Car, color: "violet" },
    { label: "Bookings", value: d.counts.bookings, icon: ClipboardList, color: "teal", sub: `${d.counts.vehicles} vehicle${d.counts.vehicles === 1 ? "" : "s"} delivered` },
    { label: "Open follow-ups", value: d.counts.openFollowUps, icon: Bell, tone: d.counts.openFollowUps > 0 ? "warning" : "default" },
  ];

  return (
    <div className="space-y-4">
      <Link
        href="/crm/customers"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> Customers
      </Link>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-sm">{d.customer.name} · {d.customer.code}</CardTitle>
          <Button size="sm" variant="outline" onClick={openEdit}>
            <Pencil className="size-4" /> Edit
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Mobile" value={d.customer.mobile} />
          {d.customer.altMobile && <Field label="Alternate mobile" value={d.customer.altMobile} />}
          <Field label="Email" value={d.customer.email} />
          <Field label="City / PIN" value={[d.customer.city, d.customer.pinCode].filter(Boolean).join(" · ") || "—"} />
          <Field label="Acquisition source" value={d.customer.source} />
          <Field label="Since" value={fmtDateTime(d.customer.createdAt)} />
          <Field
            label="Communication consent"
            value={
              <span className="flex items-center gap-2">
                {d.customer.consent ? "Yes — WhatsApp / SMS / email" : "Not given"}
                <button
                  type="button"
                  className="text-xs font-normal text-primary hover:underline"
                  onClick={() =>
                    api
                      .patch<Customer360>(`/crm/customers/${customerId}`, { consent: !d.customer.consent })
                      .then(({ data }) => setD(data))
                      .catch((e) => setError(errMsg(e)))
                  }
                >
                  {d.customer.consent ? "Withdraw" : "Record consent"}
                </button>
              </span>
            }
          />
        </CardContent>
      </Card>

      <StatCards items={kpis} count={4} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm">Leads</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y text-sm">
              {d.leads.map((l) => (
                <li key={l.id} className="flex items-center justify-between px-4 py-2">
                  <Link href={`/crm/leads/${l.id}`} className="font-mono text-xs text-primary hover:underline">{l.name}</Link>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    {l.source} · {l.dealer ?? "Unassigned"}{l.salesperson ? ` · ${l.salesperson}` : ""}
                    <Badge variant="outline" className="text-[10px]">{STATUS_LABELS[l.status as keyof typeof STATUS_LABELS] ?? l.status}</Badge>
                  </span>
                </li>
              ))}
              {d.leads.length === 0 && <li className="px-4 py-3 text-muted-foreground">No leads.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Test drives</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y text-sm">
              {d.testDrives.map((t) => (
                <li key={t.id} className="flex items-center justify-between px-4 py-2">
                  <span>{t.model}<span className="block text-[11px] text-muted-foreground">{fmtDateTime(t.scheduledAt)}</span></span>
                  <Badge variant="outline" className="text-[10px]">{TD_STATUS_LABELS[t.status] ?? t.status}</Badge>
                </li>
              ))}
              {d.testDrives.length === 0 && <li className="px-4 py-3 text-muted-foreground">No test drives.</li>}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-sm">Quotations</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y text-sm">
              {d.quotations.map((q) => (
                <li key={q.id} className="flex items-center justify-between px-4 py-2">
                  <span><span className="font-mono text-xs">{q.name}</span> · {q.model}<span className="block text-[11px] text-muted-foreground">{fmtMoney(q.total)}</span></span>
                  <Badge variant="outline" className="text-[10px]">{QT_STATUS_LABELS[q.status] ?? q.status}</Badge>
                </li>
              ))}
              {d.quotations.length === 0 && <li className="px-4 py-3 text-muted-foreground">No quotations.</li>}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Bookings</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y text-sm">
              {d.bookings.map((b) => (
                <li key={b.id} className="flex items-center justify-between px-4 py-2">
                  <span><Link href={`/crm/bookings/${b.id}`} className="font-mono text-xs text-primary hover:underline">{b.name}</Link> · {b.model}<span className="block text-[11px] text-muted-foreground">{b.dealer ?? "—"}{b.paymentStatus ? ` · ${b.paymentStatus}` : ""}</span></span>
                  <Badge variant="outline" className="text-[10px]">{BK_STATUS_LABELS[b.status] ?? b.status}</Badge>
                </li>
              ))}
              {d.bookings.length === 0 && <li className="px-4 py-3 text-muted-foreground">No bookings.</li>}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Vehicles owned</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y text-sm">
              {d.vehicles.map((v) => (
                <li key={v.vin} className="px-4 py-2">
                  <span className="font-mono text-xs">{v.vin}</span> · {v.model}
                  <span className="block text-[11px] text-muted-foreground">{v.deliveredAt ? `Delivered ${fmtDateTime(v.deliveredAt)}` : "Allocated, not delivered"}{v.dealer ? ` · ${v.dealer}` : ""}</span>
                </li>
              ))}
              {d.vehicles.length === 0 && <li className="px-4 py-3 text-muted-foreground">No vehicles yet.</li>}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Timeline</CardTitle></CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y text-sm">
            {d.timeline.map((e, i) => (
              <li key={i} className="flex items-start justify-between gap-3 px-4 py-2">
                <span><Badge variant="outline" className="mr-2 text-[10px]">{e.kind}</Badge>{e.text}</span>
                <span className="shrink-0 text-right text-xs text-muted-foreground">{fmtDateTime(e.at)}{e.by && <span className="block">{e.by}</span>}</span>
              </li>
            ))}
            {d.timeline.length === 0 && <li className="px-4 py-3 text-muted-foreground">No activity yet.</li>}
          </ul>
        </CardContent>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit customer</DialogTitle>
            <DialogDescription>
              Fix the customer&apos;s details. Mobile is the identity key — change
              it via the duplicates / merge flow, not here.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="c-name">Name</Label>
              <Input id="c-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-email">Email</Label>
              <Input id="c-email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-alt">Alternate mobile</Label>
              <Input id="c-alt" value={form.altMobile} onChange={(e) => setForm((f) => ({ ...f, altMobile: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-city">City</Label>
              <Input id="c-city" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-state">State</Label>
              <Input id="c-state" value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-pin">PIN code</Label>
              <Input id="c-pin" value={form.pinCode} onChange={(e) => setForm((f) => ({ ...f, pinCode: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button disabled={saving || !form.name.trim()} onClick={saveEdit}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
