"use client";

import { BackLink } from "@/components/back-link";
import { DateTime12 } from "@/components/date-time-12";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg } from "@/modules/crm/use-crm-me";
import type { ListResponse } from "@/lib/api-list";
import type { LeadRow } from "@/modules/crm/leads/schema";

const FU_TYPES = ["Call", "Visit", "WhatsApp", "Email", "Other"] as const;

/** Schedule a follow-up: pick a lead, when, and how. Opened from the follow-ups queue. */
export function NewFollowUpForm() {
  const router = useRouter();
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [fuLead, setFuLead] = useState("");
  const [fuType, setFuType] = useState<string>("Call");
  const [fuWhen, setFuWhen] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<ListResponse<LeadRow>>("/crm/leads?limit=100").then(({ data }) => setLeads(data.rows)).catch(() => {});
  }, []);

  async function createFollowUp() {
    const lead = leads.find((l) => l.id === fuLead);
    if (!lead || !fuWhen) return;
    setSaving(true);
    try {
      await api.post("/crm/follow-ups", {
        leadId: lead.id, customerId: lead.customerId,
        type: fuType, scheduledAt: new Date(fuWhen).toISOString(),
      });
      toast.success("Follow-up scheduled");
      router.push("/crm/follow-ups");
    } catch (e) { toast.error(errMsg(e)); }
    finally { setSaving(false); }
  }

  return (
    <div className="space-y-4">
      <BackLink fallbackHref="/crm/follow-ups" fallbackLabel="Follow-ups" />
      <Card>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Lead</Label>
            <Combobox
              options={leads.map((l) => ({
                value: l.id,
                label: `${l.name} · ${l.customer}`,
              }))}
              value={fuLead}
              onChange={setFuLead}
              placeholder="Select a lead…"
              searchPlaceholder="Search leads…"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="fu-when">When</Label>
              <DateTime12 id="fu-when" value={fuWhen} onChange={setFuWhen} />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={fuType} onValueChange={setFuType}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FU_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>
      <div className="flex justify-end gap-2">
        <Button asChild variant="outline"><Link href="/crm/follow-ups">Cancel</Link></Button>
        <Button disabled={saving || !fuLead || !fuWhen} onClick={createFollowUp}>
          {saving ? "Scheduling…" : "Schedule"}
        </Button>
      </div>
    </div>
  );
}
