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
import { Car, ArrowLeft, Pencil, Wrench, ShieldCheck, MessageSquareWarning, IndianRupee, Plus, FileText } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { COMPLAINT_PRIORITY_LABELS, COMPLAINT_STATUS_LABELS } from "@/lib/complaint-rules";
import { BOOKING_DOC_LABELS } from "@/lib/booking-pipeline";
import { PRIORITY_TONE, STATUS_TONE } from "@/modules/crm/complaints/complaints-view";
import { InitialsAvatar } from "@/modules/crm/ui";
import { VehicleThumb } from "@/components/vehicle-art";
import { fmtDateTime, fmtMoney } from "@/lib/format";
import { BK_STATUS_LABELS, QT_STATUS_LABELS } from "@/modules/crm/sales/schema";
import { STATUS_LABELS } from "@/modules/crm/leads/schema";
import { errMsg } from "@/modules/crm/use-crm-me";
import { TD_STATUS_LABELS, type Customer360 } from "./schema";

const CHANNEL_LABEL: Record<string, string> = { WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "Email", CALL: "Phone call" };

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-[11px] text-muted-foreground">{label}</p><p className="text-sm font-medium">{value ?? "—"}</p></div>;
}

export function Customer360View({ customerId }: { customerId: string }) {
  const [d, setD] = useState<Customer360 | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", altMobile: "", city: "", state: "", pinCode: "", preferredChannel: "", preferredContactTime: "" });
  useEffect(() => {
    api.get<Customer360>(`/crm/customers/${customerId}`).then(({ data }) => setD(data)).catch((e) => setError(errMsg(e, "Customer not found")));
  }, [customerId]);

  function openEdit() {
    if (!d) return;
    const c = d.customer;
    setForm({
      name: c.name, email: c.email ?? "", altMobile: c.altMobile ?? "",
      city: c.city ?? "", state: c.state ?? "", pinCode: c.pinCode ?? "",
      preferredChannel: c.preferredChannel ?? "", preferredContactTime: c.preferredContactTime ?? "",
    });
    setEditOpen(true);
  }
  async function saveEdit() {
    setSaving(true);
    try {
      const { data } = await api.patch<Customer360>(`/crm/customers/${customerId}`, { ...form, preferredChannel: form.preferredChannel || null });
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
    { label: "Vehicles owned", value: d.counts.vehicles, icon: Car, color: "blue", sub: `${d.counts.bookings} booking${d.counts.bookings === 1 ? "" : "s"} · ${d.counts.openFollowUps} open follow-up${d.counts.openFollowUps === 1 ? "" : "s"}` },
    { label: "Service visits", value: d.counts.serviceVisits, icon: Wrench, color: "violet" },
    { label: "Warranty claims", value: d.counts.warrantyClaims, icon: ShieldCheck, color: "teal" },
    { label: "Open complaints", value: d.counts.openComplaints, icon: MessageSquareWarning, tone: d.counts.openComplaints > 0 ? "warning" : "default" },
    { label: "Total spent", value: fmtMoney(d.summary.totalSpent), icon: IndianRupee, color: "green", sub: "Vehicles + service" },
  ];
  const date = (v: string | null) => (v ? fmtDateTime(v).split(",")[0] : "—");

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
          <div className="flex items-center gap-3">
            <InitialsAvatar name={d.customer.name} className="size-12 text-sm" />
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                {d.customer.name}
                <Badge variant="outline" className={d.counts.vehicles > 0 ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-blue-200 bg-blue-50 text-blue-700"}>
                  {d.counts.vehicles > 0 ? "Customer" : "Prospect"}
                </Badge>
              </CardTitle>
              <p className="text-xs text-muted-foreground">{d.customer.code} · {d.customer.mobile}{d.customer.city ? ` · ${d.customer.city}` : ""}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href={`/crm/complaints/new?customerId=${customerId}`}><Plus className="size-4" /> Complaint</Link>
            </Button>
            <Button size="sm" variant="outline" onClick={openEdit}>
              <Pencil className="size-4" /> Edit
            </Button>
          </div>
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

      <StatCards items={kpis} count={5} className="lg:grid-cols-5" />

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

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm">Vehicles owned</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y text-sm">
              {d.vehicles.map((v) => (
                <li key={v.vin} className="flex items-center gap-3 px-4 py-2">
                  <VehicleThumb model={v.model} className="size-12" />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{v.model}</span>
                    <span className="block font-mono text-[11px] text-muted-foreground">VIN {v.vin}</span>
                    <span className="block text-[11px] text-muted-foreground">{v.deliveredAt ? `Delivered ${date(v.deliveredAt)}` : "Allocated, not delivered"}{v.dealer ? ` · ${v.dealer}` : ""}</span>
                  </span>
                  <Badge variant="outline" className={v.deliveredAt ? "border-emerald-200 bg-emerald-50 text-emerald-700" : ""}>{v.deliveredAt ? "Active" : "On order"}</Badge>
                </li>
              ))}
              {d.vehicles.length === 0 && <li className="px-4 py-3 text-muted-foreground">No vehicles yet.</li>}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Customer summary</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Preferred dealer" value={d.summary.preferredDealer} />
            <Field label="Preferred channel" value={d.customer.preferredChannel ? CHANNEL_LABEL[d.customer.preferredChannel] : "—"} />
            <Field label="Preferred contact time" value={d.customer.preferredContactTime} />
            <Field label="Total interactions" value={d.summary.totalInteractions} />
            <Field label="Last purchase" value={date(d.summary.lastPurchaseAt)} />
            <Field label="Last service" value={date(d.summary.lastServiceAt)} />
            <Field label="Next service due" value={date(d.summary.nextServiceDue)} />
            <Field label="Vehicle / service value" value={`${fmtMoney(d.summary.purchaseValue)} / ${fmtMoney(d.summary.serviceSpend)}`} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="pt-4">
          <Tabs defaultValue="service">
            <TabsList className="flex-wrap">
              <TabsTrigger value="service">Service history</TabsTrigger>
              <TabsTrigger value="warranty">Warranty claims</TabsTrigger>
              <TabsTrigger value="complaints">Complaints</TabsTrigger>
              <TabsTrigger value="purchase">Purchase &amp; finance</TabsTrigger>
              <TabsTrigger value="comms">Communication log</TabsTrigger>
              <TabsTrigger value="docs">Documents</TabsTrigger>
            </TabsList>

            <TabsContent value="service">
              <SimpleTable
                empty="No service visits yet."
                head={["Job card", "Vehicle", "Date", "Km", "Amount", "Status"]}
                rows={d.service.map((j) => [j.name, j.vin, date(j.date), j.odometer ?? "—", fmtMoney(j.total), <Badge key="s" variant="outline" className="text-[10px]">{j.status}</Badge>])}
              />
            </TabsContent>
            <TabsContent value="warranty">
              <SimpleTable
                empty="No warranty claims."
                head={["Claim", "Vehicle", "Issue", "Claimed on", "Amount", "Status"]}
                rows={d.warrantyClaims.map((w) => [w.name, w.vin, w.issue ?? "—", date(w.createdAt), fmtMoney(w.amount), <Badge key="s" variant="outline" className="text-[10px]">{w.status}</Badge>])}
              />
            </TabsContent>
            <TabsContent value="complaints">
              <SimpleTable
                empty="No complaints."
                head={["Complaint", "Issue", "Dealer", "Raised", "Priority", "Status"]}
                rows={d.complaints.map((x) => [
                  <Link key="n" href={`/crm/complaints/${x.id}`} className="font-mono text-xs text-primary hover:underline">{x.name}</Link>,
                  x.subject, x.dealer ?? "Central", date(x.createdAt),
                  <Badge key="p" variant="outline" className={PRIORITY_TONE[x.priority]}>{COMPLAINT_PRIORITY_LABELS[x.priority]}</Badge>,
                  <Badge key="s" variant="outline" className={STATUS_TONE[x.status]}>{COMPLAINT_STATUS_LABELS[x.status]}</Badge>,
                ])}
              />
            </TabsContent>
            <TabsContent value="purchase">
              <SimpleTable
                empty="No quotations or bookings."
                head={["Document", "Vehicle", "Dealer / payment", "Amount", "Status"]}
                rows={[
                  ...d.bookings.map((b) => [
                    <Link key="n" href={`/crm/bookings/${b.id}`} className="font-mono text-xs text-primary hover:underline">{b.name}</Link>,
                    b.model, `${b.dealer ?? "—"}${b.paymentStatus ? ` · ${b.paymentStatus}` : ""}`, "—",
                    <Badge key="s" variant="outline" className="text-[10px]">{BK_STATUS_LABELS[b.status] ?? b.status}</Badge>,
                  ]),
                  ...d.quotations.map((q) => [
                    <span key="n" className="font-mono text-xs">{q.name}</span>, q.model, "Quotation", fmtMoney(q.total),
                    <Badge key="s" variant="outline" className="text-[10px]">{QT_STATUS_LABELS[q.status] ?? q.status}</Badge>,
                  ]),
                ]}
              />
            </TabsContent>
            <TabsContent value="comms">
              <SimpleTable
                empty="No messages yet."
                head={["When", "Channel", "Message", "By", "Status"]}
                rows={d.communications.map((m) => [fmtDateTime(m.at), m.channel, <span key="b" className="line-clamp-2">{m.body}</span>, m.sentBy ?? "—", <Badge key="s" variant="outline" className="text-[10px]">{m.status}</Badge>])}
              />
            </TabsContent>
            <TabsContent value="docs">
              <SimpleTable
                empty="No documents."
                head={["Document", "Type", "Booking", "Added"]}
                rows={d.documents.map((x) => [
                  <a key="n" href={x.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><FileText className="size-3.5" />{x.name}</a>,
                  BOOKING_DOC_LABELS[x.type] ?? x.type, x.booking, date(x.createdAt),
                ])}
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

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
            <div className="space-y-2">
              <Label htmlFor="c-pct">Preferred contact time</Label>
              <Input id="c-pct" placeholder="e.g. 10 AM – 12 PM" value={form.preferredContactTime} onChange={(e) => setForm((f) => ({ ...f, preferredContactTime: e.target.value }))} />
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

function SimpleTable({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">{head.map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b last:border-0">{r.map((c, j) => <td key={j} className="p-2 align-top">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
