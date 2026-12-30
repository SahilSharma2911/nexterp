"use client";

import { BackLink } from "@/components/back-link";
import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api } from "@/lib/axios";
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
import { Car, Pencil, Wrench, ShieldCheck, MessageSquareWarning, IndianRupee, Plus, FileText, UserPlus, UserCheck, ClipboardList, PackageCheck, Mail } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { COMPLAINT_PRIORITY_LABELS, COMPLAINT_STATUS_LABELS } from "@/lib/complaint-rules";
import { BOOKING_DOC_LABELS } from "@/lib/booking-pipeline";
import { PRIORITY_TONE, STATUS_TONE } from "@/modules/crm/complaints/complaints-view";
import { InitialsAvatar, MissingDetailsNotice } from "@/modules/crm/ui";
import { CustomerBookingsPipeline } from "./customer-bookings-pipeline";
import { VehicleThumb } from "@/components/vehicle-art";
import { fmtDateTime, fmtMoney, fmtMoneyShort } from "@/lib/format";
import { BK_STATUS_LABELS, QT_STATUS_LABELS } from "@/modules/crm/sales/schema";
import { STATUS_LABELS } from "@/modules/crm/leads/schema";
import { errMsg } from "@/modules/crm/use-crm-me";
import { TD_STATUS_LABELS, type Customer360 } from "./schema";

