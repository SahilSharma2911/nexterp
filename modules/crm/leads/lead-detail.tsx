"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Trash2, X, LifeBuoy } from "lucide-react";
import { api } from "@/lib/axios";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LeadEngagementPanel } from "@/modules/crm/engagement/lead-engagement";
import { LeadSalesPanel } from "@/modules/crm/sales/lead-sales";
import { LeadCommunications } from "@/modules/crm/engagement/lead-communications";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { errMsg, useCrmMe } from "@/modules/crm/use-crm-me";
import {
  ACCEPTANCE_LABELS,
  LEAD_STATUSES,
  STATUS_LABELS,
  TEMPERATURES,
  LOST_REASONS,
  type LeadDetail,
} from "./schema";

// Statuses a user picks by hand (the rest are set by routing / delivery).
const MANUAL_STATUSES = LEAD_STATUSES.filter((s) => !["NEW", "ASSIGNED", "ACCEPTED", "CONVERTED"].includes(s));

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value ?? "—"}</p>
    </div>
  );
}

export function LeadDetailView({ leadId }: { leadId: string }) {
  const router = useRouter();
  const { data: me } = useCrmMe();
  const { data: dealers = [] } = useDealerOptions();
  const [lead, setLead] = useState<LeadDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dealerId, setDealerId] = useState("");
  const [assignReason, setAssignReason] = useState("");
  const [lostReason, setLostReason] = useState("");
  const [pendingLost, setPendingLost] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [qual, setQual] = useState<LeadDetail["qualification"] | null>(null);

  const load = useCallback(() => {
    api
      .get<LeadDetail>(`/crm/leads/${leadId}`)
      .then(({ data }) => { setLead(data); setQual(data.qualification); })
      .catch((e) => setError(errMsg(e, "Lead not found")));
  }, [leadId]);
  useEffect(load, [load]);

  useEffect(() => {
    if (!lead?.dealerId || !me?.canAssignSalesperson) return;
    api.get<{ id: string; name: string }[]>(`/crm/salespeople?dealer=${lead.dealerId}`).then(({ data }) => setPeople(data)).catch(() => setPeople([]));
  }, [lead?.dealerId, me?.canAssignSalesperson]);

  async function patch(body: Record<string, unknown>, ok = "Lead updated") {
    try {
      const { data } = await api.patch<LeadDetail>(`/crm/leads/${leadId}`, body);
      setLead(data);
      setQual(data.qualification);
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(errMsg(e, "Update failed"));
      return false;
    }
  }

  async function assign() {
    if (!dealerId) return;
    try {
      const { data } = await api.post<LeadDetail>(`/crm/leads/${leadId}/assign`, { dealerId, reason: assignReason });
      setLead(data);
      setDealerId("");
      setAssignReason("");
      toast.success("Dealer assigned — waiting for acceptance");
    } catch (e) {
      toast.error(errMsg(e, "Assign failed"));
    }
  }

  async function respond(accept: boolean) {
    try {
      const { data } = await api.post(`/crm/leads/${leadId}/respond`, { accept, note: rejectNote });
      if (!accept) {
        toast.success("Lead rejected — it has been offered to the next dealer");
        router.push("/crm/leads");
        return;
      }
      setLead(data as LeadDetail);
      toast.success("Lead accepted");
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  async function setSalesperson(userId: string | null) {
    try {
      const { data } = await api.put<LeadDetail>(`/crm/leads/${leadId}/salesperson`, { userId });
      setLead(data);
      toast.success(userId ? "Salesperson assigned" : "Salesperson cleared");
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!lead || !qual) return <Skeleton className="h-64 w-full" />;

  const awaitingMe = lead.acceptanceStatus === "PENDING" && me?.canRespond && me.level !== "central";

  return (
    <div className="space-y-4">
      {awaitingMe && (
        <Card className="border-amber-300 bg-amber-50/60 dark:bg-amber-500/10">
          <CardContent className="space-y-3">
            <p className="text-sm font-medium">
              This lead was routed to your dealership{lead.assignedAt ? ` on ${fmtDateTime(lead.assignedAt)}` : ""}. Accept it to start working it, or reject it with a reason so it goes to another dealer.
            </p>
            {rejecting ? (
              <div className="space-y-2">
                <Textarea rows={2} placeholder="Why are you rejecting it? (e.g. out of our area, model not sold here)" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} />
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setRejecting(false)}>Back</Button>
                  <Button variant="destructive" size="sm" disabled={!rejectNote.trim()} onClick={() => respond(false)}>Reject lead</Button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => respond(true)}><Check className="size-4" />Accept</Button>
                <Button size="sm" variant="outline" onClick={() => setRejecting(true)}><X className="size-4" />Reject</Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
            {lead.name}
            <Badge variant="outline">{STATUS_LABELS[lead.status]}</Badge>
            {lead.temperature && <Badge variant="outline">{lead.temperature}</Badge>}
            {lead.acceptanceStatus && lead.acceptanceStatus !== "ACCEPTED" && (
              <Badge variant="outline" className="border-amber-300 text-amber-700">{ACCEPTANCE_LABELS[lead.acceptanceStatus] ?? lead.acceptanceStatus}</Badge>
            )}
            <Badge variant="outline" className="border-primary/30 bg-primary/5 text-primary">
              Score {lead.score} · {lead.scoreBand}
            </Badge>
          </CardTitle>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">{fmtDateTime(lead.createdAt)}</span>
            <Button asChild size="sm" variant="outline">
              <Link href={`/crm/complaints/new?customerId=${lead.customer.id}`}>
                <LifeBuoy className="size-4" /> Raise ticket
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 text-destructive"
              title="Delete this lead (spam / invalid)"
              onClick={() => setConfirmDel(true)}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <Field
            label="Customer"
            value={
              <Link href={`/crm/customers/${lead.customer.id}`} className="text-primary hover:underline">
                {lead.customer.name} ({lead.customer.code})
              </Link>
            }
          />
          <Field label="Mobile" value={lead.customer.mobile} />
          <Field label="Email" value={lead.customer.email} />
          <Field label="City / PIN" value={[lead.customer.city, lead.customer.pinCode].filter(Boolean).join(" · ") || "—"} />
          <Field label="Source" value={lead.source} />
          <Field label="Acquisition source" value={lead.customer.source} />
          {lead.campaign && <Field label="Campaign" value={lead.campaign} />}
          {lead.referralName && <Field label="Referred by" value={lead.referralName} />}
          {lead.utm && <Field label="UTM" value={[lead.utm.source, lead.utm.medium, lead.utm.campaign].filter(Boolean).join(" / ")} />}
          <Field label="Interested model" value={lead.interestedModel} />
          <Field label="Brought in by" value={lead.origin === "DEALER" ? "Dealership (own walk-in / call)" : "Seeka (website, ads, central team)"} />
          {lead.accessories.length > 0 && (
            <div className="sm:col-span-2">
              <Field
                label="Accessories / add-ons picked"
                value={<span className="flex flex-wrap gap-1.5 pt-0.5">{lead.accessories.map((a) => <Badge key={a} variant="outline" className="border-violet-200 bg-violet-50 font-medium text-violet-700">{a}</Badge>)}</span>}
              />
            </div>
          )}
          <Field label="Priority" value={lead.priority} />
          <Field label="Dealer" value={lead.dealer ?? "Unassigned"} />
          <Field label="Salesperson" value={lead.salesperson ?? "Not assigned"} />
          {lead.message && <div className="sm:col-span-2"><Field label="Message" value={<span className="whitespace-pre-line">{lead.message}</span>} /></div>}
          {lead.lostReason && <Field label="Lost reason" value={lead.lostReason} />}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-sm">Status</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {lead.status === "CONVERTED" ? (
              <p className="text-sm text-muted-foreground">Converted — the booking was delivered.</p>
            ) : (
              <Select
                value={pendingLost ? "LOST" : MANUAL_STATUSES.includes(lead.status) ? lead.status : undefined}
                onValueChange={(v) => {
                  if (v === "LOST") { setPendingLost(true); return; }
                  setPendingLost(false);
                  patch({ status: v });
                }}
              >
                <SelectTrigger className="w-full"><SelectValue placeholder={STATUS_LABELS[lead.status]} /></SelectTrigger>
                <SelectContent>{MANUAL_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
              </Select>
            )}
            {pendingLost && (
              <>
                <Select value={lostReason} onValueChange={setLostReason}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Why was it lost?" /></SelectTrigger>
                  <SelectContent>{LOST_REASONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={!lostReason}
                  onClick={async () => { if (await patch({ status: "LOST", lostReason }, "Marked lost")) setPendingLost(false); }}
                >
                  Mark lost
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Temperature</CardTitle></CardHeader>
          <CardContent>
            <Select value={lead.temperature ?? ""} onValueChange={(v) => patch({ temperature: v })}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Set temperature" /></SelectTrigger>
              <SelectContent>{TEMPERATURES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
            <p className="mt-2 text-xs text-muted-foreground">Hot = buying within 7 days · Warm = within 30 days · Cold = exploring.</p>
          </CardContent>
        </Card>

        {me?.canAssignDealer ? (
          <Card>
            <CardHeader><CardTitle className="text-sm">{lead.dealer ? "Reassign dealer" : "Assign dealer"}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Combobox
                options={dealers.filter((d) => d.id !== lead.dealerId).map((d) => ({ value: d.id, label: d.name }))}
                value={dealerId}
                onChange={setDealerId}
                placeholder="Pick a dealer…"
                searchPlaceholder="Search dealers…"
              />
              {lead.dealer && <Input placeholder="Reason for reassigning" value={assignReason} onChange={(e) => setAssignReason(e.target.value)} />}
              <Button size="sm" onClick={assign} disabled={!dealerId || (!!lead.dealer && !assignReason.trim())}>
                {lead.dealer ? "Reassign" : "Assign"}
              </Button>
            </CardContent>
          </Card>
        ) : me?.canAssignSalesperson && lead.dealerId ? (
          <Card>
            <CardHeader><CardTitle className="text-sm">Salesperson</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Combobox
                options={people.map((p) => ({ value: p.id, label: p.name }))}
                value={lead.salespersonId ?? ""}
                onChange={(v) => setSalesperson(v || null)}
                placeholder="Pick a salesperson…"
                searchPlaceholder="Search team…"
              />
              {people.length === 0 && <p className="text-xs text-muted-foreground">No other logins at this dealership yet.</p>}
            </CardContent>
          </Card>
        ) : null}
      </div>

      {me?.canAssignDealer && me.canAssignSalesperson && lead.dealerId && people.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Salesperson</CardTitle></CardHeader>
          <CardContent className="max-w-sm">
            <Combobox
              options={people.map((p) => ({ value: p.id, label: p.name }))}
              value={lead.salespersonId ?? ""}
              onChange={(v) => setSalesperson(v || null)}
              placeholder="Pick a salesperson…"
              searchPlaceholder="Search team…"
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-sm">Qualification</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {([
            ["budgetRange", "Budget range"],
            ["intendedUsage", "Intended usage"],
            ["decisionMaker", "Purchase decision-maker"],
            ["objections", "Objections"],
          ] as const).map(([k, label]) => (
            <div key={k} className="space-y-1">
              <p className="text-xs text-muted-foreground">{label}</p>
              <Input value={qual[k] ?? ""} onChange={(e) => setQual({ ...qual, [k]: e.target.value })} />
            </div>
          ))}
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Finance needed?</p>
            <Select
              value={qual.financeRequired == null ? "" : qual.financeRequired ? "yes" : "no"}
              onValueChange={(v) => setQual({ ...qual, financeRequired: v === "yes" })}
            >
              <SelectTrigger className="w-full"><SelectValue placeholder="Not asked" /></SelectTrigger>
              <SelectContent><SelectItem value="yes">Yes</SelectItem><SelectItem value="no">No</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button size="sm" variant="outline" onClick={() => patch(qual, "Qualification saved")}>Save qualification</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Assignment history</CardTitle></CardHeader>
        <CardContent className="p-0">
          {lead.assignments.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No assignments yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {lead.assignments.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                  <span>
                    <Badge variant="outline" className="mr-2 text-xs">{a.type}</Badge>
                    {a.from ? `${a.from} → ` : ""}<span className="font-medium">{a.to ?? "Unassigned queue"}</span>
                    {a.response && <Badge variant="outline" className="ml-2 text-xs">{ACCEPTANCE_LABELS[a.response] ?? a.response}</Badge>}
                    {a.reason && <span className="ml-2 text-xs text-muted-foreground">{a.reason}</span>}
                    {a.responseNote && <span className="ml-2 text-xs text-muted-foreground">· “{a.responseNote}”</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">{a.by ? `${a.by} · ` : ""}{fmtDateTime(a.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <LeadEngagementPanel leadId={lead.id} customerId={lead.customer.id} model={lead.interestedModel ?? ""} onChange={load} />
      <LeadSalesPanel leadId={lead.id} customerId={lead.customer.id} model={lead.interestedModel ?? ""} onChange={load} />
      <LeadCommunications leadId={lead.id} customerId={lead.customer.id} />

      <ConfirmDialog
        open={confirmDel}
        onOpenChange={setConfirmDel}
        title={<>Delete {lead.name}?</>}
        description={
          <>
            This permanently removes the lead and its follow-ups. Use this for
            spam / invalid leads only — a real lead with a booking can&apos;t be
            deleted (mark it Lost instead).
          </>
        }
        confirmLabel="Delete lead"
        onConfirm={async () => {
          try {
            await api.delete(`/crm/leads/${leadId}`);
            toast.success("Lead deleted");
            router.push("/crm/leads");
          } catch (e) {
            toast.error(errMsg(e, "Delete failed"));
          }
        }}
      />
    </div>
  );
}
