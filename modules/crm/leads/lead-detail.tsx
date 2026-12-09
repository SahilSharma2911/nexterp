"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { LeadEngagementPanel } from "@/modules/crm/engagement/lead-engagement";
import { LeadSalesPanel } from "@/modules/crm/sales/lead-sales";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  LEAD_STATUSES,
  STATUS_LABELS,
  TEMPERATURES,
  LOST_REASONS,
  type LeadDetail,
} from "./schema";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value ?? "—"}</p>
    </div>
  );
}

export function LeadDetailView({ leadId }: { leadId: string }) {
  const { data: dealers = [] } = useDealerOptions();
  const [lead, setLead] = useState<LeadDetail | null>(null);
  const [dealerId, setDealerId] = useState("");
  const [lostReason, setLostReason] = useState("Other");

  useEffect(() => {
    api.get<LeadDetail>(`/crm/leads/${leadId}`).then(({ data }) => setLead(data));
  }, [leadId]);

  async function patch(body: Record<string, unknown>) {
    try {
      const { data } = await api.patch<LeadDetail>(`/crm/leads/${leadId}`, body);
      setLead(data);
      toast.success("Lead updated");
    } catch (e) {
      toast.error((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Update failed");
    }
  }

  async function reassign() {
    if (!dealerId) return;
    try {
      const { data } = await api.post<LeadDetail>(`/crm/leads/${leadId}/assign`, { dealerId });
      setLead(data);
      setDealerId("");
      toast.success("Dealer assigned");
    } catch (e) {
      toast.error((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Assign failed");
    }
  }

  if (!lead) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="flex items-center gap-2 text-sm">
            {lead.name}
            <Badge variant="outline">{STATUS_LABELS[lead.status]}</Badge>
            {lead.temperature && <Badge variant="outline">{lead.temperature}</Badge>}
            <Badge variant="outline" className="border-primary/30 bg-primary/5 text-primary">
              Score {lead.score} · {lead.scoreBand}
            </Badge>
          </CardTitle>
          <span className="text-xs text-muted-foreground">{fmtDateTime(lead.createdAt)}</span>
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
          <Field label="Interested model" value={lead.interestedModel} />
          <Field label="Timeline" value={lead.purchaseTimeline} />
          <Field label="Priority" value={lead.priority} />
          <Field label="Dealer" value={lead.dealer ?? "Unassigned"} />
          {lead.message && <Field label="Message" value={lead.message} />}
          {lead.lostReason && <Field label="Lost reason" value={lead.lostReason} />}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-sm">Status</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <Select value={lead.status} onValueChange={(v) => patch(v === "LOST" ? { status: "LOST", lostReason } : { status: v })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{LEAD_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
            </Select>
            {lead.status === "LOST" && (
              <Select value={lostReason} onValueChange={(v) => { setLostReason(v); patch({ status: "LOST", lostReason: v }); }}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Lost reason" /></SelectTrigger>
                <SelectContent>{LOST_REASONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">{lead.dealer ? "Reassign dealer" : "Assign dealer"}</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <Combobox
              options={dealers.map((d) => ({ value: d.id, label: d.name }))}
              value={dealerId}
              onChange={setDealerId}
              placeholder="Pick a dealer…"
              searchPlaceholder="Search dealers…"
            />
            <Button size="sm" onClick={reassign} disabled={!dealerId}>
              {lead.dealer ? "Reassign" : "Assign"}
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Assignment history</CardTitle></CardHeader>
        <CardContent className="p-0">
          {lead.assignments.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No assignments yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {lead.assignments.map((a) => (
                <li key={a.id} className="flex items-center justify-between px-4 py-2">
                  <span>
                    <Badge variant="outline" className="mr-2 text-[11px]">{a.type}</Badge>
                    {a.from ? `${a.from} → ` : ""}<span className="font-medium">{a.to ?? "—"}</span>
                    {a.reason && <span className="ml-2 text-xs text-muted-foreground">{a.reason}</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">{fmtDateTime(a.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <LeadEngagementPanel leadId={lead.id} customerId={lead.customer.id} />
      <LeadSalesPanel leadId={lead.id} customerId={lead.customer.id} model={lead.interestedModel ?? ""} />
    </div>
  );
}
