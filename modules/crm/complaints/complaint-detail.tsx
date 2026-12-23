"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock, FileText, PauseCircle, Star, Timer } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox } from "@/components/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { errMsg } from "@/modules/crm/use-crm-me";
import { InitialsAvatar, timeAgo } from "@/modules/crm/ui";
import {
  COMPLAINT_CATEGORY_LABELS, COMPLAINT_CHANNEL_LABELS, COMPLAINT_PRIORITIES, COMPLAINT_PRIORITY_LABELS,
  COMPLAINT_STATUS_LABELS, TICKET_STAGE_LABELS, TICKET_TYPE_LABELS, isLive, isWaiting,
} from "@/lib/complaint-rules";
import { PRIORITY_TONE, STATUS_TONE } from "./complaints-view";
import { TicketAttachments } from "./ticket-attachments";
import type { Attachment, ComplaintDetail } from "./schema";

// Journey shown at the top of a ticket.
const STEPS = [
  { key: "OPEN", label: "Raised" },
  { key: "IN_PROGRESS", label: "Working" },
  { key: "RESOLVED", label: "Resolved" },
  { key: "CLOSED", label: "Closed" },
];
function stepIndex(status: string) {
  if (status === "CLOSED") return 3;
  if (status === "RESOLVED") return 2;
  if (status === "OPEN") return 0;
  return 1; // in progress, waiting, reopened
}

function Prop({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 text-sm">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium">{children ?? "—"}</span>
    </div>
  );
}

type Action = "WAIT_CUSTOMER" | "WAIT_INTERNAL" | "RESOLVE" | "CLOSE" | "REOPEN" | null;

