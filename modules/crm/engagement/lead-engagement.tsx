"use client";

import { useEffect, useState } from "react";
import { Plus, Check, X, CalendarClock, Phone, Mail, MessageCircle, MapPin, NotebookPen, Store } from "lucide-react";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { TD_FLOW } from "@/lib/crm-rules";
import { errMsg } from "@/modules/crm/use-crm-me";
import {
  ACTIVITY_TYPES, ACTIVITY_LABELS, TD_STATUS_LABELS, TD_APPOINTMENT_TYPES, TD_APPOINTMENT_LABELS,
  type LeadEngagement, type TestDriveRow,
} from "./schema";

/** datetime-local value ("2026-12-20T10:30", local) → ISO with the browser's zone. */
const toIso = (v: string) => (v ? new Date(v).toISOString() : "");

/** Why a datetime-local value can't be used to schedule something (null = fine). */
function whenError(v: string): string | null {
  if (!v) return "Pick the date and time.";
  const t = new Date(v).getTime();
  if (Number.isNaN(t)) return "Pick a valid date and time.";
  if (t <= Date.now()) return "Pick a time in the future.";
  return null;
}

const FOLLOW_UP_TYPES = ["Call", "WhatsApp", "Visit", "Email", "Meeting"] as const;
const OTHER_MODEL = "__other__";

