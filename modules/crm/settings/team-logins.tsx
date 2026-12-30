"use client";

import { useEffect, useState } from "react";
import { Copy, Mail, MoreHorizontal, RefreshCw, UserPlus, UserX, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { errMsg } from "@/modules/crm/use-crm-me";
import { InitialsAvatar } from "@/modules/crm/ui";

type Member = {
  id: string; name: string; email: string; crmRole: string | null; roleLabel: string;
  dealerId: string | null; dealer: string | null; status: "ACTIVE" | "INVITED" | "EXPIRED" | "DISABLED"; invitedAt: string | null;
};
type Team = { members: Member[]; dealers: { id: string; name: string }[]; roles: { value: string; label: string }[] };
type InviteResult = { link: string; emailed: boolean; emailError: string | null };

const STATUS: Record<Member["status"], { label: string; tone: string }> = {
  ACTIVE: { label: "Active", tone: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  INVITED: { label: "Invite sent", tone: "border-blue-200 bg-blue-50 text-blue-700" },
  EXPIRED: { label: "Invite expired", tone: "border-amber-200 bg-amber-50 text-amber-700" },
  DISABLED: { label: "Disabled", tone: "border-slate-200 bg-slate-50 text-slate-600" },
};

// Dealer logins: create one, and the person gets a one-time link to set their
// own password (emailed when SMTP is set up; always shown here to copy).
export function TeamLogins() {
  const [t, setT] = useState<Team | null>(null);
  const [f, setF] = useState({ name: "", email: "", dealerId: "", crmRole: "" });
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<(InviteResult & { email: string }) | null>(null);
  const [q, setQ] = useState("");

  const load = () => api.get<Team>("/crm/team").then(({ data }) => {
    setT(data);
    setF((x) => ({ ...x, dealerId: x.dealerId || (data.dealers.length === 1 ? data.dealers[0].id : ""), crmRole: x.crmRole || data.roles[data.roles.length - 1]?.value || "" }));
  }).catch((e) => toast.error(errMsg(e)));
  useEffect(() => { load(); }, []);

  async function invite() {
    setBusy(true);
    try {
      const { data } = await api.post<InviteResult>("/crm/team", f);
      setLast({ ...data, email: f.email });
      toast.success(data.emailed ? "Login created — invite emailed" : "Login created — copy the link below");
      setF((x) => ({ ...x, name: "", email: "" }));
      await load();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }
  async function resend(m: Member) {
    try {
      const { data } = await api.post<InviteResult>(`/crm/team/${m.id}/invite`);
      setLast({ ...data, email: m.email });
      toast.success(data.emailed ? "New invite emailed" : "New link ready — copy it below");
      await load();
    } catch (e) { toast.error(errMsg(e)); }
  }
  async function toggle(m: Member) {
    try {
      await api.patch(`/crm/team/${m.id}`, { disabled: m.status !== "DISABLED" });
      toast.success(m.status === "DISABLED" ? "Login enabled" : "Login disabled");
      await load();
    } catch (e) { toast.error(errMsg(e)); }
  }
  const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => toast.success("Link copied"), () => toast.error("Couldn't copy"));

  if (!t) return <Card><CardContent className="py-6 text-sm text-muted-foreground">Loading logins…</CardContent></Card>;
  const rows = t.members.filter((m) => !q || [m.name, m.email, m.dealer ?? ""].some((x) => x.toLowerCase().includes(q.toLowerCase())));
  const seekaManager = f.crmRole === "REGIONAL_MANAGER";
  const ready = f.name.trim().length >= 2 && /\S+@\S+\.\S+/.test(f.email) && (f.dealerId || seekaManager) && f.crmRole;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Give someone a login</CardTitle>
          <p className="text-sm text-muted-foreground">They get a one-time link to set their own password. Each person only sees their own dealership.</p>
        </CardHeader>
        <CardContent>
          <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1.2fr_1.2fr_1fr_auto]">
            <div className="space-y-2"><Label htmlFor="tl-name">Name</Label><Input id="tl-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Full name" /></div>
            <div className="space-y-2"><Label htmlFor="tl-email">Email</Label><Input id="tl-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@dealer.com" /></div>
            <div className="space-y-2">
              <Label>Dealership</Label>
              {seekaManager
                // A Seeka sales manager isn't part of a dealership — central puts them on dealers later.
                ? <div className="flex h-9 items-center rounded-lg border bg-muted/40 px-3 text-sm text-muted-foreground">Seeka (assign dealers in Dealer Performance)</div>
                : t.dealers.length === 1
                  ? <div className="flex h-9 items-center rounded-lg border bg-muted/40 px-3 text-sm font-medium">{t.dealers[0].name}</div>
                  : <Combobox options={t.dealers.map((d) => ({ value: d.id, label: d.name }))} value={f.dealerId} onChange={(v) => setF({ ...f, dealerId: v })} placeholder="Pick a dealer…" searchPlaceholder="Search dealers…" />}
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={f.crmRole} onValueChange={(v) => setF({ ...f, crmRole: v })}>
                <SelectTrigger className="w-full" aria-label="Role"><SelectValue placeholder="Role" /></SelectTrigger>
                <SelectContent>{t.roles.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Button className="h-9" disabled={busy || !ready} onClick={invite}><UserPlus className="size-4" />{busy ? "Creating…" : "Create & invite"}</Button>
          </div>

          {last && (
            <div className="mt-4 space-y-2 rounded-xl border border-blue-200 bg-blue-50/60 p-3">
              <p className="text-sm font-medium">
                {last.emailed ? <>Invite emailed to {last.email}. You can also share this link:</> : <>Share this link with {last.email}{last.emailError ? ` (email not sent: ${last.emailError})` : ""}:</>}
              </p>
              <div className="flex gap-2">
                <Input readOnly value={last.link} className="bg-card font-mono text-xs" onFocus={(e) => e.target.select()} aria-label="Invite link" />
                <Button variant="outline" onClick={() => copy(last.link)}><Copy className="size-4" />Copy</Button>
              </div>
              <p className="text-xs text-muted-foreground">Works once and expires in 7 days.</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <Input className="max-w-xs" placeholder="Search name, email or dealer…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search logins" />
          <span className="ml-auto text-sm text-muted-foreground">{rows.length} login{rows.length === 1 ? "" : "s"}</span>
        </div>
        <CardContent className="overflow-x-auto p-0">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No dealer logins yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="p-3">Person</th>
                  <th className="p-3">Dealership</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Status</th>
                  <th className="row-actions p-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} className={cn("border-b last:border-0", m.status === "DISABLED" && "opacity-60")}>
                    <td className="p-3">
                      <span className="flex items-center gap-2.5">
                        <InitialsAvatar name={m.name} className="size-8" />
                        <span><span className="font-semibold">{m.name}</span><span className="block text-xs text-muted-foreground">{m.email}</span></span>
                      </span>
                    </td>
                    <td className="p-3">{m.dealer ?? "—"}</td>
                    <td className="p-3">{m.roleLabel}</td>
                    <td className="p-3"><Badge variant="outline" className={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge></td>
                    <td className="row-actions p-2">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${m.name}`}><MoreHorizontal className="size-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-48">
                          {m.status !== "DISABLED" && m.status !== "ACTIVE" && <DropdownMenuItem onSelect={() => resend(m)}><RefreshCw className="size-4" />Send a new invite link</DropdownMenuItem>}
                          {m.status === "ACTIVE" && <DropdownMenuItem onSelect={() => resend(m)}><Mail className="size-4" />Send a password reset link</DropdownMenuItem>}
                          <DropdownMenuItem variant={m.status === "DISABLED" ? "default" : "destructive"} onSelect={() => toggle(m)}>
                            {m.status === "DISABLED" ? <><UserCheck className="size-4" />Enable login</> : <><UserX className="size-4" />Disable login</>}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