const CHANNEL_LABEL: Record<string, string> = { WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "Email", CALL: "Phone call" };

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-[13px] font-semibold">{label}</p><p className="mt-1 text-[13px] text-muted-foreground">{value ?? "—"}</p></div>;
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
    { label: "Vehicles owned", value: d.counts.vehicles, icon: Car, color: "blue", sub: `${d.counts.bookings} booking${d.counts.bookings === 1 ? "" : "s"}` },
    { label: "Service visits", value: d.counts.serviceVisits, icon: Wrench, color: "violet" },
    { label: "Warranty claims", value: d.counts.warrantyClaims, icon: ShieldCheck, color: "teal" },
    { label: "Open tickets", value: d.counts.openComplaints, icon: MessageSquareWarning, tone: d.counts.openComplaints > 0 ? "warning" : "default" },
    { label: "Total spent", value: fmtMoneyShort(d.summary.totalSpent), icon: IndianRupee, color: "green", sub: "Vehicles + service" },
  ];
  const date = (v: string | null) => (v ? fmtDateTime(v).split(",")[0] : "—");

  const hasOpenBooking = d.bookings.some((b) => !["CANCELLED", "COMPLETED"].includes(b.status));

  const consentToggle = (
    <button
      type="button"
      className="text-xs font-medium text-primary hover:underline"
      onClick={() =>
        api
          .patch<Customer360>(`/crm/customers/${customerId}`, { consent: !d.customer.consent })
          .then(({ data }) => setD(data))
          .catch((e) => setError(errMsg(e)))
      }
    >
      {d.customer.consent ? "Withdraw" : "Record consent"}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackLink fallbackHref="/crm/customers" fallbackLabel="Customers" />
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href={`/crm/complaints/new?customerId=${customerId}`}><Plus className="size-4" /> Raise ticket</Link>
          </Button>
          <Button size="sm" variant="outline" onClick={openEdit}>
            <Pencil className="size-4" /> Edit
          </Button>
        </div>
      </div>

      <MissingDetailsNotice
        customer={d.customer}
        action={<Button size="sm" variant="outline" className="bg-card" onClick={openEdit}><Pencil className="size-4" /> Add details</Button>}
      />

      <StatCards items={kpis} count={5} className="lg:grid-cols-5" />

      {/* Profile on the left (stays in view); tabs and the activity log on the right. */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(320px,400px)_1fr]">
        <div className="space-y-7 rounded-xl bg-card ring-1 ring-foreground/12 shadow-xs p-5 lg:sticky lg:top-[88px] lg:max-h-[calc(100vh-104px)] lg:overflow-y-auto lg:p-6 [scrollbar-width:thin]">
          <section>
            <h2 className="mb-5 text-lg font-semibold">Customer detail</h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-5">
              <div className="col-span-2 flex items-center gap-3">
                <InitialsAvatar name={d.customer.name} className="size-12 text-sm" />
                <div className="min-w-0">
                  <p className="truncate font-semibold">{d.customer.name}</p>
                  <p className="text-xs text-muted-foreground">{d.customer.code}</p>
                </div>
              </div>
              <Field label="Mobile number" value={d.customer.mobile} />
              <Field label="Email" value={<span className="break-all">{d.customer.email ?? "—"}</span>} />
              {d.customer.altMobile && <Field label="Alternate mobile" value={d.customer.altMobile} />}
              <Field label="Preferred dealer" value={d.summary.preferredDealer} />
              <Field
                label="Customer status"
                value={
                  <Badge variant="outline" className={d.counts.vehicles > 0 ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-blue-200 bg-blue-50 text-blue-700"}>
                    {d.counts.vehicles > 0 ? "Customer" : "Prospect"}
                  </Badge>
                }
              />
              <Field label="City / PIN" value={[d.customer.city, d.customer.pinCode].filter(Boolean).join(" · ") || "—"} />
              <Field label="State" value={d.customer.state} />
              <Field label="Acquisition source" value={d.customer.source} />
              <Field label="Since" value={date(d.customer.createdAt)} />
              <Field label="Preferred channel" value={d.customer.preferredChannel ? CHANNEL_LABEL[d.customer.preferredChannel] : "—"} />
              <Field label="Contact time" value={d.customer.preferredContactTime} />
              <div className="col-span-2">
                <Field
                  label="Communication consent"
                  value={
                    <span className="flex flex-wrap items-center gap-2">
                      {d.customer.consent ? "Yes — email and WhatsApp updates" : "Not given"}
                      {consentToggle}
                    </span>
                  }
                />
              </div>
            </div>
          </section>

          <section>
            <h2 className="mb-4 border-b pb-3 text-lg font-semibold">Vehicle details</h2>
            <div className="space-y-2.5">
              {d.vehicles.map((v) => (
                <div key={v.vin} className="flex items-center gap-3 rounded-xl border p-3">
                  <VehicleThumb model={v.model} className="size-14" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{v.model}</span>
                    <span className="block truncate font-mono text-xs text-muted-foreground">VIN {v.vin}</span>
                    <span className="block text-xs text-muted-foreground">{v.deliveredAt ? `Delivered ${date(v.deliveredAt)}` : "Allocated, not delivered"}{v.dealer ? ` · ${v.dealer}` : ""}</span>
                  </span>
                  <Badge variant="outline" className={v.deliveredAt ? "border-emerald-200 bg-emerald-50 text-emerald-700" : ""}>{v.deliveredAt ? "Active" : "On order"}</Badge>
                </div>
              ))}
              {d.vehicles.length === 0 && <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">No vehicles yet.</p>}
            </div>
          </section>

        </div>

        <div className="min-w-0 rounded-xl bg-card ring-1 ring-foreground/12 shadow-xs p-5 lg:p-6">
          <section className="mb-6 rounded-xl border bg-muted/30 p-4">
            <h2 className="mb-3 text-base font-semibold">Summary</h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 xl:grid-cols-6">
              <Field label="Total interactions" value={d.summary.totalInteractions} />
              <Field label="Last purchase" value={date(d.summary.lastPurchaseAt)} />
              <Field label="Last service" value={date(d.summary.lastServiceAt)} />
              <Field label="Next service due" value={date(d.summary.nextServiceDue)} />
              <Field label="Vehicle value" value={fmtMoney(d.summary.purchaseValue)} />
              <Field label="Service spend" value={fmtMoney(d.summary.serviceSpend)} />
            </div>
          </section>
          {/* An open booking's steps come first — staff can complete them right here. */}
          <Tabs defaultValue={hasOpenBooking ? "booking" : "activity"}>
            <TabsList className="w-full justify-start">
              {hasOpenBooking && <TabsTrigger value="booking">Booking</TabsTrigger>}
              <TabsTrigger value="activity">Activity</TabsTrigger>
              <TabsTrigger value="leads">Inquiries ({d.leads.length})</TabsTrigger>
              <TabsTrigger value="testdrives">Test drives</TabsTrigger>
              <TabsTrigger value="comms">Messages</TabsTrigger>
              <TabsTrigger value="purchase">Purchase</TabsTrigger>
              <TabsTrigger value="service">Service</TabsTrigger>
              <TabsTrigger value="warranty">Warranty</TabsTrigger>
              <TabsTrigger value="complaints">Tickets</TabsTrigger>
              <TabsTrigger value="docs">Documents</TabsTrigger>
            </TabsList>

            {hasOpenBooking && (
              <TabsContent value="booking" className="pt-2">
                <CustomerBookingsPipeline bookings={d.bookings} />
              </TabsContent>
            )}
            <TabsContent value="activity" className="pt-2">
              <h3 className="mb-5 text-base font-semibold">Activity log</h3>
              <ActivityLog items={d.timeline} />
            </TabsContent>
            <TabsContent value="leads">
              <p className="mb-2 text-xs text-muted-foreground">Each inquiry this customer has made — open one to work it.</p>
              <SimpleTable
                empty="No inquiries."
                head={["Lead", "Source", "Dealer · salesperson", "Status"]}
                rows={d.leads.map((l) => [
                  <Link key="n" href={`/crm/leads/${l.id}`} className="font-mono text-xs text-primary hover:underline">{l.name}</Link>,
                  l.source,
                  `${l.dealer ?? "Unassigned"}${l.salesperson ? ` · ${l.salesperson}` : ""}`,
                  <Badge key="s" variant="outline" className="text-[11px]">{STATUS_LABELS[l.status as keyof typeof STATUS_LABELS] ?? l.status}</Badge>,
                ])}
              />
            </TabsContent>
            <TabsContent value="testdrives">
              <SimpleTable
                empty="No test drives."
                head={["Model", "Scheduled", "Status"]}
                rows={d.testDrives.map((t) => [t.model, fmtDateTime(t.scheduledAt), <Badge key="s" variant="outline" className="text-[11px]">{TD_STATUS_LABELS[t.status] ?? t.status}</Badge>])}
              />
            </TabsContent>
            <TabsContent value="service">
              <SimpleTable
                empty="No service visits yet."
                head={["Job card", "Vehicle", "Date", "Km", "Amount", "Status"]}
                rows={d.service.map((j) => [j.name, j.vin, date(j.date), j.odometer ?? "—", fmtMoney(j.total), <Badge key="s" variant="outline" className="text-[11px]">{j.status}</Badge>])}
              />
            </TabsContent>
            <TabsContent value="warranty">
              <SimpleTable
                empty="No warranty claims."
                head={["Claim", "Vehicle", "Issue", "Claimed on", "Amount", "Status"]}
                rows={d.warrantyClaims.map((w) => [w.name, w.vin, w.issue ?? "—", date(w.createdAt), fmtMoney(w.amount), <Badge key="s" variant="outline" className="text-[11px]">{w.status}</Badge>])}
              />
            </TabsContent>
            <TabsContent value="complaints">
              <SimpleTable
                empty="No support tickets."
                head={["Ticket", "Issue", "Dealer", "Raised", "Priority", "Status"]}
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
                    <Badge key="s" variant="outline" className="text-[11px]">{BK_STATUS_LABELS[b.status] ?? b.status}</Badge>,
                  ]),
                  ...d.quotations.map((q) => [
                    <span key="n" className="font-mono text-xs">{q.name}</span>, q.model, "Quotation", fmtMoney(q.total),
                    <Badge key="s" variant="outline" className="text-[11px]">{QT_STATUS_LABELS[q.status] ?? q.status}</Badge>,
                  ]),
                ]}
              />
            </TabsContent>
            <TabsContent value="comms">
              <SimpleTable
                empty="No messages yet."
                head={["When", "Channel", "Message", "By", "Status"]}
                rows={d.communications.map((m) => [fmtDateTime(m.at), m.channel, <span key="b" className="line-clamp-2">{m.body}</span>, m.sentBy ?? "—", <Badge key="s" variant="outline" className="text-[11px]">{m.status}</Badge>])}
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
        </div>
      </div>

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