// Completing a test drive needs feedback (PRD rule 11); rescheduling needs a time.
function TestDriveActions({ td, onDone }: { td: TestDriveRow; onDone: () => void }) {
  const [mode, setMode] = useState<"" | "COMPLETED" | "RESCHEDULED">("");
  const [feedback, setFeedback] = useState("");
  const [satisfaction, setSatisfaction] = useState("");
  const [when, setWhen] = useState("");
  const next = TD_FLOW[td.status] ?? [];

  async function send(status: string, extra: Record<string, unknown> = {}) {
    try {
      await api.patch(`/crm/test-drives/${td.id}`, { status, ...extra });
      toast.success(`Test drive ${TD_STATUS_LABELS[status]?.toLowerCase() ?? status}`);
      setMode("");
      onDone();
    } catch (e) { toast.error(errMsg(e)); }
  }

  if (!next.length) return <Badge variant="outline" className="text-[11px]">{TD_STATUS_LABELS[td.status]}</Badge>;
  if (mode === "COMPLETED")
    return (
      <div className="mt-2 w-full space-y-2 rounded-md border p-2">
        <Textarea rows={2} placeholder="Customer feedback, objections, competitor compared…" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
        <div className="flex gap-2">
          <Select value={satisfaction} onValueChange={setSatisfaction}>
            <SelectTrigger className="h-8 w-40 text-xs"><SelectValue placeholder="Satisfaction 1–5" /></SelectTrigger>
            <SelectContent>{[5, 4, 3, 2, 1].map((n) => <SelectItem key={n} value={String(n)}>{n} {n >= 4 ? "· likely to buy" : n === 3 ? "· undecided" : "· unlikely"}</SelectItem>)}</SelectContent>
          </Select>
          <Button size="sm" disabled={!feedback.trim() || !satisfaction} onClick={() => send("COMPLETED", { feedback, satisfaction: Number(satisfaction) })}>Save</Button>
          <Button size="sm" variant="ghost" onClick={() => setMode("")}>Back</Button>
        </div>
      </div>
    );
  if (mode === "RESCHEDULED")
    return (
      <div className="mt-2 flex w-full gap-2">
        <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        <Button size="sm" disabled={!!whenError(when)} onClick={() => send("RESCHEDULED", { scheduledAt: toIso(when) })}>Move</Button>
        <Button size="sm" variant="ghost" onClick={() => setMode("")}>Back</Button>
      </div>
    );
  return (
    <Select value="" onValueChange={(v) => (v === "COMPLETED" || v === "RESCHEDULED" ? setMode(v) : send(v))}>
      <SelectTrigger className="h-7 w-32 text-xs"><SelectValue placeholder={TD_STATUS_LABELS[td.status]} /></SelectTrigger>
      <SelectContent>{next.map((s) => <SelectItem key={s} value={s}>{TD_STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
    </Select>
  );
}

export type EngagementSection = "activities" | "followups" | "testdrives";

export function LeadEngagementPanel({
  leadId, customerId, model, onChange, section,
}: {
  leadId: string; customerId: string; model?: string; onChange?: () => void;
  /** Show only this part, without the card frame (used inside the lead page's tabs). */
  section?: EngagementSection;
}) {
  const [data, setData] = useState<LeadEngagement | null>(null);
  const [actType, setActType] = useState("CALL");
  const [actSummary, setActSummary] = useState("");
  const [actNext, setActNext] = useState("");
  const [fuDate, setFuDate] = useState("");
  const [fuType, setFuType] = useState<string>("Call");
  const [fuTouched, setFuTouched] = useState(false);
  const [tdModel, setTdModel] = useState(model ?? "");
  const [tdTouched, setTdTouched] = useState(false);
  // Models the network sells (price master); "Other" lets staff type one in.
  const [models, setModels] = useState<string[]>([]);
  const [typingModel, setTypingModel] = useState(false);
  const [tdDate, setTdDate] = useState("");
  const [tdVehicle, setTdVehicle] = useState("");
  const [tdType, setTdType] = useState("DEALERSHIP");
  const [moving, setMoving] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState("");

  const load = () => api.get<LeadEngagement>(`/crm/leads/${leadId}/engagement`).then(({ data }) => setData(data)).catch(() => setData(null));
  const refresh = () => { load(); onChange?.(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [leadId]);
  useEffect(() => {
    api.get<{ model: string; active: boolean }[]>("/crm/prices")
      .then(({ data }) => setModels([...new Set(data.filter((r) => r.active).map((r) => r.model))].sort()))
      .catch(() => setModels([]));
  }, []);

  async function logActivity() {
    if (!actSummary.trim()) { toast.error("Write what happened first."); return; }
    if (actNext && whenError(actNext)) { toast.error(`Next follow-up: ${whenError(actNext)}`); return; }
    try {
      await api.post("/crm/activities", { customerId, leadId, type: actType, summary: actSummary, nextFollowUpAt: actNext ? toIso(actNext) : null });
      setActSummary(""); setActNext(""); toast.success(actNext ? "Activity logged · follow-up scheduled" : "Activity logged"); refresh();
    } catch (e) { toast.error(errMsg(e)); }
  }
  async function scheduleFu() {
    setFuTouched(true);
    const err = whenError(fuDate);
    if (err) { toast.error(err); return; }
    try {
      await api.post("/crm/follow-ups", { leadId, customerId, type: fuType, scheduledAt: toIso(fuDate) });
      toast.success(`${fuType} follow-up scheduled for ${fmtDateTime(toIso(fuDate))}`);
      setFuDate(""); setFuType("Call"); setFuTouched(false); load();
    } catch (e) { toast.error(errMsg(e)); }
  }
  async function updateFu(id: string, body: Record<string, unknown>, ok: string) {
    try { await api.patch(`/crm/follow-ups/${id}`, body); toast.success(ok); setMoving(null); setMoveTo(""); load(); } catch (e) { toast.error(errMsg(e)); }
  }
  async function scheduleTd() {
    setTdTouched(true);
    if (!tdModel.trim()) { toast.error("Pick the model for the test drive."); return; }
    const err = whenError(tdDate);
    if (err) { toast.error(err); return; }
    try {
      await api.post("/crm/test-drives", { customerId, leadId, model: tdModel.trim(), scheduledAt: toIso(tdDate), vehicleRef: tdVehicle.trim() || null, appointmentType: tdType });
      toast.success(`Test drive of ${tdModel.trim()} scheduled for ${fmtDateTime(toIso(tdDate))}`);
      setTdDate(""); setTdVehicle(""); setTdType("DEALERSHIP"); setTdModel(model ?? ""); setTypingModel(false); setTdTouched(false);
      refresh();
    } catch (e) { toast.error(errMsg(e)); }
  }
  const fuErr = whenError(fuDate);
  const tdDateErr = whenError(tdDate);
  const tdValid = !!tdModel.trim() && !tdDateErr;
  // The lead's model may not be in the price master — keep it pickable.
  const modelOptions = tdModel && !models.includes(tdModel) && !typingModel ? [tdModel, ...models] : models;

  if (!data) return null;

  const activities = (
    <>
          <div className="flex gap-2">
            <Select value={actType} onValueChange={setActType}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>{ACTIVITY_TYPES.map((t) => <SelectItem key={t} value={t}>{ACTIVITY_LABELS[t]}</SelectItem>)}</SelectContent>
            </Select>
            <Input placeholder="What happened…" value={actSummary} onChange={(e) => setActSummary(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Input type="datetime-local" title="Next follow-up (optional)" value={actNext} onChange={(e) => setActNext(e.target.value)} />
            <Button size="icon" className="size-9 shrink-0" onClick={logActivity} aria-label="Log activity"><Plus className="size-4" /></Button>
          </div>
          <p className="text-xs text-muted-foreground">Set a date to schedule the next follow-up with it.</p>
          <ul className="divide-y text-sm">
            {data.activities.map((a) => (
              <li key={a.id} className="py-1.5">
                <span className="font-medium">{ACTIVITY_LABELS[a.type] ?? a.type}:</span> {a.summary}
                <span className="block text-xs text-muted-foreground">{fmtDateTime(a.at)}{a.by ? ` · ${a.by}` : ""}</span>
              </li>
            ))}
            {data.activities.length === 0 && <li className="py-2 text-muted-foreground">No activities yet.</li>}
          </ul>
        </>
  );
  const followUps = (
    <>
          <div className="grid gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor={`fu-type-${leadId}`}>Type</Label>
              <Select value={fuType} onValueChange={setFuType}>
                <SelectTrigger id={`fu-type-${leadId}`} className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{FOLLOW_UP_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`fu-when-${leadId}`}>Date &amp; time</Label>
              <Input
                id={`fu-when-${leadId}`} type="datetime-local" value={fuDate}
                aria-invalid={fuTouched && !!fuErr}
                onChange={(e) => { setFuDate(e.target.value); setFuTouched(true); }}
              />
            </div>
            <Button onClick={scheduleFu} disabled={!!fuErr}><Plus className="size-4" /> Schedule follow-up</Button>
          </div>
          {fuTouched && fuErr && <p className="text-xs text-destructive">{fuErr}</p>}
          <ul className="divide-y text-sm">
            {data.followUps.map((f) => (
              <li key={f.id} className="py-1.5">
                <div className="flex items-center justify-between">
                  <span>
                    {f.type ?? "Follow-up"} · {fmtDateTime(f.scheduledAt)}
                    {f.overdue && <Badge variant="outline" className="ml-2 border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-700 dark:text-rose-400">Overdue</Badge>}
                    {f.status !== "PENDING" && <Badge variant="outline" className="ml-2 text-[11px]">{f.status}</Badge>}
                  </span>
                  {f.status === "PENDING" && (
                    <span className="flex">
                      <Button size="icon" variant="ghost" className="size-7" title="Done" onClick={() => updateFu(f.id, { action: "complete" }, "Follow-up completed")}><Check className="size-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="size-7" title="Reschedule" onClick={() => setMoving(moving === f.id ? null : f.id)}><CalendarClock className="size-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="size-7" title="Cancel" onClick={() => updateFu(f.id, { action: "cancel" }, "Follow-up cancelled")}><X className="size-3.5" /></Button>
                    </span>
                  )}
                </div>
                {moving === f.id && (
                  <div className="mt-1 flex gap-2">
                    <Input type="datetime-local" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} />
                    <Button size="sm" disabled={!!whenError(moveTo)} onClick={() => updateFu(f.id, { action: "reschedule", scheduledAt: toIso(moveTo) }, "Follow-up moved")}>Move</Button>
                  </div>
                )}
              </li>
            ))}
            {data.followUps.length === 0 && <li className="py-2 text-muted-foreground">No follow-ups.</li>}
          </ul>
        </>
  );
  const testDrives = (
    <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`td-model-${leadId}`}>Model</Label>
              {modelOptions.length > 0 && !typingModel ? (
                <Select
                  value={tdModel || undefined}
                  onValueChange={(v) => { if (v === OTHER_MODEL) { setTypingModel(true); setTdModel(""); } else setTdModel(v); }}
                >
                  <SelectTrigger id={`td-model-${leadId}`} className="w-full" aria-invalid={tdTouched && !tdModel.trim()}>
                    <SelectValue placeholder="Pick a model" />
                  </SelectTrigger>
                  <SelectContent>
                    {modelOptions.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                    <SelectItem value={OTHER_MODEL}>Other — type a model…</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <div className="flex gap-2">
                  <Input
                    id={`td-model-${leadId}`} placeholder="e.g. City" value={tdModel}
                    aria-invalid={tdTouched && !tdModel.trim()}
                    onChange={(e) => setTdModel(e.target.value)}
                  />
                  {models.length > 0 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => { setTypingModel(false); setTdModel(model ?? ""); }}>Pick from list</Button>
                  )}
                </div>
              )}
              {tdTouched && !tdModel.trim() && <p className="text-xs text-destructive">Pick the model for the test drive.</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`td-when-${leadId}`}>Date &amp; time</Label>
              <Input
                id={`td-when-${leadId}`} type="datetime-local" value={tdDate}
                aria-invalid={tdTouched && !!tdDateErr}
                onChange={(e) => { setTdDate(e.target.value); setTdTouched(true); }}
              />
              {tdTouched && tdDateErr && <p className="text-xs text-destructive">{tdDateErr}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`td-veh-${leadId}`}>Demo vehicle <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input id={`td-veh-${leadId}`} placeholder="Reg. no. or VIN" value={tdVehicle} onChange={(e) => setTdVehicle(e.target.value)} />
              <p className="text-xs text-muted-foreground">Naming the demo vehicle prevents double-booking it.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`td-where-${leadId}`}>Where</Label>
              <Select value={tdType} onValueChange={setTdType}>
                <SelectTrigger id={`td-where-${leadId}`} className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{TD_APPOINTMENT_TYPES.map((t) => <SelectItem key={t} value={t}>{TD_APPOINTMENT_LABELS[t]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Button onClick={scheduleTd} disabled={!tdValid}><Plus className="size-4" /> Schedule test drive</Button>
          </div>
          <ul className="divide-y text-sm">
            {data.testDrives.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <span>
                  {t.model}{t.vehicleRef ? ` · ${t.vehicleRef}` : ""}
                  <span className="block text-xs text-muted-foreground">{fmtDateTime(t.scheduledAt)}{t.satisfaction ? ` · ${t.satisfaction}/5` : ""}</span>
                  {t.feedback && <span className="block text-xs text-muted-foreground">“{t.feedback}”</span>}
                </span>
                <TestDriveActions td={t} onDone={refresh} />
              </li>
            ))}
            {data.testDrives.length === 0 && <li className="py-2 text-muted-foreground">No test drives.</li>}
          </ul>
        </>
  );

  if (section === "activities") return <ActivityTab data={data} actType={actType} setActType={setActType} actSummary={actSummary} setActSummary={setActSummary} actNext={actNext} setActNext={setActNext} onLog={logActivity} />;
  if (section === "followups") return <div className="space-y-3">{followUps}</div>;
  if (section === "testdrives") return <div className="space-y-3">{testDrives}</div>;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader><CardTitle className="text-sm">Activities</CardTitle></CardHeader>
        <CardContent className="space-y-2">{activities}</CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-sm">Follow-ups</CardTitle></CardHeader>
        <CardContent className="space-y-2">{followUps}</CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-sm">Test drives</CardTitle></CardHeader>
        <CardContent className="space-y-2">{testDrives}</CardContent>
      </Card>
    </div>
  );
}

// Icon + tint per activity type for the timeline.
const ACT_STYLE: Record<string, { icon: React.ElementType; tint: string }> = {
  CALL: { icon: Phone, tint: "bg-blue-50 text-blue-600 ring-blue-50/60" },
  WHATSAPP: { icon: MessageCircle, tint: "bg-emerald-50 text-emerald-600 ring-emerald-50/60" },
  SMS: { icon: MessageCircle, tint: "bg-cyan-50 text-cyan-600 ring-cyan-50/60" },
  EMAIL: { icon: Mail, tint: "bg-emerald-50 text-emerald-600 ring-emerald-50/60" },
  MEETING: { icon: Store, tint: "bg-indigo-50 text-indigo-600 ring-indigo-50/60" },
  VISIT: { icon: MapPin, tint: "bg-orange-50 text-orange-600 ring-orange-50/60" },
  TEST_DRIVE: { icon: CalendarClock, tint: "bg-violet-50 text-violet-600 ring-violet-50/60" },
};
const ACT_OTHER = { icon: NotebookPen, tint: "bg-purple-50 text-purple-600 ring-purple-50/60" };

/** Log-a-conversation form on top, the lead's activity timeline under it. */
function ActivityTab(p: {
  data: LeadEngagement;
  actType: string; setActType: (v: string) => void;
  actSummary: string; setActSummary: (v: string) => void;
  actNext: string; setActNext: (v: string) => void;
  onLog: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <div className="space-y-2">
          <Label>Medium</Label>
          <Select value={p.actType} onValueChange={p.setActType}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{ACTIVITY_TYPES.map((t) => <SelectItem key={t} value={t}>{ACTIVITY_LABELS[t]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Next follow-up</Label>
          <Input type="datetime-local" title="Next follow-up (optional)" value={p.actNext} onChange={(e) => p.setActNext(e.target.value)} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label>Summary</Label>
          <Textarea rows={3} placeholder="What was discussed — price, finance, model doubts…" value={p.actSummary} onChange={(e) => p.setActSummary(e.target.value)} />
        </div>
        <div className="flex items-center gap-3 sm:col-span-2">
          <Button size="sm" variant="outline" className="border-primary/40 text-primary" disabled={!p.actSummary.trim()} onClick={p.onLog}>
            Add in activity
          </Button>
          <span className="text-xs text-muted-foreground">Set a date to schedule the next follow-up with it.</span>
        </div>
      </div>

      <div>
        <h3 className="mb-5 text-base font-semibold">Activity log</h3>
        {p.data.activities.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">No activities yet.</p>
        ) : (
          <ol className="space-y-6">
            {p.data.activities.map((a, i) => {
              const k = ACT_STYLE[a.type] ?? ACT_OTHER;
              const Icon = k.icon;
              return (
                <li key={a.id} className="relative flex items-center gap-4">
                  {i < p.data.activities.length - 1 && <span className="absolute top-11 left-[22px] h-6 w-px bg-border" aria-hidden />}
                  <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ring-4 ${k.tint}`}>
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="hidden w-24 shrink-0 rounded-md border bg-card px-2 py-1.5 text-center text-[11px] text-muted-foreground tabular-nums sm:block">
                    {fmtDateTime(a.at).split(",")[0]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{ACTIVITY_LABELS[a.type] ?? a.type}</span>
                    <span className="block text-xs text-muted-foreground">
                      {a.summary}
                      {a.by ? ` · ${a.by}` : ""}
                      <span className="sm:hidden"> · {fmtDateTime(a.at)}</span>
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
