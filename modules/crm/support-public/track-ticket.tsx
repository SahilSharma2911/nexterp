"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, MessageSquareReply, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TicketAttachments } from "@/modules/crm/complaints/ticket-attachments";
import type { Attachment } from "@/modules/crm/complaints/schema";

type Tracked = {
  ticket: string; subject: string; status: string; statusLabel: string; stage: string | null;
  raisedAt: string; expectedBy: string | null; needed: string | null; resolution: string | null; canReply: boolean;
  steps: { at: string; label: string }[];
  replies: { at: string; text: string }[];
};

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Something went wrong — please try again.");
  return data as T;
}

export function TrackTicket() {
  const sp = useSearchParams();
  const [ticket, setTicket] = useState(sp.get("ticket") ?? "");
  const [mobile, setMobile] = useState("");
  const [t, setT] = useState<Tracked | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [sent, setSent] = useState(false);

  async function look(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setSent(false);
    try { setT(await post<Tracked>("/api/public/support/track", { ticket, mobile })); }
    catch (x) { setT(null); setError(x instanceof Error ? x.message : String(x)); }
    finally { setBusy(false); }
  }
  async function send() {
    setBusy(true); setError(null);
    try {
      setT(await post<Tracked>("/api/public/support/reply", { ticket, mobile, message: reply, attachments: files }));
      setReply(""); setFiles([]); setSent(true);
    } catch (x) { setError(x instanceof Error ? x.message : String(x)); }
    finally { setBusy(false); }
  }

  const done = t && (t.status === "RESOLVED" || t.status === "CLOSED");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Track your ticket</h1>
        <p className="mt-2 text-muted-foreground">Enter the ticket number we sent you and the mobile number you raised it with.</p>
      </div>

      <Card>
        <CardContent>
          <form onSubmit={look} className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
            <div className="space-y-2">
              <Label htmlFor="tr-ticket">Ticket number</Label>
              <Input id="tr-ticket" placeholder="TKT-2026-00001" value={ticket} onChange={(e) => setTicket(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tr-mobile">Mobile number</Label>
              <Input id="tr-mobile" type="tel" inputMode="numeric" autoComplete="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} />
            </div>
            <Button type="submit" disabled={busy || ticket.trim().length < 3 || mobile.replace(/\D/g, "").length < 10}>
              <Search className="size-4" /> {busy && !t ? "Finding…" : "Find ticket"}
            </Button>
          </form>
          {error && <p role="alert" className="mt-4 text-sm font-medium text-destructive">{error}</p>}
        </CardContent>
      </Card>

      {t && (
        <Card>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-sm font-semibold text-primary">{t.ticket}</p>
                <h2 className="text-xl font-bold tracking-tight">{t.subject}</h2>
                <p className="text-sm text-muted-foreground">Raised {fmtDateTime(t.raisedAt)}{t.stage ? ` · ${t.stage}` : ""}</p>
              </div>
              <span className={cn(
                "rounded-full border px-3 py-1 text-sm font-semibold",
                done ? "border-emerald-200 bg-emerald-50 text-emerald-700" : t.canReply ? "border-amber-200 bg-amber-50 text-amber-800" : "border-blue-200 bg-blue-50 text-blue-700",
              )}>
                {t.statusLabel}
              </span>
            </div>

            {t.expectedBy && !done && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Clock className="size-4" /> We aim to resolve it by {fmtDateTime(t.expectedBy)}.</p>
            )}
            {t.resolution && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="size-4" /> How we resolved it</p>
                <p className="mt-1">{t.resolution}</p>
              </div>
            )}

            {t.canReply && (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <p className="flex items-start gap-2 text-sm font-semibold text-amber-900"><MessageSquareReply className="mt-0.5 size-4 shrink-0" /> We need something from you: {t.needed}</p>
                <Textarea rows={3} className="bg-card" placeholder="Your reply…" value={reply} onChange={(e) => setReply(e.target.value)} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <TicketAttachments value={files} onChange={setFiles} max={5} endpoint="/api/public/support/upload" />
                  <Button disabled={busy || reply.trim().length < 2} onClick={send}>{busy ? "Sending…" : "Send reply"}</Button>
                </div>
              </div>
            )}
            {sent && <p className="text-sm font-medium text-emerald-700">Thanks — your reply has gone to our team.</p>}

            <div>
              <h3 className="mb-3 text-sm font-semibold">Progress</h3>
              <ol className="relative space-y-4 border-l pl-5">
                {t.steps.map((s, i) => (
                  <li key={s.at + i} className="relative">
                    <span className={cn("absolute top-1.5 -left-[26px] size-2.5 rounded-full ring-4 ring-card", i === t.steps.length - 1 ? "bg-primary" : "bg-muted-foreground/40")} />
                    <p className="text-sm font-medium">{s.label}</p>
                    <p className="text-xs text-muted-foreground">{fmtDateTime(s.at)}</p>
                  </li>
                ))}
              </ol>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
