"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { errMsg } from "@/modules/crm/use-crm-me";
import type { MessageTemplate } from "./templates-schema";

// Customer-message templates: automatic event messages (editable / switch off)
// and custom templates salespeople pick when messaging a customer.
export function MessageTemplates() {
  const [rows, setRows] = useState<MessageTemplate[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", body: "", active: true });
  const [reset, setReset] = useState<MessageTemplate | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<MessageTemplate[]>("/crm/templates").then(({ data }) => setRows(data));
  }, []);

  function edit(t: MessageTemplate | null) {
    setEditing(t?.key ?? "new");
    setDraft(t ? { name: t.name, body: t.body, active: t.active } : { name: "", body: "Hi {{name}}, ", active: true });
  }
  async function save() {
    setSaving(true);
    try {
      const key = editing === "new" ? null : editing;
      const { data } = await api.post<MessageTemplate[]>("/crm/templates", { key, ...draft });
      setRows(data); setEditing(null); toast.success("Template saved");
    } catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  }
  async function doReset(t: MessageTemplate) {
    try {
      const { data } = await api.delete<MessageTemplate[]>(`/crm/templates?key=${encodeURIComponent(t.key)}`);
      setRows(data); toast.success(t.isEvent ? "Back to the default text" : "Template deleted");
    } catch (e) { toast.error(errMsg(e)); }
  }

  const events = rows.filter((r) => r.isEvent);
  const custom = rows.filter((r) => !r.isEvent);
  const editor = (t: MessageTemplate | null) => (
    <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
      {!t?.isEvent && <Input placeholder="Template name, e.g. Festive offer" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />}
      <Textarea rows={3} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
      <p className="text-[11px] text-muted-foreground">
        Placeholders: {(t?.vars ?? ["name"]).map((v) => `{{${v}}}`).join(", ")} — filled in automatically.
      </p>
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={draft.active} onCheckedChange={(c) => setDraft({ ...draft, active: c === true })} />
          {t?.isEvent ? "Send this message automatically" : "Available to salespeople"}
        </label>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
          <Button size="sm" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save"}</Button>
        </div>
      </div>
    </div>
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-sm">Customer message templates</CardTitle>
        <Button size="sm" variant="outline" onClick={() => edit(null)}>+ Custom template</Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          Automatic messages go out on WhatsApp / SMS / email when the event happens — only to customers who gave consent,
          and only once a provider is connected.
        </p>
        {editing === "new" && editor(null)}
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Automatic (event) messages</p>
          <ul className="divide-y text-sm">
            {events.map((t) => (
              <li key={t.key} className="py-2">
                {editing === t.key ? editor(t) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-medium">
                        {t.name}
                        {!t.active && <Badge variant="outline" className="text-[10px]">Off</Badge>}
                        {t.customized && <Badge variant="outline" className="text-[10px]">Edited</Badge>}
                      </p>
                      <p className="text-xs text-muted-foreground">{t.body}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant="ghost" onClick={() => edit(t)}>Edit</Button>
                      {t.customized && <Button size="sm" variant="ghost" onClick={() => setReset(t)}>Reset</Button>}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Custom templates (for sending by hand)</p>
          <ul className="divide-y text-sm">
            {custom.map((t) => (
              <li key={t.key} className="py-2">
                {editing === t.key ? editor(t) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-medium">{t.name}{!t.active && <Badge variant="outline" className="text-[10px]">Hidden</Badge>}</p>
                      <p className="text-xs text-muted-foreground">{t.body}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant="ghost" onClick={() => edit(t)}>Edit</Button>
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setReset(t)}>Delete</Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
            {custom.length === 0 && <li className="py-2 text-muted-foreground">No custom templates yet.</li>}
          </ul>
        </div>
      </CardContent>
      <ConfirmDialog
        open={!!reset}
        onOpenChange={(o) => !o && setReset(null)}
        title={reset?.isEvent ? "Go back to the default text?" : "Delete this template?"}
        description={reset?.isEvent ? "Your edited text is discarded and the built-in message is used again." : "Salespeople won't be able to pick it any more."}
        confirmLabel={reset?.isEvent ? "Reset" : "Delete"}
        onConfirm={async () => { if (reset) await doReset(reset); }}
      />
    </Card>
  );
}
