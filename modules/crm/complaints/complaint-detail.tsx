"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox } from "@/components/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { errMsg } from "@/modules/crm/use-crm-me";
import {
  COMPLAINT_CATEGORY_LABELS, COMPLAINT_CHANNEL_LABELS, COMPLAINT_PRIORITIES, COMPLAINT_PRIORITY_LABELS,
  COMPLAINT_STATUS_LABELS, isLive,
} from "@/lib/complaint-rules";
import { PRIORITY_TONE, STATUS_TONE } from "./complaints-view";
import type { ComplaintDetail } from "./schema";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-[11px] text-muted-foreground">{label}</p><p className="text-sm font-medium">{value ?? "—"}</p></div>;
}

export function ComplaintDetailView({ id }: { id: string }) {
  const [d, setD] = useState<ComplaintDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resolution, setResolution] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    api.get<ComplaintDetail>(`/crm/complaints/${id}`).then(({ data }) => setD(data)).catch((e) => setError(errMsg(e, "Complaint not found")));
  }, [id]);

  async function patch(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    try {
      const { data } = await api.patch<ComplaintDetail>(`/crm/complaints/${id}`, body);
      setD(data); setResolution(""); setReason(""); toast.success(ok);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }
  async function addNote() {
    setBusy(true);
    try {
      const { data } = await api.post<ComplaintDetail>(`/crm/complaints/${id}/notes`, { body: note });
      setD(data); setNote(""); toast.success("Note added");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!d) return <Skeleton className="h-64 w-full" />;
  const live = isLive(d.status);

  return (
    <div className="space-y-4">
      <Link href="/crm/complaints" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> Complaints
      </Link>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
            {d.name} · {d.subject}
            <Badge variant="outline" className={STATUS_TONE[d.status]}>{COMPLAINT_STATUS_LABELS[d.status]}</Badge>
            <Badge variant="outline" className={PRIORITY_TONE[d.priority]}>{COMPLAINT_PRIORITY_LABELS[d.priority]}</Badge>
            {d.overdue && <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">Past SLA</Badge>}
          </CardTitle>
          {live && d.status !== "IN_PROGRESS" && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => patch({ status: "IN_PROGRESS" }, "Marked in progress")}>Start working</Button>
          )}
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Customer" value={<Link href={`/crm/customers/${d.customer.id}`} className="text-primary hover:underline">{d.customer.name} · {d.customer.mobile}</Link>} />
          <Field label="Category" value={COMPLAINT_CATEGORY_LABELS[d.category] ?? d.category} />
          <Field label="Raised via" value={d.channel ? COMPLAINT_CHANNEL_LABELS[d.channel] : "—"} />
          <Field label="Dealer" value={d.dealer?.name ?? "Central team"} />
          <Field label="Vehicle" value={d.vehicle ? `${d.vehicle.vin} · ${d.vehicle.model}` : "—"} />
          <Field label="Booking" value={d.booking ? <Link href={`/crm/bookings/${d.booking.id}`} className="text-primary hover:underline">{d.booking.name}</Link> : "—"} />
          <Field label="Resolve by (SLA)" value={d.dueAt ? fmtDateTime(d.dueAt) : "—"} />
          <Field label="Raised" value={`${fmtDateTime(d.createdAt)}${d.createdBy ? ` · ${d.createdBy}` : ""}`} />
          {d.description && <div className="sm:col-span-3 lg:col-span-4"><Field label="Details" value={<span className="whitespace-pre-line font-normal">{d.description}</span>} /></div>}
          {d.resolution && <div className="sm:col-span-3 lg:col-span-4"><Field label={`Resolution · ${d.resolvedBy ?? ""} ${d.resolvedAt ? fmtDateTime(d.resolvedAt) : ""}`} value={d.resolution} /></div>}
          {d.reopenCount > 0 && <Field label="Reopened" value={`${d.reopenCount} time${d.reopenCount === 1 ? "" : "s"}`} />}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm">Owner &amp; priority</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground">Assigned to</span>
              {d.canAssign && live ? (
                <div className="w-56">
                  <Combobox
                    options={d.assignees.map((u) => ({ value: u.id, label: u.name }))}
                    value={d.assignedTo?.id ?? ""}
                    onChange={(v) => patch({ assignedToId: v || null }, "Owner updated")}
                    placeholder="Pick an owner…"
                    searchPlaceholder="Search…"
                  />
                </div>
              ) : <span className="font-medium">{d.assignedTo?.name ?? "Unassigned"}</span>}
            </div>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground">Priority</span>
              {live ? (
                <Select value={d.priority} onValueChange={(v) => patch({ priority: v }, "Priority updated — SLA reset")}>
                  <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
                  <SelectContent>{COMPLAINT_PRIORITIES.map((p) => <SelectItem key={p} value={p}>{COMPLAINT_PRIORITY_LABELS[p]}</SelectItem>)}</SelectContent>
                </Select>
              ) : <span className="font-medium">{COMPLAINT_PRIORITY_LABELS[d.priority]}</span>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">{live ? "Resolve" : "Close or reopen"}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {live && (
              <>
                <Textarea rows={3} placeholder="What was done to fix it…" value={resolution} onChange={(e) => setResolution(e.target.value)} />
                <div className="flex justify-end">
                  <Button size="sm" disabled={busy || !resolution.trim()} onClick={() => patch({ status: "RESOLVED", resolution }, "Complaint resolved")}>Mark resolved</Button>
                </div>
              </>
            )}
            {!live && (
              <div className="space-y-3">
                {d.status === "RESOLVED" && (
                  d.canClose
                    ? <Button size="sm" disabled={busy} onClick={() => patch({ status: "CLOSED" }, "Complaint closed")}>Close complaint</Button>
                    : <p className="text-xs text-muted-foreground">A dealer owner / manager closes it once the customer confirms.</p>
                )}
                <div className="flex gap-2">
                  <Input placeholder="Reason, if the issue is back" value={reason} onChange={(e) => setReason(e.target.value)} />
                  <Button size="sm" variant="outline" disabled={busy || !reason.trim()} onClick={() => patch({ status: "REOPENED", reason }, "Complaint reopened")}>Reopen</Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Activity</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input placeholder="Add a note (call made, part ordered…)" value={note} onChange={(e) => setNote(e.target.value)} />
            <Button size="sm" disabled={busy || !note.trim()} onClick={addNote}>Add note</Button>
          </div>
          <ul className="divide-y text-sm">
            {d.notes.map((n) => (
              <li key={n.id} className="flex items-start justify-between gap-3 py-2">
                <span>{n.kind === "STATUS" && <Badge variant="outline" className="mr-2 text-[10px]">Update</Badge>}{n.body}</span>
                <span className="shrink-0 text-right text-xs text-muted-foreground">{fmtDateTime(n.at)}{n.by && <span className="block">{n.by}</span>}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