// Icon + tint per timeline event.
const KIND_STYLE: Record<string, { icon: React.ElementType; tint: string }> = {
  Inquiry: { icon: UserPlus, tint: "bg-blue-50 text-blue-600 ring-blue-50/60" },
  Assignment: { icon: UserCheck, tint: "bg-indigo-50 text-indigo-600 ring-indigo-50/60" },
  "Test drive": { icon: Car, tint: "bg-violet-50 text-violet-600 ring-violet-50/60" },
  Quotation: { icon: FileText, tint: "bg-amber-50 text-amber-600 ring-amber-50/60" },
  Booking: { icon: ClipboardList, tint: "bg-cyan-50 text-cyan-600 ring-cyan-50/60" },
  Delivery: { icon: PackageCheck, tint: "bg-emerald-50 text-emerald-600 ring-emerald-50/60" },
  Service: { icon: Wrench, tint: "bg-purple-50 text-purple-600 ring-purple-50/60" },
  Ticket: { icon: MessageSquareWarning, tint: "bg-orange-50 text-orange-600 ring-orange-50/60" },
};
const OTHER_KIND = { icon: Mail, tint: "bg-emerald-50 text-emerald-600 ring-emerald-50/60" };

/** Vertical timeline: tinted icon disc, date chip, then what happened. */
function ActivityLog({ items }: { items: Customer360["timeline"] }) {
  if (items.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">No activity yet.</p>;
  return (
    <ol className="space-y-6">
      {items.map((e, i) => {
        const k = KIND_STYLE[e.kind] ?? OTHER_KIND;
        const Icon = k.icon;
        return (
          <li key={i} className="relative flex items-center gap-4">
            {i < items.length - 1 && <span className="absolute top-11 left-[22px] h-6 w-px bg-border" aria-hidden />}
            <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ring-4 ${k.tint}`}>
              <Icon className="size-[18px]" />
            </span>
            <span className="hidden w-24 shrink-0 rounded-md border bg-card px-2 py-1.5 text-center text-[11px] text-muted-foreground tabular-nums sm:block">
              {fmtDateTime(e.at).split(",")[0]}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{e.kind}</span>
              <span className="block text-xs text-muted-foreground">
                {e.text}
                {e.by ? ` · ${e.by}` : ""}
                <span className="sm:hidden"> · {fmtDateTime(e.at)}</span>
              </span>
            </span>
          </li>
        );
      })}
    </ol>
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
