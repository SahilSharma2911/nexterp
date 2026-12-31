"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CalendarClock, Check, MessageCircle, Phone, Plus, X } from "lucide-react";
import { api } from "@/lib/axios";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DateTime12 } from "@/components/date-time-12";
import { FileAttach } from "@/components/file-attach";
import { errMsg } from "@/modules/crm/use-crm-me";
import { FOLLOW_UP_TYPES, type FollowUpRow } from "./schema";

// Follow-ups kept basic: a Call or a WhatsApp at a date and time, with a note.
// Marking one done asks what happened and lets the call recording be attached,
// so it can be played back later. Used on a lead, and on a customer's profile
// (after conversion), where a follow-up can be about one of their bookings.

const toIso = (v: string) => (v ? new Date(v).toISOString() : "");
const future = (v: string) => (!v ? "Pick the date and time." : new Date(v).getTime() <= Date.now() ? "Pick a time in the future." : null);
const ICON: Record<string, React.ElementType> = { Call: Phone, WhatsApp: MessageCircle };

export function FollowUpsBasic({
  leadId, customerId, rows, onChange, bookings, initialBooking,
}: {
  /** On a lead; omitted on a customer's profile (the server picks their booking's or latest lead). */
  leadId?: string;
  customerId: string;
  rows: FollowUpRow[];
  onChange: () => void;
  /** On a customer's profile: their bookings, so a follow-up can be about one. */
  bookings?: { id: string; name: string; model: string }[];
  /** Pre-select this booking in "About" (e.g. from a booking's "Schedule follow-up"). */
  initialBooking?: string | null;
}) {
  const key = leadId ?? customerId;
  const [about, setAbout] = useState(() => (initialBooking && bookings?.some((b) => b.id === initialBooking) ? initialBooking : "general"));
  const [type, setType] = useState<string>("Call");
  const [when, setWhen] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const err = future(when);

  async function schedule() {
    if (err) { toast.error(err); return; }
    setBusy(true);
    try {
      await api.post("/crm/follow-ups", {
        leadId: leadId ?? null, customerId, bookingId: about === "general" ? null : about,
        type, scheduledAt: toIso(when), description: note.trim() || null,
      });
      toast.success(`${type} follow-up set for ${fmtDateTime(toIso(when))}`);
      setWhen(""); setNote(""); onChange();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  const pending = rows.filter((f) => f.status === "PENDING");
  const closed = rows.filter((f) => f.status !== "PENDING");

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-xl border p-4">
        <p className="text-sm font-semibold">New follow-up</p>
        <div className="flex gap-2">
          {FOLLOW_UP_TYPES.map((t) => {
            const Icon = ICON[t];
            return (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                aria-pressed={type === t}
                className={cn(
                  "flex h-9 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors",
                  type === t ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent",
                )}
              >
                <Icon className="size-4" /> {t}
              </button>
            );
          })}
        </div>
        {bookings && bookings.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor={`fu-about-${key}`}>About</Label>
            <Select value={about} onValueChange={setAbout}>
              <SelectTrigger id={`fu-about-${key}`} className="w-full sm:w-80"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="general">General</SelectItem>
                {bookings.map((b) => <SelectItem key={b.id} value={b.id}>Booking {b.name} · {b.model}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor={`fu-date-${key}`}>When</Label>
          <DateTime12 id={`fu-date-${key}`} value={when} onChange={setWhen} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`fu-note-${key}`}>Note (optional)</Label>
          <Input id={`fu-note-${key}`} placeholder="e.g. Ask about the loan documents" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <Button onClick={schedule} disabled={busy || !!err}><Plus className="size-4" /> Schedule follow-up</Button>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-semibold">Coming up</p>
        {pending.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
        ) : (
          <ul className="space-y-2">{pending.map((f) => <PendingRow key={f.id} f={f} onChange={onChange} />)}</ul>
        )}
      </div>

      {closed.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">Done &amp; cancelled</p>
          <ul className="space-y-2">{closed.map((f) => <ClosedRow key={f.id} f={f} />)}</ul>
        </div>
      )}
    </div>
  );
}

function PendingRow({ f, onChange }: { f: FollowUpRow; onChange: () => void }) {
  const [mode, setMode] = useState<"" | "done" | "move">("");
  const [outcome, setOutcome] = useState("");
  const [recording, setRecording] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [busy, setBusy] = useState(false);
  const Icon = ICON[f.type ?? ""] ?? Phone;

  async function send(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    try { await api.patch(`/crm/follow-ups/${f.id}`, body); toast.success(ok); setMode(""); onChange(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <li className={cn("rounded-xl border p-3", f.overdue && "border-rose-300 dark:border-rose-500/40")}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="size-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm font-medium">
            {f.type ?? "Follow-up"} · {fmtDateTime(f.scheduledAt)}
            {f.booking && <Badge variant="outline" className="text-[11px] font-normal">Booking {f.booking}</Badge>}
            {f.overdue && <Badge variant="outline" className="border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-700 dark:text-rose-400">Overdue</Badge>}
          </span>
          {f.description && <span className="block text-xs text-muted-foreground">{f.description}</span>}
        </span>
        <span className="flex gap-1.5">
          <Button size="sm" onClick={() => setMode(mode === "done" ? "" : "done")}><Check className="size-4" /> Mark done</Button>
          <Button size="sm" variant="outline" onClick={() => setMode(mode === "move" ? "" : "move")}><CalendarClock className="size-4" /> Reschedule</Button>
          <Button size="sm" variant="ghost" className="text-muted-foreground" disabled={busy} onClick={() => send({ action: "cancel" }, "Follow-up cancelled")}><X className="size-4" /> Cancel</Button>
        </span>
      </div>

      {mode === "done" && (
        <div className="mt-3 space-y-3 border-t pt-3">
          <div className="space-y-1.5">
            <Label htmlFor={`fu-out-${f.id}`}>What happened?</Label>
            <Textarea id={`fu-out-${f.id}`} rows={2} placeholder="e.g. Spoke to him — wants a test drive on Saturday" value={outcome} onChange={(e) => setOutcome(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Call recording (optional)</Label>
            <FileAttach value={recording} onChange={setRecording} label="Attach recording" />
            <p className="text-xs text-muted-foreground">MP3, M4A, WAV, AMR or similar, up to 25 MB.</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" disabled={busy || !outcome.trim()} onClick={() => send({ action: "complete", outcome, recordingUrl: recording }, "Follow-up done")}>Save</Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("")}>Back</Button>
          </div>
        </div>
      )}

      {mode === "move" && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3">
          <div className="space-y-1.5">
            <Label>New date and time</Label>
            <DateTime12 value={moveTo} onChange={setMoveTo} />
          </div>
          <Button size="sm" disabled={busy || !!future(moveTo)} onClick={() => send({ action: "reschedule", scheduledAt: toIso(moveTo) }, "Follow-up moved")}>Move</Button>
          <Button size="sm" variant="ghost" onClick={() => setMode("")}>Back</Button>
        </div>
      )}
    </li>
  );
}

function ClosedRow({ f }: { f: FollowUpRow }) {
  const Icon = ICON[f.type ?? ""] ?? Phone;
  const done = f.status === "COMPLETED";
  return (
    <li className="rounded-xl border p-3">
      <div className="flex items-start gap-3">
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", done ? "bg-emerald-500/10 text-emerald-600" : "bg-muted text-muted-foreground")}><Icon className="size-4" /></span>
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {f.type ?? "Follow-up"} · {fmtDateTime(f.scheduledAt)}
            {f.booking && <Badge variant="outline" className="text-[11px] font-normal">Booking {f.booking}</Badge>}
            <Badge variant="outline" className={cn("text-[11px]", done && "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400")}>{done ? "Done" : "Cancelled"}</Badge>
          </span>
          {f.outcome && <span className="block text-sm">{f.outcome}</span>}
          {done && (
            <span className="block text-xs text-muted-foreground">
              {f.completedBy ? `by ${f.completedBy}` : ""}{f.completedAt ? ` · ${fmtDateTime(f.completedAt)}` : ""}
            </span>
          )}
          {f.recordingUrl && (
            <span className="flex flex-wrap items-center gap-2 pt-1">
              <audio controls preload="none" src={f.recordingUrl} className="h-9 max-w-full" />
              <a href={f.recordingUrl} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">Download recording</a>
            </span>
          )}
        </span>
      </div>
    </li>
  );
}
