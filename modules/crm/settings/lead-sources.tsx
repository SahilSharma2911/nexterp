"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Copy, KeyRound, Pause, Play, RefreshCw, RotateCw, Trash2, Unplug } from "lucide-react";
import { api } from "@/lib/axios";
import { fmtDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { errMsg, useCrmMe } from "@/modules/crm/use-crm-me";
import { LEAD_CHANNEL_LABELS, LEAD_SOURCES } from "@/modules/crm/leads/schema";

// CRM Settings → Lead sources: where leads come from, and the channels that
// bring them in — Meta (Facebook / Instagram) lead ads and website keys.
// Central manages Seeka's own channels and can set one up for any dealership;
// a dealer owner / manager manages their dealership's own.

type Summary = { days: number; total: number; byChannel: { origin: string; channel: string; count: number }[]; bySource: { source: string; count: number }[] };
type MetaApp = { configured: boolean; appId?: string; hasSecret?: boolean; verifyToken?: string | null };
type Page = {
  id: string; pageId: string; pageName: string; dealerId: string | null; owner: string; formIds: string[];
  defaultModel: string | null; active: boolean; lastLeadAt: string | null; lastError: string | null;
  lastErrorAt: string | null; leads30d: number; failed: number;
};
type Form = { id: string; name: string; status: string };
type Event = {
  id: string; leadgenId: string; pageId: string; page: string; status: string; reason: string | null;
  attempts: number; leadId: string | null; lead: string | null; receivedAt: string;
};
type ApiKey = { id: string; name: string; prefix: string; source: string; active: boolean; owner: string; lastUsedAt: string | null };

const noopSubscribe = () => () => {};
const useOrigin = () => useSyncExternalStore(noopSubscribe, () => window.location.origin, () => "");
const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => toast.success("Copied"), () => toast.error("Couldn't copy"));

export function LeadSources() {
  const { data: me } = useCrmMe();
  const central = me?.level === "central";
  const [app, setApp] = useState<MetaApp | null>(null);
  const [reload, setReload] = useState(0);
  const refresh = () => setReload((n) => n + 1);
  useEffect(() => { api.get<MetaApp>("/crm/lead-sources/meta-app").then(({ data }) => setApp(data)).catch(() => setApp(null)); }, [reload]);

  return (
    <div className="space-y-4">
      <SourceSummary reload={reload} />
      {central && <MetaAppCard app={app} onSaved={setApp} />}
      <MetaPages appReady={!!app?.configured} central={central} onChange={refresh} />
      <MetaEvents reload={reload} onChange={refresh} />
      <WebsiteKeys central={central} />
    </div>
  );
}

