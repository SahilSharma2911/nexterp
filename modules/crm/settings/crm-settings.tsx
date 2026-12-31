"use client";

import { MessageTemplates } from "./message-templates";
import { TeamLogins } from "./team-logins";
import { EmailSettingsCard } from "./email-settings";
import { LeadAssignmentCard } from "./lead-assignment";
import { LeadRoutingCard } from "./lead-routing";
import { LeadSources } from "./lead-sources";
// import { WhatsAppSettingsCard } from "./whatsapp-settings"; // tab hidden for now
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";
import { errMsg, useCrmMe } from "@/modules/crm/use-crm-me";
import type { PriceRow } from "@/modules/crm/sales/schema";

function PriceMaster() {
  const [rows, setRows] = useState<PriceRow[]>([]);
  const [model, setModel] = useState("");
  const [variant, setVariant] = useState("");
  const [price, setPrice] = useState("");
  const [maxDisc, setMaxDisc] = useState("0");

  useEffect(() => { api.get<PriceRow[]>("/crm/prices").then(({ data }) => setRows(data)).catch(() => setRows([])); }, []);

  async function save() {
    try {
      const { data } = await api.put<PriceRow[]>("/crm/prices", { model, variant: variant || null, exShowroom: Number(price), maxDiscount: Number(maxDisc) || 0 });
      setRows(data); setModel(""); setVariant(""); setPrice(""); setMaxDisc("0");
      toast.success("Price saved");
    } catch (e) { toast.error(errMsg(e)); }
  }
  async function retire(id: string) {
    try { const { data } = await api.delete<PriceRow[]>(`/crm/prices?id=${id}`); setRows(data); toast.success("Price retired"); } catch (e) { toast.error(errMsg(e)); }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Vehicle price master</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Quotations take the ex-showroom price from here — salespeople can&apos;t type a price. A discount above the
          limit needs a dealer owner / manager or central approval. Saving an existing model + variant updates it.
        </p>
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
          <div className="space-y-2"><Label htmlFor="pm-model">Model</Label><Input id="pm-model" placeholder="e.g. City" value={model} onChange={(e) => setModel(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="pm-variant">Variant (optional)</Label><Input id="pm-variant" placeholder="e.g. Pro" value={variant} onChange={(e) => setVariant(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="pm-price">Ex-showroom ₹</Label><Input id="pm-price" type="number" min={0} placeholder="0" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="pm-disc">Max discount ₹</Label><Input id="pm-disc" type="number" min={0} placeholder="0" value={maxDisc} onChange={(e) => setMaxDisc(e.target.value)} /></div>
          <Button className="h-9" disabled={!model.trim() || !(Number(price) > 0)} onClick={save}><Plus className="size-4" />Save price</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-2 font-medium">Model</th>
                <th className="p-2 font-medium">Variant</th>
                <th className="p-2 text-right font-medium">Ex-showroom</th>
                <th className="p-2 text-right font-medium">Max discount</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={"border-b last:border-0 " + (r.active ? "" : "opacity-50")}>
                  <td className="p-2 font-medium">{r.model}</td>
                  <td className="p-2 text-muted-foreground">{r.variant ?? "—"}</td>
                  <td className="p-2 text-right tabular-nums">{fmtMoney(r.exShowroom)}</td>
                  <td className="p-2 text-right tabular-nums">{fmtMoney(r.maxDiscount)}</td>
                  <td className="p-2 text-right">
                    {r.active ? (
                      <Button size="icon" variant="ghost" className="size-7" onClick={() => retire(r.id)} aria-label="Retire price"><Trash2 className="size-3.5" /></Button>
                    ) : <Badge variant="outline" className="text-[11px]">Retired</Badge>}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-muted-foreground">No prices yet — add each model the network sells.</td></tr>}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

export function CrmSettings() {
  const { data: me } = useCrmMe();
  // Wait for the permission check before rendering the child fetchers —
  // otherwise PriceMaster/ApiKeys fire their APIs and 403 for non-central users.
  if (!me)
    return <p className="rounded-lg border p-6 text-sm text-muted-foreground">Loading…</p>;
  // Dealer owners / managers manage their own team logins and email; the rest is central-only.
  const dealerAdmin = me.level === "dealer" && me.canApproveDiscount;
  if (!me.canConfigure && !dealerAdmin)
    return <p className="rounded-lg border p-6 text-sm text-muted-foreground">CRM settings are managed by the Seeka central team and your dealer owner.</p>;
  const tabs = [
    { key: "team", label: "Team & logins", node: <TeamLogins /> },
    { key: "sources", label: "Lead sources", node: <LeadSources /> },
    { key: "assignment", label: "Lead assignment", node: <LeadAssignmentCard /> },
    { key: "email", label: "Email (SMTP)", node: <EmailSettingsCard /> },
    ...(me.canConfigure
      ? [
          // WhatsApp hidden for now (client's call) — settings and sending code stay built.
          // { key: "whatsapp", label: "WhatsApp", node: <WhatsAppSettingsCard /> },
          { key: "routing", label: "Lead routing", node: <LeadRoutingCard /> },
          { key: "prices", label: "Price master", node: <PriceMaster /> },
          { key: "messages", label: "Customer messages", node: <MessageTemplates /> },
        ]
      : []),
  ];
  return (
    <Tabs defaultValue="team" className="gap-4">
      <TabsList>
        {tabs.map((t) => <TabsTrigger key={t.key} value={t.key} className="px-3">{t.label}</TabsTrigger>)}
      </TabsList>
      {tabs.map((t) => <TabsContent key={t.key} value={t.key}>{t.node}</TabsContent>)}
    </Tabs>
  );
}