export function ComplaintDetailView({ id }: { id: string }) {
  const [d, setD] = useState<ComplaintDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<Action>(null);
  const [text, setText] = useState("");
  const [rating, setRating] = useState(0);
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);

  useEffect(() => {
    api.get<ComplaintDetail>(`/crm/complaints/${id}`).then(({ data }) => setD(data)).catch((e) => setError(errMsg(e, "Ticket not found")));
  }, [id]);

  async function patch(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    try {
      const { data } = await api.patch<ComplaintDetail>(`/crm/complaints/${id}`, body);
      setD(data); setAction(null); setText(""); setRating(0); toast.success(ok);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }
  async function addNote() {
    setBusy(true);
    try {
      if (files.length) await api.patch<ComplaintDetail>(`/crm/complaints/${id}`, { attachments: files });
      const { data } = note.trim()
        ? await api.post<ComplaintDetail>(`/crm/complaints/${id}/notes`, { body: note })
        : await api.get<ComplaintDetail>(`/crm/complaints/${id}`);
      setD(data); setNote(""); setFiles([]); toast.success("Added to the ticket");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!d) return <Skeleton className="h-96 w-full" />;
  const live = isLive(d.status);
  const waiting = isWaiting(d.status);
  const can = (s: string) => d.nextStatuses.includes(s);
  const step = stepIndex(d.status);

  function submitAction() {
    if (action === "WAIT_CUSTOMER") patch({ status: "WAITING_CUSTOMER", waitingOn: text }, "Waiting on the customer — SLA paused");
    if (action === "WAIT_INTERNAL") patch({ status: "WAITING_INTERNAL", waitingOn: text }, "Waiting on parts / OEM — SLA paused");
    if (action === "RESOLVE") patch({ status: "RESOLVED", resolution: text }, "Ticket resolved");
    if (action === "CLOSE") patch({ status: "CLOSED", rating: rating || null, feedback: text || null }, "Ticket closed");
    if (action === "REOPEN") patch({ status: "REOPENED", reason: text }, "Ticket reopened");
  }
  const ACTION_COPY: Record<Exclude<Action, null>, { title: string; placeholder: string; cta: string; needText: boolean }> = {
    WAIT_CUSTOMER: { title: "What do we need from the customer?", placeholder: "e.g. Photo of the charger label, invoice copy…", cta: "Pause & ask customer", needText: true },
    WAIT_INTERNAL: { title: "What are we waiting for?", placeholder: "e.g. Battery module ordered from OEM, ETA 3 days…", cta: "Pause — waiting on parts / OEM", needText: true },
    RESOLVE: { title: "How was it resolved?", placeholder: "What was done to fix it…", cta: "Mark resolved", needText: true },
    CLOSE: { title: "Customer feedback (optional)", placeholder: "What the customer said…", cta: "Close ticket", needText: false },
    REOPEN: { title: "Why is it being reopened?", placeholder: "The issue is back because…", cta: "Reopen ticket", needText: true },
  };

  return (
    <div className="space-y-4">
      <Link href="/crm/complaints" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Support tickets
      </Link>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]">
        {/* ── Main column ── */}
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-semibold text-primary">{d.name}</span>
                <Badge variant="outline" className={STATUS_TONE[d.status]}>{COMPLAINT_STATUS_LABELS[d.status]}</Badge>
                <Badge variant="outline" className={PRIORITY_TONE[d.priority]}>{COMPLAINT_PRIORITY_LABELS[d.priority]}</Badge>
                <Badge variant="outline">{TICKET_TYPE_LABELS[d.ticketType] ?? d.ticketType}</Badge>
                {d.stage && <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-700">{TICKET_STAGE_LABELS[d.stage]}</Badge>}
                {d.overdue && <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">Past SLA</Badge>}
                {d.firstResponseOverdue && <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">No response yet</Badge>}
              </div>
              <h2 className="text-xl font-bold tracking-tight">{d.subject}</h2>

              {/* progress */}
              <ol className="grid grid-cols-4 gap-2" aria-label="Ticket progress">
                {STEPS.map((s, i) => (
                  <li key={s.key} className="space-y-1.5">
                    <div className={cn("h-1.5 rounded-full", i <= step ? (waiting && i === 1 ? "bg-amber-500" : "bg-primary") : "bg-muted")} />
                    <p className={cn("text-xs font-medium", i <= step ? "text-foreground" : "text-muted-foreground")}>
                      {i === 1 && waiting ? COMPLAINT_STATUS_LABELS[d.status] : s.label}
                    </p>
                  </li>
                ))}
              </ol>

              {waiting && d.waitingOn && (
                <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  <PauseCircle className="mt-0.5 size-4 shrink-0" />
                  <span><b>SLA paused</b> since {fmtDateTime(d.pausedAt!)} — waiting for: {d.waitingOn}</span>
                </p>
              )}
              {d.description && <p className="whitespace-pre-line text-sm leading-relaxed">{d.description}</p>}
              {d.resolution && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                  <p className="font-semibold">Resolution</p>
                  <p>{d.resolution}</p>
                  <p className="mt-1 text-xs text-emerald-700">{d.resolvedBy} · {d.resolvedAt && fmtDateTime(d.resolvedAt)}</p>
                </div>
              )}
              {d.rating != null && (
                <p className="flex items-center gap-1 text-sm">
                  Customer rating:
                  {Array.from({ length: 5 }).map((_, i) => <Star key={i} className={cn("size-4", i < d.rating! ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")} />)}
                  {d.feedback && <span className="ml-2 text-muted-foreground">“{d.feedback}”</span>}
                </p>
              )}
              {d.attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {d.attachments.map((a, i) => (
                    <a key={a.url + i} href={a.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm text-primary hover:bg-muted">
                      <FileText className="size-4" /> {a.name}
                    </a>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Activity</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
                <Label htmlFor="t-note">Add an update</Label>
                <Textarea id="t-note" rows={2} className="bg-card" placeholder="Called the customer, part ordered, technician visit booked…" value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <TicketAttachments value={files} onChange={setFiles} />
                  <Button size="sm" disabled={busy || (!note.trim() && !files.length)} onClick={addNote}>Add to ticket</Button>
                </div>
              </div>
              <ol className="relative space-y-4 border-l pl-5">
                {d.notes.map((n) => (
                  <li key={n.id} className="relative">
                    <span className={cn("absolute top-1.5 -left-[26px] size-2.5 rounded-full ring-4 ring-card", n.kind === "STATUS" ? "bg-primary" : "bg-emerald-500")} />
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm"><span className="font-semibold">{n.by ?? "System"}</span>{n.kind === "STATUS" ? <span className="text-muted-foreground"> · update</span> : null}</p>
                      <span className="text-xs text-muted-foreground" title={fmtDateTime(n.at)}>{timeAgo(n.at)}</span>
                    </div>
                    <p className="text-sm text-foreground/90">{n.body}</p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        {/* ── Side column ── */}
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Next step</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {action ? (
                <div className="space-y-2">
                  <Label htmlFor="t-act">{ACTION_COPY[action].title}</Label>
                  {action === "CLOSE" && (
                    <div className="flex items-center gap-1" role="radiogroup" aria-label="Customer rating">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <button key={i} type="button" role="radio" aria-checked={rating === i + 1} aria-label={`${i + 1} star${i ? "s" : ""}`} onClick={() => setRating(i + 1)} className="rounded p-0.5">
                          <Star className={cn("size-6", i < rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")} />
                        </button>
                      ))}
                      <span className="ml-1 text-xs text-muted-foreground">Customer rating</span>
                    </div>
                  )}
                  <Textarea id="t-act" rows={3} placeholder={ACTION_COPY[action].placeholder} value={text} onChange={(e) => setText(e.target.value)} />
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => { setAction(null); setText(""); setRating(0); }}>Cancel</Button>
                    <Button size="sm" disabled={busy || (ACTION_COPY[action].needText && !text.trim())} onClick={submitAction}>{ACTION_COPY[action].cta}</Button>
                  </div>
                </div>
              ) : (
                <div className="grid gap-2">
                  {(can("IN_PROGRESS") && (d.status === "OPEN" || d.status === "REOPENED" || waiting)) && (
                    <Button disabled={busy} onClick={() => patch({ status: "IN_PROGRESS" }, waiting ? "Back in progress — SLA running" : "Picked up")}>
                      {waiting ? "Resume work" : "Start working"}
                    </Button>
                  )}
                  {can("RESOLVED") && <Button variant={d.status === "OPEN" ? "outline" : "default"} onClick={() => setAction("RESOLVE")}><CheckCircle2 className="size-4" /> Resolve</Button>}
                  {can("WAITING_CUSTOMER") && <Button variant="outline" onClick={() => setAction("WAIT_CUSTOMER")}>Waiting on customer</Button>}
                  {can("WAITING_INTERNAL") && <Button variant="outline" onClick={() => setAction("WAIT_INTERNAL")}>Waiting on parts / OEM</Button>}
                  {can("CLOSED") && (d.canClose
                    ? <Button onClick={() => setAction("CLOSE")}>Close ticket</Button>
                    : <p className="text-xs text-muted-foreground">A dealer owner / manager closes it once the customer confirms the fix.</p>)}
                  {can("REOPENED") && <Button variant="outline" onClick={() => setAction("REOPEN")}>Reopen</Button>}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">SLA</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <Clock className={cn("mt-0.5 size-4 shrink-0", d.firstResponseOverdue ? "text-rose-600" : d.firstResponseAt ? "text-emerald-600" : "text-muted-foreground")} />
                <div>
                  <p className="font-medium">First response</p>
                  <p className="text-muted-foreground">
                    {d.firstResponseAt
                      ? `Responded ${fmtDateTime(d.firstResponseAt)}`
                      : d.firstResponseDueAt ? `Due ${fmtDateTime(d.firstResponseDueAt)}` : "—"}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Timer className={cn("mt-0.5 size-4 shrink-0", d.overdue ? "text-rose-600" : waiting ? "text-amber-600" : live ? "text-primary" : "text-emerald-600")} />
                <div>
                  <p className="font-medium">Resolution</p>
                  <p className={cn(d.overdue ? "font-medium text-rose-600" : "text-muted-foreground")}>
                    {!live ? (d.resolvedAt ? `Resolved ${fmtDateTime(d.resolvedAt)}` : "—")
                      : waiting ? "Paused while waiting"
                        : d.dueAt ? `${d.overdue ? "Was due" : "Due"} ${fmtDateTime(d.dueAt)}` : "—"}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Details</CardTitle></CardHeader>
            <CardContent className="divide-y py-0">
              <Prop label="Customer">
                <Link href={`/crm/customers/${d.customer.id}`} className="inline-flex items-center gap-2 text-primary hover:underline">
                  <InitialsAvatar name={d.customer.name} className="size-6 text-[10px]" />{d.customer.name}
                </Link>
                <span className="block text-xs font-normal text-muted-foreground">{d.customer.mobile}</span>
              </Prop>
              <Prop label="Owner">
                {d.canAssign && live ? (
                  <div className="w-44">
                    <Combobox
                      options={d.assignees.map((u) => ({ value: u.id, label: u.name }))}
                      value={d.assignedTo?.id ?? ""}
                      onChange={(v) => patch({ assignedToId: v || null }, "Owner updated")}
                      placeholder="Pick an owner…"
                      searchPlaceholder="Search…"
                    />
                  </div>
                ) : (d.assignedTo?.name ?? "Unassigned")}
              </Prop>
              <Prop label="Priority">
                {live ? (
                  <Select value={d.priority} onValueChange={(v) => patch({ priority: v }, "Priority updated — SLA reset")}>
                    <SelectTrigger className="w-44" aria-label="Priority"><SelectValue /></SelectTrigger>
                    <SelectContent>{COMPLAINT_PRIORITIES.map((p) => <SelectItem key={p} value={p}>{COMPLAINT_PRIORITY_LABELS[p]}</SelectItem>)}</SelectContent>
                  </Select>
                ) : COMPLAINT_PRIORITY_LABELS[d.priority]}
              </Prop>
              <Prop label="Raised at">{d.stage ? TICKET_STAGE_LABELS[d.stage] : "—"}</Prop>
              <Prop label="Category">{COMPLAINT_CATEGORY_LABELS[d.category] ?? d.category}</Prop>
              <Prop label="Raised via">{d.channel ? COMPLAINT_CHANNEL_LABELS[d.channel] : "—"}</Prop>
              <Prop label="Dealer">{d.dealer?.name ?? "Central team"}</Prop>
              {d.booking && <Prop label="Booking"><Link href={`/crm/bookings/${d.booking.id}`} className="text-primary hover:underline">{d.booking.name}</Link></Prop>}
              {d.vehicle && <Prop label="Vehicle">{d.vehicle.model}<span className="block font-mono text-xs font-normal text-muted-foreground">{d.vehicle.vin}</span></Prop>}
              {d.jobCard && <Prop label="Service visit">{d.jobCard.name}</Prop>}
              <Prop label="Raised">{fmtDateTime(d.createdAt)}<span className="block text-xs font-normal text-muted-foreground">{d.createdBy}</span></Prop>
              {d.reopenCount > 0 && <Prop label="Reopened">{d.reopenCount}×</Prop>}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
