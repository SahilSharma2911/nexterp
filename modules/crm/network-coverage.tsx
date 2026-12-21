"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, Star } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDealerOptions } from "@/modules/dms/dealers/queries";

type Region = { id: string; code: string; name: string; manager: string | null; active: boolean; territoryCount: number };
type Territory = { id: string; code: string; name: string; regionId: string | null; region: string | null; active: boolean };
type Pin = { id: string; pinCode: string; dealerId: string; dealer: string; territory: string | null; isPrimary: boolean; active: boolean };

import { Textarea } from "@/components/ui/textarea";
import { errMsg } from "@/modules/crm/use-crm-me";

export function NetworkCoverage() {
  const { data: dealers = [] } = useDealerOptions();
  const [regions, setRegions] = useState<Region[]>([]);
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [pins, setPins] = useState<Pin[]>([]);

  // region form
  const [rCode, setRCode] = useState("");
  const [rName, setRName] = useState("");
  const [rMgr, setRMgr] = useState("");
  // territory form
  const [tCode, setTCode] = useState("");
  const [tName, setTName] = useState("");
  const [tRegion, setTRegion] = useState("");
  // pin form
  const [pPin, setPPin] = useState("");
  const [pDealer, setPDealer] = useState("");
  const [pTerr, setPTerr] = useState("");
  const [pPrimary, setPPrimary] = useState(true);
  const [csv, setCsv] = useState("");
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    // Network config is central/region only; swallow a 403 rather than leaving
    // the lists silently empty with no feedback.
    api.get<Region[]>("/crm/regions").then(({ data }) => setRegions(data)).catch(() => setRegions([]));
    api.get<Territory[]>("/crm/territories").then(({ data }) => setTerritories(data)).catch(() => setTerritories([]));
    api.get<Pin[]>("/crm/pin-codes").then(({ data }) => setPins(data)).catch(() => setPins([]));
  }, []);

  async function addRegion() {
    try {
      const { data } = await api.post<Region[]>("/crm/regions", { code: rCode, name: rName, manager: rMgr || null });
      setRegions(data); setRCode(""); setRName(""); setRMgr("");
      toast.success("Region added");
    } catch (e) { toast.error(errMsg(e)); }
  }
  async function delRegion(id: string) {
    try { const { data } = await api.delete<Region[]>(`/crm/regions?id=${id}`); setRegions(data); } catch (e) { toast.error(errMsg(e)); }
  }
  async function addTerritory() {
    try {
      const { data } = await api.post<Territory[]>("/crm/territories", { code: tCode, name: tName, regionId: tRegion || null });
      setTerritories(data); setTCode(""); setTName(""); setTRegion("");
      toast.success("Territory added");
    } catch (e) { toast.error(errMsg(e)); }
  }
  async function delTerritory(id: string) {
    try { const { data } = await api.delete<Territory[]>(`/crm/territories?id=${id}`); setTerritories(data); } catch (e) { toast.error(errMsg(e)); }
  }
  async function addPin() {
    try {
      const { data } = await api.post<Pin[]>("/crm/pin-codes", { pinCode: pPin, dealerId: pDealer, territoryId: pTerr || null, isPrimary: pPrimary });
      setPins(data); setPPin(""); setPDealer(""); setPTerr("");
      toast.success("PIN mapping added");
    } catch (e) { toast.error(errMsg(e)); }
  }
  async function delPin(id: string) {
    try { const { data } = await api.delete<Pin[]>(`/crm/pin-codes?id=${id}`); setPins(data); } catch (e) { toast.error(errMsg(e)); }
  }
  async function makePrimary(id: string) {
    try { const { data } = await api.patch<Pin[]>(`/crm/pin-codes?id=${id}`); setPins(data); toast.success("Primary dealer changed"); } catch (e) { toast.error(errMsg(e)); }
  }
  async function importCsv() {
    setImporting(true);
    try {
      const { data } = await api.post<{ added: number; errors: string[]; rows: Pin[] }>("/crm/pin-codes", { csv });
      setPins(data.rows);
      if (data.errors.length) toast.warning(`${data.added} added · ${data.errors.length} skipped: ${data.errors.slice(0, 3).join("; ")}`);
      else toast.success(`${data.added} PIN mappings added`);
      if (!data.errors.length) setCsv("");
    } catch (e) { toast.error(errMsg(e)); }
    finally { setImporting(false); }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Regions */}
        <Card>
          <CardHeader><CardTitle className="text-sm">Regions</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <Input className="w-24" placeholder="Code" value={rCode} onChange={(e) => setRCode(e.target.value)} />
              <Input className="min-w-32 flex-1" placeholder="Name" value={rName} onChange={(e) => setRName(e.target.value)} />
              <Input className="w-36" placeholder="Manager" value={rMgr} onChange={(e) => setRMgr(e.target.value)} />
              <Button size="sm" onClick={addRegion} disabled={!rCode || !rName}><Plus className="size-4" /></Button>
            </div>
            <ul className="divide-y text-sm">
              {regions.map((r) => (
                <li key={r.id} className="flex items-center justify-between py-1.5">
                  <span><span className="font-mono text-xs">{r.code}</span> · {r.name} {r.manager && <span className="text-muted-foreground">· {r.manager}</span>}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{r.territoryCount} terr.</span>
                    <Button size="icon" variant="ghost" className="size-7" onClick={() => delRegion(r.id)}><Trash2 className="size-3.5" /></Button>
                  </span>
                </li>
              ))}
              {regions.length === 0 && <li className="py-2 text-muted-foreground">No regions yet.</li>}
            </ul>
          </CardContent>
        </Card>

        {/* Territories */}
        <Card>
          <CardHeader><CardTitle className="text-sm">Territories</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <Input className="w-24" placeholder="Code" value={tCode} onChange={(e) => setTCode(e.target.value)} />
              <Input className="min-w-28 flex-1" placeholder="Name" value={tName} onChange={(e) => setTName(e.target.value)} />
              <Select value={tRegion} onValueChange={setTRegion}>
                <SelectTrigger className="w-36"><SelectValue placeholder="Region" /></SelectTrigger>
                <SelectContent>{regions.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
              </Select>
              <Button size="sm" onClick={addTerritory} disabled={!tCode || !tName}><Plus className="size-4" /></Button>
            </div>
            <ul className="divide-y text-sm">
              {territories.map((t) => (
                <li key={t.id} className="flex items-center justify-between py-1.5">
                  <span><span className="font-mono text-xs">{t.code}</span> · {t.name} {t.region && <span className="text-muted-foreground">· {t.region}</span>}</span>
                  <Button size="icon" variant="ghost" className="size-7" onClick={() => delTerritory(t.id)}><Trash2 className="size-3.5" /></Button>
                </li>
              ))}
              {territories.length === 0 && <li className="py-2 text-muted-foreground">No territories yet.</li>}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* PIN mapping */}
      <Card>
        <CardHeader><CardTitle className="text-sm">PIN-code → dealer coverage</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <Input className="w-28" placeholder="PIN code" value={pPin} onChange={(e) => setPPin(e.target.value)} />
            <Combobox
              options={dealers.map((d) => ({ value: d.id, label: d.name }))}
              value={pDealer}
              onChange={setPDealer}
              placeholder="Dealer…"
              searchPlaceholder="Search dealers…"
            />
            <Select value={pTerr} onValueChange={setPTerr}>
              <SelectTrigger className="w-40"><SelectValue placeholder="Territory (optional)" /></SelectTrigger>
              <SelectContent>{territories.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
            </Select>
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={pPrimary} onChange={(e) => setPPrimary(e.target.checked)} /> Primary
            </label>
            <Button size="sm" onClick={addPin} disabled={!pPin || !pDealer}><Plus className="size-4" /> Map</Button>
          </div>
          <details className="rounded-md border p-3">
            <summary className="cursor-pointer text-sm font-medium">Bulk import PIN codes</summary>
            <div className="mt-2 space-y-2">
              <p className="text-xs text-muted-foreground">One mapping per line: <code>PIN,dealer code,primary</code> — e.g. <code>411001,DLR-PUNE-01,yes</code>. A header row is skipped.</p>
              <Textarea rows={5} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={"pin,dealer,primary · 411001,DLR-PUNE-01,yes"} />
              <Button size="sm" disabled={!csv.trim() || importing} onClick={importCsv}>{importing ? "Importing…" : "Import"}</Button>
            </div>
          </details>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-2 font-medium">PIN</th>
                  <th className="p-2 font-medium">Dealer</th>
                  <th className="p-2 font-medium">Territory</th>
                  <th className="p-2 font-medium">Primary</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {pins.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="p-2 font-mono text-xs">{p.pinCode}</td>
                    <td className="p-2">{p.dealer}</td>
                    <td className="p-2 text-muted-foreground">{p.territory ?? "—"}</td>
                    <td className="p-2">{p.isPrimary ? <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"><Star className="mr-1 size-3" />Primary</Badge> : <span className="text-muted-foreground">—</span>}</td>
                    <td className="p-2 text-right whitespace-nowrap">
                      {!p.isPrimary && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => makePrimary(p.id)}>Make primary</Button>}
                      <Button size="icon" variant="ghost" className="size-7" onClick={() => delPin(p.id)} aria-label="Remove mapping"><Trash2 className="size-3.5" /></Button>
                    </td>
                  </tr>
                ))}
                {pins.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-muted-foreground">No PIN mappings yet — map PINs to dealers to enable lead routing.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
