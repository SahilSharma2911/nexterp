"use client";

import { useEffect, useState } from "react";
import { Plus, Check } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import {
  ACTIVITY_TYPES, ACTIVITY_LABELS, TEST_DRIVE_STATUSES, TD_STATUS_LABELS,
  type LeadEngagement,
} from "./schema";

function err(e: unknown) {
  return (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Failed";
}

export function LeadEngagementPanel({ leadId, customerId }: { leadId: string; customerId: string }) {
  const [data, setData] = useState<LeadEngagement | null>(null);
  const [actType, setActType] = useState("CALL");
  const [actSummary, setActSummary] = useState("");
  const [fuDate, setFuDate] = useState("");
  const [fuType, setFuType] = useState("Call");
  const [tdModel, setTdModel] = useState("");
  const [tdDate, setTdDate] = useState("");

  const load = () => api.get<LeadEngagement>(`/crm/leads/${leadId}/engagement`).then(({ data }) => setData(data));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [leadId]);

  async function logActivity() {
    if (!actSummary.trim()) return;
    try {
      await api.post("/crm/activities", { customerId, leadId, type: actType, summary: actSummary });
      setActSummary(""); toast.success("Activity logged"); load();
    } catch (e) { toast.error(err(e)); }
  }
  async function scheduleFu() {
    if (!fuDate) return;
    try {
      await api.post("/crm/follow-ups", { leadId, customerId, type: fuType, scheduledAt: fuDate });
      setFuDate(""); toast.success("Follow-up scheduled"); load();
    } catch (e) { toast.error(err(e)); }
  }
  async function completeFu(id: string) {
    try { await api.patch(`/crm/follow-ups/${id}`, {}); toast.success("Follow-up completed"); load(); } catch (e) { toast.error(err(e)); }
  }
  async function scheduleTd() {
    if (!tdModel.trim() || !tdDate) return;
    try {
      await api.post("/crm/test-drives", { customerId, leadId, model: tdModel, scheduledAt: tdDate });
      setTdModel(""); setTdDate(""); toast.success("Test drive scheduled"); load();
    } catch (e) { toast.error(err(e)); }
  }
  async function setTdStatus(id: string, status: string) {
    try { await api.patch(`/crm/test-drives/${id}`, { status }); load(); } catch (e) { toast.error(err(e)); }
  }

  if (!data) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* Activities */}
      <Card>
        <CardHeader><CardTitle className="text-sm">Activities</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <div className="flex gap-2">
            <Select value={actType} onValueChange={setActType}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>{ACTIVITY_TYPES.map((t) => <SelectItem key={t} value={t}>{ACTIVITY_LABELS[t]}</SelectItem>)}</SelectContent>
            </Select>
            <Input placeholder="What happened…" value={actSummary} onChange={(e) => setActSummary(e.target.value)} />
            <Button size="icon" className="size-9 shrink-0" onClick={logActivity}><Plus className="size-4" /></Button>
          </div>
          <ul className="divide-y text-sm">
            {data.activities.map((a) => (
              <li key={a.id} className="py-1.5">
                <span className="font-medium">{ACTIVITY_LABELS[a.type] ?? a.type}:</span> {a.summary}
                <span className="block text-[11px] text-muted-foreground">{fmtDateTime(a.at)}</span>
              </li>
            ))}
            {data.activities.length === 0 && <li className="py-2 text-muted-foreground">No activities yet.</li>}
          </ul>
        </CardContent>
      </Card>

      {/* Follow-ups */}
      <Card>
        <CardHeader><CardTitle className="text-sm">Follow-ups</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <div className="flex gap-2">
            <Input className="w-28" placeholder="Type" value={fuType} onChange={(e) => setFuType(e.target.value)} />
            <Input type="datetime-local" value={fuDate} onChange={(e) => setFuDate(e.target.value)} />
            <Button size="icon" className="size-9 shrink-0" onClick={scheduleFu}><Plus className="size-4" /></Button>
          </div>
          <ul className="divide-y text-sm">
            {data.followUps.map((f) => (
              <li key={f.id} className="flex items-center justify-between py-1.5">
                <span>
                  {f.type ?? "Follow-up"} · {fmtDateTime(f.scheduledAt)}
                  {f.overdue && <Badge variant="outline" className="ml-2 border-rose-500/30 bg-rose-500/10 text-[10px] text-rose-700 dark:text-rose-400">Overdue</Badge>}
                  {f.status !== "PENDING" && <Badge variant="outline" className="ml-2 text-[10px]">{f.status}</Badge>}
                </span>
                {f.status === "PENDING" && <Button size="icon" variant="ghost" className="size-7" onClick={() => completeFu(f.id)}><Check className="size-3.5" /></Button>}
              </li>
            ))}
            {data.followUps.length === 0 && <li className="py-2 text-muted-foreground">No follow-ups.</li>}
          </ul>
        </CardContent>
      </Card>

      {/* Test drives */}
      <Card>
        <CardHeader><CardTitle className="text-sm">Test drives</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <div className="flex gap-2">
            <Input className="w-28" placeholder="Model" value={tdModel} onChange={(e) => setTdModel(e.target.value)} />
            <Input type="datetime-local" value={tdDate} onChange={(e) => setTdDate(e.target.value)} />
            <Button size="icon" className="size-9 shrink-0" onClick={scheduleTd}><Plus className="size-4" /></Button>
          </div>
          <ul className="divide-y text-sm">
            {data.testDrives.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 py-1.5">
                <span>{t.model}<span className="block text-[11px] text-muted-foreground">{fmtDateTime(t.scheduledAt)}</span></span>
                <Select value={t.status} onValueChange={(v) => setTdStatus(t.id, v)}>
                  <SelectTrigger className="h-7 w-32 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{TEST_DRIVE_STATUSES.map((s) => <SelectItem key={s} value={s}>{TD_STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
                </Select>
              </li>
            ))}
            {data.testDrives.length === 0 && <li className="py-2 text-muted-foreground">No test drives.</li>}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
