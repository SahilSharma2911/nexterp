"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Send, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { fmtDateTime } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg } from "@/modules/crm/use-crm-me";

type View = {
  scope: "central" | "dealer"; configured: boolean;
  host: string; port: number; secure: boolean; username: string; fromName: string; fromEmail: string;
  replyTo: string | null; active: boolean; hasPassword: boolean; lastTestAt: string | null; lastTestOk: boolean | null;
};

// Common providers, to fill host / port in one click.
const PRESETS: Record<string, { host: string; port: number; secure: boolean; hint: string }> = {
  gmail: { host: "smtp.gmail.com", port: 587, secure: false, hint: "Use a Google App Password, not your normal password." },
  outlook: { host: "smtp.office365.com", port: 587, secure: false, hint: "Use your Microsoft 365 email and password (or an app password)." },
  zoho: { host: "smtp.zoho.in", port: 465, secure: true, hint: "Use your Zoho Mail address and an app-specific password." },
};

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

// SMTP account that customer emails (and, for central, login invites) go out from.
export function EmailSettingsCard() {
  const [v, setV] = useState<View | null>(null);
  const [f, setF] = useState({ host: "", port: "587", secure: false, username: "", password: "", fromName: "", fromEmail: "", replyTo: "", active: true });
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  function fill(d: View) {
    setV(d);
    setF({ host: d.host, port: String(d.port), secure: d.secure, username: d.username, password: "", fromName: d.fromName, fromEmail: d.fromEmail, replyTo: d.replyTo ?? "", active: d.active });
  }
  useEffect(() => {
    api.get<View>("/crm/settings/email").then(({ data }) => fill(data)).catch((e) => toast.error(errMsg(e)));
  }, []);

  async function save() {
    setBusy(true);
    try {
      const { data } = await api.put<View>("/crm/settings/email", {
        host: f.host, port: Number(f.port), secure: f.secure, username: f.username, password: f.password || null,
        fromName: f.fromName, fromEmail: f.fromEmail, replyTo: f.replyTo || null, active: f.active,
      });
      fill(data); toast.success("Email settings saved — send a test to check them");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }
  async function test() {
    setTesting(true);
    try {
      const { data } = await api.post<{ ok: boolean; error?: string; to: string | null }>("/crm/settings/email/test");
      if (data.ok) toast.success(`Test email sent to ${data.to}`);
      else toast.error(`Couldn't send: ${data.error}`);
      const { data: fresh } = await api.get<View>("/crm/settings/email");
      setV(fresh);
    } catch (e) { toast.error(errMsg(e)); } finally { setTesting(false); }
  }

  if (!v) return <Card><CardContent className="py-6 text-sm text-muted-foreground">Loading email settings…</CardContent></Card>;
  const ready = f.host && f.port && f.username && f.fromEmail && (v.hasPassword || f.password);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Email (SMTP)</CardTitle>
        <p className="text-sm text-muted-foreground">
          {v.scope === "central"
            ? "The central account: login invites and customer emails for dealers that haven't set up their own go out from here."
            : "Your dealership's account: emails to your customers go out from this address."}
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Quick fill:</span>
          {Object.entries(PRESETS).map(([k, p]) => (
            <Button key={k} type="button" size="sm" variant="outline" className="h-8 capitalize" onClick={() => { setF({ ...f, host: p.host, port: String(p.port), secure: p.secure }); setHint(p.hint); }}>{k}</Button>
          ))}
          {v.configured && (
            <span className="ml-auto flex items-center gap-1.5 text-sm">
              {v.lastTestOk == null ? <span className="text-muted-foreground">Not tested yet</span>
                : v.lastTestOk ? <><CheckCircle2 className="size-4 text-emerald-600" />Last test worked {v.lastTestAt && `· ${fmtDateTime(v.lastTestAt)}`}</>
                  : <><XCircle className="size-4 text-rose-600" />Last test failed</>}
            </span>
          )}
        </div>
        {hint && <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">{hint}</p>}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2"><Field id="sm-host" label="SMTP server"><Input id="sm-host" placeholder="smtp.yourdomain.com" value={f.host} onChange={(e) => setF({ ...f, host: e.target.value })} /></Field></div>
          <Field id="sm-port" label="Port"><Input id="sm-port" type="number" value={f.port} onChange={(e) => setF({ ...f, port: e.target.value })} /></Field>
          <Field id="sm-sec" label="Security">
            <Select value={f.secure ? "ssl" : "tls"} onValueChange={(x) => setF({ ...f, secure: x === "ssl" })}>
              <SelectTrigger id="sm-sec" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="tls">STARTTLS (port 587)</SelectItem>
                <SelectItem value="ssl">SSL / TLS (port 465)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <div className="lg:col-span-2"><Field id="sm-user" label="Username"><Input id="sm-user" autoComplete="off" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field></div>
          <div className="lg:col-span-2">
            <Field id="sm-pass" label="Password" hint={v.hasPassword ? "Saved securely. Leave blank to keep it." : "Stored encrypted; never shown again."}>
              <Input id="sm-pass" type="password" autoComplete="new-password" placeholder={v.hasPassword ? "••••••••" : ""} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            </Field>
          </div>
          <Field id="sm-fromname" label="From name"><Input id="sm-fromname" placeholder={v.scope === "central" ? "Seeka Motor" : "Your dealership"} value={f.fromName} onChange={(e) => setF({ ...f, fromName: e.target.value })} /></Field>
          <Field id="sm-from" label="From email"><Input id="sm-from" type="email" value={f.fromEmail} onChange={(e) => setF({ ...f, fromEmail: e.target.value })} /></Field>
          <Field id="sm-reply" label="Reply-to (optional)"><Input id="sm-reply" type="email" value={f.replyTo} onChange={(e) => setF({ ...f, replyTo: e.target.value })} /></Field>
          <Field id="sm-active" label="Sending">
            <Select value={f.active ? "on" : "off"} onValueChange={(x) => setF({ ...f, active: x === "on" })}>
              <SelectTrigger id="sm-active" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="on">On</SelectItem>
                <SelectItem value="off">Paused</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
          {v.configured && <Button variant="outline" disabled={testing} onClick={test}><Send className="size-4" />{testing ? "Sending…" : "Send test email"}</Button>}
          <Button disabled={busy || !ready} onClick={save}>{busy ? "Saving…" : "Save settings"}</Button>
        </div>
      </CardContent>
    </Card>
  );
}