// ── Where leads come from ────────────────────────────────────────────────────
function SourceSummary({ reload }: { reload: number }) {
  const [d, setD] = useState<Summary | null>(null);
  useEffect(() => { api.get<Summary>("/crm/lead-sources/summary?days=30").then(({ data }) => setD(data)).catch(() => setD(null)); }, [reload]);
  if (!d) return null;
  const count = (origin: string, channel: string) => d.byChannel.find((r) => r.origin === origin && r.channel === channel)?.count ?? 0;
  const rows = [
    { origin: "CENTRAL", label: "Seeka (central)" },
    { origin: "DEALER", label: "Dealerships" },
  ];
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm">Where leads came from — last {d.days} days</CardTitle>
        <span className="text-sm text-muted-foreground">{d.total} lead{d.total === 1 ? "" : "s"}</span>
      </CardHeader>
      <CardContent className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-2 font-medium">Brought in by</th>
                {Object.values(LEAD_CHANNEL_LABELS).map((l) => <th key={l} className="px-2 py-2 text-right font-medium">{l}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.origin} className="border-b last:border-0">
                  <td className="py-2 pr-2 font-medium">{r.label}</td>
                  {Object.keys(LEAD_CHANNEL_LABELS).map((c) => <td key={c} className="px-2 py-2 text-right tabular-nums">{count(r.origin, c)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted-foreground">Filter the Leads page by “Seeka / Dealership” and channel to see them.</p>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Top sources</p>
          <ul className="space-y-1.5 text-sm">
            {d.bySource.map((s) => (
              <li key={s.source} className="flex items-center gap-2">
                <span className="w-32 truncate">{s.source}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${d.total ? (s.count / d.total) * 100 : 0}%` }} />
                </span>
                <span className="w-8 text-right tabular-nums text-muted-foreground">{s.count}</span>
              </li>
            ))}
            {d.bySource.length === 0 && <li className="text-muted-foreground">No leads yet.</li>}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Meta app (central, once) ─────────────────────────────────────────────────
function MetaAppCard({ app, onSaved }: { app: MetaApp | null; onSaved: (a: MetaApp) => void }) {
  const origin = useOrigin();
  // Typed value; until the user types, show the saved App ID.
  const [typed, setTyped] = useState<string | null>(null);
  const appId = typed ?? app?.appId ?? "";
  const setAppId = setTyped;
  const [secret, setSecret] = useState("");
  const [saving, setSaving] = useState(false);
  const callback = `${origin}/api/public/meta/leads`;

  async function save(newVerifyToken = false) {
    setSaving(true);
    try {
      const { data } = await api.put<MetaApp>("/crm/lead-sources/meta-app", { appId, appSecret: secret || null, newVerifyToken });
      onSaved(data);
      setSecret("");
      toast.success(newVerifyToken ? "New verify token — update it in Meta" : "Meta app saved");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm">Meta lead ads — app setup (once, by Seeka)</CardTitle>
        {app?.configured ? <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">Set up</Badge> : <Badge variant="outline" className="border-amber-300 text-amber-700">Not set up</Badge>}
      </CardHeader>
      <CardContent className="space-y-4">
        <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
          <li>In Meta for Developers, open Seeka&apos;s app (Business type) and add the <b>Webhooks</b> product.</li>
          <li>Copy the App ID and App secret from Settings → Basic and save them here.</li>
          <li>In Webhooks → <b>Page</b>, subscribe with the callback URL and verify token below, then tick the <b>leadgen</b> field.</li>
          <li>The app needs the <b>leads_retrieval</b> and <b>pages_manage_metadata</b> permissions (App Review) to receive leads from pages it doesn&apos;t own.</li>
        </ol>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="ma-id">App ID</Label><Input id="ma-id" inputMode="numeric" value={appId} onChange={(e) => setAppId(e.target.value)} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="ma-secret">App secret</Label>
            <Input id="ma-secret" type="password" autoComplete="off" placeholder={app?.hasSecret ? "Saved — leave blank to keep" : "32 characters"} value={secret} onChange={(e) => setSecret(e.target.value)} />
          </div>
        </div>
        <Button size="sm" disabled={saving || !appId.trim() || (!app?.configured && !secret.trim())} onClick={() => save()}>{saving ? "Saving…" : "Save"}</Button>
        {app?.configured && (
          <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
            <CopyField label="Callback URL" value={callback} />
            <div>
              <CopyField label="Verify token" value={app.verifyToken ?? ""} />
              <button type="button" className="mt-1 text-xs text-primary hover:underline" onClick={() => save(true)}>Make a new token</button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded bg-background px-2 py-1.5 text-xs ring-1 ring-border">{value}</code>
        <Button size="icon" variant="outline" className="size-8 shrink-0" onClick={() => copy(value)} aria-label={`Copy ${label}`}><Copy className="size-3.5" /></Button>
      </div>
    </div>
  );
}

// ── Connected pages ──────────────────────────────────────────────────────────
function MetaPages({ appReady, central, onChange }: { appReady: boolean; central: boolean; onChange: () => void }) {
  const { data: dealers = [] } = useDealerOptions();
  const [pages, setPages] = useState<Page[]>([]);
  const [pageId, setPageId] = useState("");
  const [token, setToken] = useState("");
  const [owner, setOwner] = useState("");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [drop, setDrop] = useState<Page | null>(null);

  const load = useCallback(() => api.get<Page[]>("/crm/lead-sources/pages").then(({ data }) => setPages(data)).catch(() => setPages([])), []);
  useEffect(() => { load(); }, [load]);
  const changed = () => { load(); onChange(); };

  async function connect() {
    setBusy(true);
    try {
      await api.post("/crm/lead-sources/pages", { pageId, accessToken: token, dealerId: central ? owner || null : undefined, defaultModel: model || null });
      setPageId(""); setToken(""); setModel("");
      toast.success("Page connected — new leads from its forms will come in automatically");
      changed();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Facebook &amp; Instagram pages</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          {central
            ? "Leads from a Seeka page are routed to dealers by PIN code. Connect a page for a dealership and its leads go straight to that dealership."
            : "Leads from your own pages come straight to your dealership (and to a salesperson, if Lead assignment is automatic)."}{" "}
          Instagram lead ads arrive through the Facebook page linked to the Instagram account.
        </p>

        {!appReady ? (
          <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
            {central ? "Set up the Meta app above first." : "The Seeka team hasn't set up Meta lead ads yet — ask them to, then connect your page here."}
          </p>
        ) : (
          <div className="space-y-3 rounded-lg border p-3">
            <p className="text-sm font-medium">Connect a page</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5"><Label htmlFor="mp-id">Page ID</Label><Input id="mp-id" inputMode="numeric" placeholder="e.g. 104512345678901" value={pageId} onChange={(e) => setPageId(e.target.value)} /></div>
              <div className="space-y-1.5 lg:col-span-2"><Label htmlFor="mp-token">Page access token</Label><Input id="mp-token" type="password" autoComplete="off" placeholder="Long-lived page token" value={token} onChange={(e) => setToken(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="mp-model">Model if the form doesn&apos;t ask</Label><Input id="mp-model" placeholder="Optional" value={model} onChange={(e) => setModel(e.target.value)} /></div>
              {central && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Leads go to</Label>
                  <Combobox
                    options={[{ value: "", label: "Seeka (central) — route by PIN" }, ...dealers.map((d) => ({ value: d.id, label: d.name }))]}
                    value={owner}
                    onChange={setOwner}
                    placeholder="Seeka (central) — route by PIN"
                    searchPlaceholder="Search dealerships…"
                  />
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" disabled={busy || !pageId.trim() || token.trim().length < 20} onClick={connect}>{busy ? "Checking with Meta…" : "Connect page"}</Button>
              <span className="text-xs text-muted-foreground">We check the token with Meta and subscribe to the page&apos;s new leads. The token is stored encrypted.</span>
            </div>
          </div>
        )}

        <ul className="divide-y rounded-lg border">
          {pages.map((p) => (
            <li key={p.id} className="p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {p.pageName}
                    {p.lastError ? (
                      <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">Needs attention</Badge>
                    ) : p.active ? (
                      <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">Receiving leads</Badge>
                    ) : (
                      <Badge variant="outline">Paused</Badge>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Page {p.pageId} · {p.owner} · {p.formIds.length ? `${p.formIds.length} form${p.formIds.length === 1 ? "" : "s"}` : "all forms"}
                    {p.defaultModel ? ` · default model ${p.defaultModel}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {p.leads30d} lead{p.leads30d === 1 ? "" : "s"} in 30 days · last {p.lastLeadAt ? fmtDateTime(p.lastLeadAt) : "never"}
                    {p.failed > 0 && <span className="text-rose-600"> · {p.failed} failed</span>}
                  </p>
                  {p.lastError && <p className="mt-1 text-xs text-rose-700">{p.lastError}</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setOpen(open === p.id ? null : p.id)}>Manage</Button>
                  <SyncButton page={p} onDone={changed} />
                </div>
              </div>
              {open === p.id && <PageManage page={p} onChange={changed} onDisconnect={() => setDrop(p)} />}
            </li>
          ))}
          {pages.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">No pages connected yet.</li>}
        </ul>
      </CardContent>

      <ConfirmDialog
        open={!!drop}
        onOpenChange={(v) => !v && setDrop(null)}
        title={<>Disconnect {drop?.pageName}?</>}
        description="New leads from this page will stop coming into the CRM. Leads already captured stay."
        confirmLabel="Disconnect"
        onConfirm={async () => {
          if (!drop) return;
          try {
            await api.delete(`/crm/lead-sources/pages/${drop.id}`);
            toast.success("Page disconnected");
            setDrop(null);
            setOpen(null);
            changed();
          } catch (e) {
            toast.error(errMsg(e));
          }
        }}
      />
    </Card>
  );
}

function SyncButton({ page, onDone }: { page: Page; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={busy || !page.active}
      title="Fetch the last 7 days of leads straight from Meta (in case any were missed)"
      onClick={async () => {
        setBusy(true);
        try {
          const { data } = await api.post<{ found: number; alreadyHad: number; captured: number }>(`/crm/lead-sources/pages/${page.id}/sync`, { days: 7 });
          toast.success(`${data.found} lead${data.found === 1 ? "" : "s"} on Meta · ${data.alreadyHad} already here · ${data.captured} new`);
          onDone();
        } catch (e) {
          toast.error(errMsg(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <RefreshCw className={busy ? "size-4 animate-spin" : "size-4"} /> Fetch missed leads
    </Button>
  );
}

function PageManage({ page, onChange, onDisconnect }: { page: Page; onChange: () => void; onDisconnect: () => void }) {
  const [forms, setForms] = useState<Form[] | null>(null);
  const [picked, setPicked] = useState<string[]>(page.formIds);
  const [model, setModel] = useState(page.defaultModel ?? "");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<Form[]>(`/crm/lead-sources/pages/${page.id}/forms`).then(({ data }) => setForms(data)).catch((e) => { setForms([]); toast.error(errMsg(e)); });
  }, [page.id]);

  async function patch(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    try {
      await api.patch(`/crm/lead-sources/pages/${page.id}`, body);
      toast.success(ok);
      if (body.accessToken) setToken("");
      onChange();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 grid gap-4 rounded-lg bg-muted/30 p-3 lg:grid-cols-2">
      <div className="space-y-2">
        <p className="text-sm font-medium">Which lead forms feed the CRM</p>
        {forms === null ? (
          <p className="text-xs text-muted-foreground">Loading forms from Meta…</p>
        ) : forms.length === 0 ? (
          <p className="text-xs text-muted-foreground">No lead forms found on this page.</p>
        ) : (
          <ul className="space-y-1.5">
            {forms.map((f) => (
              <li key={f.id}>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={picked.includes(f.id)} onCheckedChange={(v) => setPicked((p) => (v === true ? [...p, f.id] : p.filter((x) => x !== f.id)))} />
                  {f.name}
                  <span className="text-xs text-muted-foreground">{f.status.toLowerCase()}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">Tick none to take leads from every form.</p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1.5"><Label htmlFor={`dm-${page.id}`}>Model if the form doesn&apos;t ask</Label><Input id={`dm-${page.id}`} className="w-48 bg-card" value={model} onChange={(e) => setModel(e.target.value)} /></div>
          <Button size="sm" disabled={busy} onClick={() => patch({ formIds: picked, defaultModel: model || null }, "Saved")}>Save</Button>
        </div>
      </div>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor={`tk-${page.id}`}>New page access token</Label>
          <div className="flex gap-2">
            <Input id={`tk-${page.id}`} type="password" autoComplete="off" className="bg-card" placeholder="Paste when the old one expires" value={token} onChange={(e) => setToken(e.target.value)} />
            <Button size="sm" variant="outline" disabled={busy || token.trim().length < 20} onClick={() => patch({ accessToken: token }, "Token updated — failed leads are being fetched again")}>Update</Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => patch({ active: !page.active }, page.active ? "Paused" : "Resumed")}>
            {page.active ? <><Pause className="size-4" /> Pause</> : <><Play className="size-4" /> Resume</>}
          </Button>
          <Button size="sm" variant="outline" className="text-destructive" onClick={onDisconnect}><Unplug className="size-4" /> Disconnect</Button>
        </div>
      </div>
    </div>
  );
}

// ── Incoming Meta leads log ──────────────────────────────────────────────────
const EV_TONE: Record<string, string> = {
  CAPTURED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  SKIPPED: "border-amber-200 bg-amber-50 text-amber-700",
  FAILED: "border-rose-200 bg-rose-50 text-rose-700",
  RECEIVED: "", PROCESSING: "",
};
const EV_LABEL: Record<string, string> = { CAPTURED: "In CRM", SKIPPED: "Skipped", FAILED: "Failed", RECEIVED: "Waiting", PROCESSING: "Working" };

function MetaEvents({ reload, onChange }: { reload: number; onChange: () => void }) {
  const [rows, setRows] = useState<Event[]>([]);
  const [status, setStatus] = useState("all");
  const load = useCallback(() => {
    api.get<Event[]>(`/crm/lead-sources/events${status !== "all" ? `?status=${status}` : ""}`).then(({ data }) => setRows(data)).catch(() => setRows([]));
  }, [status]);
  useEffect(() => { load(); }, [load, reload]);
  if (rows.length === 0 && status === "all") return null;

  async function retry(id: string) {
    try {
      const { data } = await api.post<{ outcome: string }>(`/crm/lead-sources/events/${id}/retry`);
      toast[data.outcome === "CAPTURED" ? "success" : "message"](data.outcome === "CAPTURED" ? "Lead added to the CRM" : `Still ${EV_LABEL[data.outcome]?.toLowerCase() ?? data.outcome} — see the reason`);
      load(); onChange();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm">Recent leads from Meta</CardTitle>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {["CAPTURED", "SKIPPED", "FAILED"].map((s) => <SelectItem key={s} value={s}>{EV_LABEL[s]}</SelectItem>)}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y bg-muted/60 text-left text-xs text-foreground/75">
              <th className="px-4 py-2 font-semibold">Received</th>
              <th className="px-4 py-2 font-semibold">Page</th>
              <th className="px-4 py-2 font-semibold">Result</th>
              <th className="px-4 py-2 font-semibold">Lead / reason</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">{fmtDateTime(r.receivedAt)}</td>
                <td className="px-4 py-2">{r.page}</td>
                <td className="px-4 py-2"><Badge variant="outline" className={EV_TONE[r.status]}>{EV_LABEL[r.status] ?? r.status}</Badge></td>
                <td className="px-4 py-2">
                  {r.leadId ? <a href={`/crm/leads/${r.leadId}`} className="font-mono text-xs text-primary hover:underline">{r.lead}</a> : <span className="text-xs text-muted-foreground">{r.reason}</span>}
                </td>
                <td className="px-4 py-2 text-right">
                  {r.status !== "CAPTURED" && r.status !== "PROCESSING" && (
                    <Button size="sm" variant="ghost" onClick={() => retry(r.id)}><RotateCw className="size-3.5" /> Retry</Button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-muted-foreground">Nothing here.</td></tr>}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

// ── Website / other forms (API keys) ─────────────────────────────────────────
function WebsiteKeys({ central }: { central: boolean }) {
  const origin = useOrigin();
  const { data: dealers = [] } = useDealerOptions();
  const [rows, setRows] = useState<ApiKey[]>([]);
  const [name, setName] = useState("");
  const [source, setSource] = useState("Website");
  const [owner, setOwner] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [drop, setDrop] = useState<ApiKey | null>(null);

  const load = () => api.get<ApiKey[]>("/crm/api-keys").then(({ data }) => setRows(data)).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  async function create() {
    try {
      const { data } = await api.post<{ key: string }>("/crm/api-keys", { name, source, dealerId: central ? owner || null : undefined });
      setFresh(data.key); setName("");
      load();
    } catch (e) { toast.error(errMsg(e)); }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Website &amp; other forms (API keys)</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Your website&apos;s enquiry form sends leads to <code className="rounded bg-muted px-1">POST {origin}/api/public/crm/leads</code> with
          the key in an <code className="rounded bg-muted px-1">x-api-key</code> header. Body: <code className="rounded bg-muted px-1">{"{ name, mobile, email, pinCode, interestedModel, utmSource, utmCampaign, externalRef }"}</code>.
          Send <code>externalRef</code> (the form&apos;s own id) so a re-send never creates a duplicate.
          {!central && " Leads from your dealership's key come straight to you."}
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <Input className="w-48" placeholder="Key name, e.g. Website" value={name} onChange={(e) => setName(e.target.value)} />
          <Select value={source} onValueChange={setSource}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{LEAD_SOURCES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
          </Select>
          {central && (
            <div className="w-64">
              <Combobox
                options={[{ value: "", label: "Seeka (central)" }, ...dealers.map((d) => ({ value: d.id, label: d.name }))]}
                value={owner} onChange={setOwner} placeholder="Seeka (central)" searchPlaceholder="Search dealerships…"
              />
            </div>
          )}
          <Button size="sm" disabled={!name.trim()} onClick={create}><KeyRound className="size-4" />Create key</Button>
        </div>
        {fresh && (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-500/10">
            <p className="font-medium">Copy this key now — it won&apos;t be shown again.</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="truncate rounded bg-background px-2 py-1 text-xs">{fresh}</code>
              <Button size="sm" variant="outline" onClick={() => copy(fresh)}><Copy className="size-4" /></Button>
            </div>
          </div>
        )}
        <ul className="divide-y rounded-lg border text-sm">
          {rows.map((k) => (
            <li key={k.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0">
                <span className="font-medium">{k.name}</span> <span className="font-mono text-xs text-muted-foreground">{k.prefix}…</span>
                <span className="block text-xs text-muted-foreground">
                  {central && `${k.owner} · `}Source “{k.source}” · {k.lastUsedAt ? `last used ${fmtDateTime(k.lastUsedAt)}` : "never used"}
                </span>
              </span>
              {k.active ? (
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setDrop(k)}><Trash2 className="size-3.5" /> Revoke</Button>
              ) : <Badge variant="outline" className="text-[11px]">Revoked</Badge>}
            </li>
          ))}
          {rows.length === 0 && <li className="px-3 py-3 text-muted-foreground">No keys yet.</li>}
        </ul>
      </CardContent>
      <ConfirmDialog
        open={!!drop}
        onOpenChange={(v) => !v && setDrop(null)}
        title={<>Revoke “{drop?.name}”?</>}
        description="Any website or form still using this key will stop sending leads straight away. This can't be undone — you'd create a new key."
        confirmLabel="Revoke key"
        onConfirm={async () => {
          if (!drop) return;
          try {
            const { data } = await api.delete<ApiKey[]>(`/crm/api-keys?id=${drop.id}`);
            setRows(data); setDrop(null); toast.success("Key revoked");
          } catch (e) { toast.error(errMsg(e)); }
        }}
      />
    </Card>
  );
}
