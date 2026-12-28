"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Copy, Send, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { fmtDateTime } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg } from "@/modules/crm/use-crm-me";
import type { WhatsAppSettingsView } from "@/lib/services/whatsapp";

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

// Seeka's WhatsApp Business number (Meta Cloud API) and the approved template
// each automatic message uses. Central only.
export function WhatsAppSettingsCard() {
  const [v, setV] = useState<WhatsAppSettingsView | null>(null);
  const [f, setF] = useState({ phoneNumberId: "", accessToken: "", displayNumber: "", language: "en", active: true });
  const [tpl, setTpl] = useState<Record<string, string>>({});
  const [testTo, setTestTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  function fill(d: WhatsAppSettingsView) {
    setV(d);
    setF({ phoneNumberId: d.phoneNumberId, accessToken: "", displayNumber: d.displayNumber ?? "", language: d.language, active: d.active });
    setTpl(d.templates);
  }
  useEffect(() => {
    api.get<WhatsAppSettingsView>("/crm/settings/whatsapp").then(({ data }) => fill(data)).catch((e) => toast.error(errMsg(e)));
  }, []);

  async function save() {
    setBusy(true);
    try {
      const { data } = await api.put<WhatsAppSettingsView>("/crm/settings/whatsapp", {
        phoneNumberId: f.phoneNumberId, accessToken: f.accessToken || null, displayNumber: f.displayNumber || null,
        language: f.language, templates: tpl, active: f.active,
      });
      fill(data); toast.success("WhatsApp settings saved — send a test to check them");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }
  async function test() {
    setTesting(true);
    try {
      const { data } = await api.post<{ ok: boolean; error?: string }>("/crm/settings/whatsapp/test", { mobile: testTo });
      if (data.ok) toast.success(`Test message sent to ${testTo}`);
      else toast.error(`Couldn't send: ${data.error}`);
      const { data: fresh } = await api.get<WhatsAppSettingsView>("/crm/settings/whatsapp");
      setV(fresh);
    } catch (e) { toast.error(errMsg(e)); } finally { setTesting(false); }
  }
  function copy(text: string) {
    navigator.clipboard.writeText(text).then(() => toast.success("Template text copied")).catch(() => toast.error("Couldn't copy"));
  }

  if (!v) return <Card><CardContent className="py-6 text-sm text-muted-foreground">Loading WhatsApp settings…</CardContent></Card>;
  const ready = f.phoneNumberId && (v.hasToken || f.accessToken);
  const mapped = Object.values(tpl).filter((x) => x.trim()).length;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">WhatsApp Business</CardTitle>
          <p className="text-sm text-muted-foreground">
            Seeka&apos;s WhatsApp Business number. Automatic customer messages (booking confirmed, test drive reminder, ticket
            updates…) go out from it, alongside email, to customers who agreed to updates.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          <ol className="list-decimal space-y-1 rounded-lg border bg-muted/40 py-3 pr-3 pl-8 text-sm">
            <li>In Meta Business Manager, set up the WhatsApp Business number and create a permanent access token (System user).</li>
            <li>Copy the <strong>Phone number ID</strong> and the token here, then send a test.</li>
            <li>Submit each message below as a template in WhatsApp Manager (category Utility) and, once Meta approves it, type its name here.</li>
          </ol>
          {v.configured && (
            <p className="flex items-center gap-1.5 text-sm">
              {v.lastTestOk == null ? <span className="text-muted-foreground">Not tested yet</span>
                : v.lastTestOk ? <><CheckCircle2 className="size-4 text-emerald-600" />Last test worked {v.lastTestAt && `· ${fmtDateTime(v.lastTestAt)}`}</>
                  : <><XCircle className="size-4 text-rose-600" />Last test failed</>}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field id="wa-phone" label="Phone number ID" hint="From WhatsApp Manager → API setup. Digits only.">
              <Input id="wa-phone" inputMode="numeric" value={f.phoneNumberId} onChange={(e) => setF({ ...f, phoneNumberId: e.target.value })} />
            </Field>
            <Field id="wa-display" label="Business number (optional)" hint="As customers see it, e.g. +91 98xxx xxxxx.">
              <Input id="wa-display" value={f.displayNumber} onChange={(e) => setF({ ...f, displayNumber: e.target.value })} />
            </Field>
            <Field id="wa-lang" label="Template language" hint="The language the templates were approved in.">
              <Select value={f.language} onValueChange={(x) => setF({ ...f, language: x })}>
                <SelectTrigger id="wa-lang" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English (en)</SelectItem>
                  <SelectItem value="en_US">English US (en_US)</SelectItem>
                  <SelectItem value="en_GB">English UK (en_GB)</SelectItem>
                  <SelectItem value="hi">Hindi (hi)</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field id="wa-active" label="Sending">
              <Select value={f.active ? "on" : "off"} onValueChange={(x) => setF({ ...f, active: x === "on" })}>
                <SelectTrigger id="wa-active" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="on">On</SelectItem>
                  <SelectItem value="off">Paused</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <div className="sm:col-span-2 lg:col-span-4">
              <Field id="wa-token" label="Access token" hint={v.hasToken ? "Saved securely. Leave blank to keep it." : "Stored encrypted; never shown again."}>
                <Input id="wa-token" type="password" autoComplete="new-password" placeholder={v.hasToken ? "••••••••" : ""} value={f.accessToken} onChange={(e) => setF({ ...f, accessToken: e.target.value })} />
              </Field>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b px-4 py-3">
          <CardTitle className="text-sm">Automatic messages · {mapped} of {v.events.length} switched on</CardTitle>
          <p className="text-xs text-muted-foreground">
            Submit the suggested text to Meta as a template, then type the approved template&apos;s name. A message with no
            template name goes by email only. Variables are filled in this order: {"{{1}}"}, {"{{2}}"}…
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Message</th>
                  <th className="px-4 py-2 font-medium">Suggested template text</th>
                  <th className="w-64 px-4 py-2 font-medium">Approved template name</th>
                </tr>
              </thead>
              <tbody>
                {v.events.map((e) => (
                  <tr key={e.key} className="border-b align-top last:border-0">
                    <td className="px-4 py-3 font-medium">{e.name}</td>
                    <td className="px-4 py-3">
                      <p className="text-foreground/85">{e.suggested}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {e.params.map((p, i) => `{{${i + 1}}} = ${p}`).join(" · ")}
                        <button type="button" className="ml-2 inline-flex items-center gap-1 font-medium text-primary hover:underline" onClick={() => copy(e.suggested)}>
                          <Copy className="size-3" />Copy
                        </button>
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Input aria-label={`Template name for ${e.name}`} placeholder="e.g. booking_confirmed" value={tpl[e.key] ?? ""} onChange={(x) => setTpl({ ...tpl, [e.key]: x.target.value })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card className="py-4">
        <CardContent className="flex flex-wrap items-end justify-end gap-2 px-4">
          {v.configured && (
            <>
              <div className="mr-auto space-y-2">
                <Label htmlFor="wa-test">Send a test to</Label>
                <Input id="wa-test" className="w-48" inputMode="tel" placeholder="10-digit mobile" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
              </div>
              <Button variant="outline" disabled={testing || testTo.replace(/\D/g, "").length < 10} onClick={test}><Send className="size-4" />{testing ? "Sending…" : "Send test"}</Button>
            </>
          )}
          <Button disabled={busy || !ready} onClick={save}>{busy ? "Saving…" : "Save settings"}</Button>
        </CardContent>
      </Card>
    </div>
  );
}
