"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarCheck, ClipboardList, Handshake, MessageCircleQuestion, Truck, Wrench } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg, useCrmMe } from "@/modules/crm/use-crm-me";
import {
  COMPLAINT_CATEGORY_LABELS, COMPLAINT_CHANNELS, COMPLAINT_CHANNEL_LABELS, COMPLAINT_PRIORITIES, COMPLAINT_PRIORITY_LABELS,
  FIRST_RESPONSE_HOURS, SLA_HOURS, STAGE_CATEGORIES, TICKET_STAGES, TICKET_STAGE_LABELS, TICKET_TYPES, TICKET_TYPE_LABELS,
  type TicketStage,
} from "@/lib/complaint-rules";
import { TicketAttachments } from "./ticket-attachments";
import type { Attachment, TicketContext } from "./schema";

type Opt = { value: string; label: string };

const STAGE_ICON: Record<TicketStage, React.ElementType> = {
  PRE_SALE: Handshake, BOOKING: ClipboardList, DELIVERY: Truck, POST_DELIVERY: CalendarCheck, SERVICE: Wrench,
};
const STAGE_HINT: Record<TicketStage, string> = {
  PRE_SALE: "Enquiry or test drive, nothing booked yet",
  BOOKING: "Booked — payment, loan, documents, waiting for the vehicle",
  DELIVERY: "At handover — condition, papers, accessories",
  POST_DELIVERY: "Using the vehicle — battery, charging, app, warranty",
  SERVICE: "About a service visit or repair",
};

