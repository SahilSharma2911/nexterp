"use client";

import { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { errMsg } from "@/modules/crm/use-crm-me";

type Comms = {
  channels: { channel: "WHATSAPP" | "SMS" | "EMAIL"; configured: boolean }[];
  rows: { id: string; channel: string; recipient: string; template: string | null; body: string; status: string; error: string | null; sentBy: string | null; createdAt: string }[];
};
const LABEL: Record<string, string> = { WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "Email" };
const STATUS_TONE: Record<string, string> = {
  SENT: "border-emerald-300 text-emerald-700",
  FAILED: "border-rose-300 text-rose-700",
  SKIPPED: "border-amber-300 text-amber-700",
  QUEUED: "",
};

// Send a WhatsApp / SMS / email to the customer and see every message's delivery status.
export function LeadCommunications({ leadId, customerId }: { leadId: string; customerId: string }) {
  const [d, setD] = useState<Comms | null>(null);
  const [channel, setChannel] = useState("WHATSAPP");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [templates, setTemplates] = useState<{ key: string; name: string; body: string }[]>([]);
  useEffect(() => {
    api.get<{ key: string; name: string; body: string; active: boolean; isEvent: boolean }[]>("/crm/templates")
      .then(({ data }) => setTemplates(data.filter((t) => !t.isEvent && t.active)))
      .catch(() => setTemplates([]));
  }, []);

  const load = () => api.get<Comms>(`/crm/communications?lead=${leadId}`).then(({ data }) => setD(data)).catch(() => setD(null));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [leadId]);

  async function send() {
    setSending(true);
    try {
      const { data } = await api.post<{ status: string; error?: string }>("/crm/communications", { customerId, leadId, channel, body });
      if (data.status === "SENT") toast.success(`${LABEL[channel]} sent`);
      else toast.warning(`Not sent — ${data.error ?? data.status.toLowerCase()}`);
      setBody("");
      load();
    } catch (e) { toast.error(errMsg(e)); }
    finally { setSending(false); }
  }

  if (!d) return null;
  const notConfigured = d.channels.filter((c) => !c.configured).map((c) => LABEL[c.channel]);

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Messages to customer</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-start gap-2">
          <Select value={channel} onValueChange={setChannel}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              {d.channels.map((c) => <SelectItem key={c.channel} value={c.channel}>{LABEL[c.channel]}{c.configured ? "" : " (not set up)"}</SelectItem>)}
            </SelectContent>
          </Select>
          {templates.length > 0 && (
            <Select value="" onValueChange={(k) => setBody(templates.find((t) => t.key === k)?.body ?? "")}>
              <SelectTrigger className="w-40"><SelectValue placeholder="Use a template…" /></SelectTrigger>
              <SelectContent>{templates.map((t) => <SelectItem key={t.key} value={t.key}>{t.name}</SelectItem>)}</SelectContent>
            </Select>
          )}
          <Textarea rows={2} className="min-w-60 flex-1" placeholder="Message… ({{name}} becomes the customer's name)" value={body} onChange={(e) => setBody(e.target.value)} />
          <Button size="sm" disabled={!body.trim() || sending} onClick={send}><Send className="size-4" />Send</Button>
        </div>
        {notConfigured.length > 0 && (
          <p className="text-[11px] text-muted-foreground">
            {notConfigured.join(", ")} not connected yet — messages are logged as skipped until the provider keys are added.
            Messages go only to customers who gave consent.
          </p>
        )}
        <ul className="divide-y text-sm">
          {d.rows.map((r) => (
            <li key={r.id} className="py-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="text-[10px]">{LABEL[r.channel] ?? r.channel}</Badge>
                <Badge variant="outline" className={"text-[10px] " + (STATUS_TONE[r.status] ?? "")}>{r.status}</Badge>
                <span className="text-[11px] text-muted-foreground">{fmtDateTime(r.createdAt)} · {r.sentBy ?? "System"} → {r.recipient}</span>
              </div>
              <p className="mt-0.5 whitespace-pre-line">{r.body}</p>
              {r.error && <p className="text-[11px] text-muted-foreground">{r.error}</p>}
            </li>
          ))}
          {d.rows.length === 0 && <li className="py-2 text-muted-foreground">No messages yet.</li>}
        </ul>
      </CardContent>
    </Card>
  );
}