function F({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Step({ n, title, children, done }: { n: number; title: string; children: React.ReactNode; done?: boolean }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-3 space-y-0">
        <span className={cn("flex size-7 items-center justify-center rounded-full text-sm font-bold", done ? "bg-emerald-600 text-white" : "bg-primary text-primary-foreground")}>{n}</span>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const isStage = (x: string | null): x is TicketStage => !!x && (TICKET_STAGES as readonly string[]).includes(x);

export function ComplaintForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const { data: me } = useCrmMe();
  const [customers, setCustomers] = useState<Opt[]>([]);
  const [search, setSearch] = useState("");
  const [ctx, setCtx] = useState<{ customerId: string; data: TicketContext } | null>(null);
  const [assignees, setAssignees] = useState<Opt[]>([]);
  const [saving, setSaving] = useState(false);
  const presetStage = sp.get("stage");
  const [stageTouched, setStageTouched] = useState(isStage(presetStage));
  const [f, setF] = useState({
    customerId: sp.get("customerId") ?? "",
    ticketType: "COMPLAINT",
    stage: (isStage(presetStage) ? presetStage : "") as TicketStage | "",
    category: "",
    channel: "CALL", priority: "MEDIUM", subject: "", description: "",
    bookingId: sp.get("bookingId") ?? "", vehicleId: sp.get("vehicleId") ?? "", jobCardId: sp.get("jobCardId") ?? "",
    assignedToId: "",
  });
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  // Customer search (scoped server-side).
  useEffect(() => {
    const t = setTimeout(() => {
      api
        .get<{ rows: { id: string; name: string; mobile: string; code: string }[] }>(`/crm/customers?limit=50${search ? `&q=${encodeURIComponent(search)}` : ""}`)
        .then(({ data }) => setCustomers(data.rows.map((c) => ({ value: c.id, label: `${c.name} · ${c.mobile} · ${c.code}` }))))
        .catch(() => setCustomers([]));
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  // The chosen customer's bookings / vehicles / service visits + suggested stage.
  useEffect(() => {
    if (!f.customerId) return;
    const id = f.customerId;
    api.get<TicketContext>(`/crm/complaints/context?customerId=${id}`).then(({ data }) => setCtx({ customerId: id, data })).catch(() => setCtx(null));
  }, [f.customerId]);

  useEffect(() => {
    if (!me?.canAssignSalesperson || !me.dealerId) return;
    api.get<{ id: string; name: string }[]>(`/crm/salespeople`).then(({ data }) => setAssignees(data.map((u) => ({ value: u.id, label: u.name }))));
  }, [me]);

  // Only trust the context while it is for the currently picked customer.
  const c = ctx && ctx.customerId === f.customerId ? ctx.data : null;
  // Stage: what the user picked, else what the linked booking says, else the customer's journey.
  const linkedBooking = c?.bookings.find((b) => b.id === f.bookingId);
  const stage: TicketStage | "" =
    stageTouched && f.stage ? f.stage
      : f.jobCardId ? "SERVICE"
        : linkedBooking ? (linkedBooking.stage as TicketStage)
          : f.vehicleId ? "POST_DELIVERY"
            : (c?.suggestedStage as TicketStage | undefined) ?? "";
  const categories = stage ? STAGE_CATEGORIES[stage] : [];
  const category = categories.includes(f.category) ? f.category : categories[0] ?? "";

  const custOptions = customers;

  function pickStage(st: TicketStage) {
    setStageTouched(true);
    // Drop links that don't belong to the new stage.
    setF({
      ...f, stage: st,
      bookingId: st === "BOOKING" || st === "DELIVERY" ? f.bookingId : "",
      vehicleId: st === "POST_DELIVERY" || st === "SERVICE" ? f.vehicleId : "",
      jobCardId: st === "SERVICE" ? f.jobCardId : "",
    });
  }

  async function submit() {
    setSaving(true);
    try {
      const { data } = await api.post<{ id: string; name: string }>("/crm/complaints", {
        customerId: f.customerId, ticketType: f.ticketType, stage: stage || null, category, channel: f.channel,
        priority: f.priority, subject: f.subject, description: f.description || null,
        bookingId: f.bookingId || null, vehicleId: f.vehicleId || null, jobCardId: f.jobCardId || null,
        assignedToId: f.assignedToId || null, attachments,
      });
      toast.success(`Ticket ${data.name} raised`);
      router.push(`/crm/complaints/${data.id}`);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't raise the ticket"));
      setSaving(false);
    }
  }

  const ready = !!f.customerId && !!stage && !!category && f.subject.trim().length >= 3;

  return (
    <div className="space-y-4 pb-20">
      <Step n={1} title="Customer" done={!!c}>
        <div className="grid gap-4 lg:grid-cols-2">
          <F label="Customer" hint="Search by name or mobile number.">
            <Combobox
              options={custOptions}
              value={f.customerId}
              onChange={(v) => { setStageTouched(false); setF({ ...f, customerId: v, stage: "", vehicleId: "", bookingId: "", jobCardId: "" }); }}
              onQueryChange={setSearch}
              placeholder="Pick the customer…"
              searchPlaceholder="Name or mobile…"
            />
          </F>
          {c && (
            <div className="space-y-2">
              <Label>Customer so far</Label>
              <p className="flex flex-wrap gap-2 text-sm">
                <span className="rounded-lg border bg-muted/40 px-2.5 py-1">{c.bookings.length} booking{c.bookings.length === 1 ? "" : "s"}</span>
                <span className="rounded-lg border bg-muted/40 px-2.5 py-1">{c.vehicles.length} vehicle{c.vehicles.length === 1 ? "" : "s"} delivered</span>
                <span className="rounded-lg border bg-muted/40 px-2.5 py-1">{c.jobCards.length} service visit{c.jobCards.length === 1 ? "" : "s"}</span>
              </p>
            </div>
          )}
        </div>
      </Step>

      <Step n={2} title="When was it raised, and what is it about?" done={!!stage}>
        {!f.customerId ? (
          <p className="text-sm text-muted-foreground">Pick the customer first.</p>
        ) : (
          <div className="space-y-4">
            <div role="radiogroup" aria-label="Stage" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {TICKET_STAGES.map((st) => {
                const Icon = STAGE_ICON[st];
                const on = stage === st;
                return (
                  <button
                    key={st}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => pickStage(st)}
                    className={cn(
                      "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors",
                      on ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-card hover:bg-muted/60",
                    )}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <Icon className={cn("size-5", on ? "text-primary" : "text-muted-foreground")} />
                      {c?.suggestedStage === st && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Suggested</span>}
                    </span>
                    <span className="text-sm font-semibold">{TICKET_STAGE_LABELS[st]}</span>
                    <span className="text-xs text-muted-foreground">{STAGE_HINT[st]}</span>
                  </button>
                );
              })}
            </div>

            {(stage === "BOOKING" || stage === "DELIVERY") && (
              <F label="Booking" hint={c && c.bookings.length === 0 ? "This customer has no bookings." : undefined}>
                <Select value={f.bookingId || "none"} onValueChange={(v) => setF({ ...f, bookingId: v === "none" ? "" : v })}>
                  <SelectTrigger className="w-full lg:w-1/2"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Not about a specific booking</SelectItem>
                    {c?.bookings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name} · {b.model} · {TICKET_STAGE_LABELS[b.stage]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </F>
            )}
            {(stage === "POST_DELIVERY" || stage === "SERVICE") && (
              <div className="grid gap-4 lg:grid-cols-2">
                <F label="Vehicle" hint={c && c.vehicles.length === 0 ? "No delivered vehicle on record for this customer." : undefined}>
                  <Select value={f.vehicleId || "none"} onValueChange={(v) => setF({ ...f, vehicleId: v === "none" ? "" : v })}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Not about a specific vehicle</SelectItem>
                      {c?.vehicles.map((v) => <SelectItem key={v.id} value={v.id}>{v.model} · {v.vin}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </F>
                {stage === "SERVICE" && (
                  <F label="Service visit (job card)" hint={c && c.jobCards.length === 0 ? "No service visits on record." : undefined}>
                    <Select value={f.jobCardId || "none"} onValueChange={(v) => setF({ ...f, jobCardId: v === "none" ? "" : v })}>
                      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Not about a specific visit</SelectItem>
                        {c?.jobCards.map((j) => <SelectItem key={j.id} value={j.id}>{j.name} · {fmtDateTime(j.date)}{j.vin ? ` · ${j.vin}` : ""}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </F>
                )}
              </div>
            )}
          </div>
        )}
      </Step>

      <Step n={3} title="The issue" done={ready}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <F label="Type">
            <div role="radiogroup" aria-label="Ticket type" className="flex rounded-lg border bg-muted/40 p-0.5">
              {TICKET_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={f.ticketType === t}
                  onClick={() => setF({ ...f, ticketType: t })}
                  className={cn("h-8 flex-1 rounded-md text-sm font-medium transition-colors", f.ticketType === t ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
                >
                  {TICKET_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </F>
          <F label="Category">
            <Select value={category} onValueChange={(v) => setF({ ...f, category: v })} disabled={!stage}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Pick the stage first" /></SelectTrigger>
              <SelectContent>{categories.map((x) => <SelectItem key={x} value={x}>{COMPLAINT_CATEGORY_LABELS[x]}</SelectItem>)}</SelectContent>
            </Select>
          </F>
          <F label="Priority" hint={`Reply within ${FIRST_RESPONSE_HOURS[f.priority]} h · resolve within ${SLA_HOURS[f.priority]} h`}>
            <Select value={f.priority} onValueChange={(v) => setF({ ...f, priority: v })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{COMPLAINT_PRIORITIES.map((p) => <SelectItem key={p} value={p}>{COMPLAINT_PRIORITY_LABELS[p]}</SelectItem>)}</SelectContent>
            </Select>
          </F>
          <F label="Raised via">
            <Select value={f.channel} onValueChange={(v) => setF({ ...f, channel: v })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{COMPLAINT_CHANNELS.map((x) => <SelectItem key={x} value={x}>{COMPLAINT_CHANNEL_LABELS[x]}</SelectItem>)}</SelectContent>
            </Select>
          </F>
          <div className="sm:col-span-2 lg:col-span-4">
            <F label="Subject" htmlFor="t-sub">
              <Input id="t-sub" value={f.subject} placeholder="e.g. Charging port not working" onChange={(e) => setF({ ...f, subject: e.target.value })} />
            </F>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <F label="Details" htmlFor="t-desc">
              <Textarea id="t-desc" rows={4} value={f.description} placeholder="What happened, since when, what the customer expects…" onChange={(e) => setF({ ...f, description: e.target.value })} />
            </F>
          </div>
          <div className="sm:col-span-2">
            <F label="Photos / documents (optional)">
              <TicketAttachments value={attachments} onChange={setAttachments} />
            </F>
          </div>
          {assignees.length > 0 && (
            <div className="sm:col-span-2">
              <F label="Assign to (optional)">
                <Combobox options={assignees} value={f.assignedToId} onChange={(v) => setF({ ...f, assignedToId: v })} placeholder="Owner…" searchPlaceholder="Search…" />
              </F>
            </div>
          )}
        </div>
      </Step>

      {/* Sticky action bar — always reachable on long forms. */}
      <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-between gap-3 rounded-xl border bg-card/95 px-4 py-3 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <MessageCircleQuestion className="size-4" />
          {ready ? "Ready — the customer gets the ticket number by message (if they've given consent)." : "Fill in the customer, stage and subject to raise the ticket."}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.back()}>Cancel</Button>
          <Button disabled={saving || !ready} onClick={submit}>{saving ? "Raising…" : "Raise ticket"}</Button>
        </div>
      </div>
    </div>
  );
}
