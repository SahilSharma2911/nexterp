"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { fmtDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TileSelect } from "@/components/tile-select";
import { errMsg } from "@/modules/crm/use-crm-me";
import type { RoutingSettings } from "@/lib/services/crm-routing-settings";

type Weights = RoutingSettings["weights"];

const MODES = [
  { value: "SCORE", label: "Score every dealer", description: "When several dealers serve a PIN, each is scored out of 100 and the highest gets the lead." },
  { value: "PRIMARY", label: "Primary dealer first", description: "The PIN's primary dealer gets every lead until it is full (the old rule)." },
];

const FACTORS: { key: keyof Weights; label: string; hint: string }[] = [
  { key: "capacity", label: "Spare capacity", hint: "Open leads against the dealer's lead capacity" },
  { key: "conversion", label: "Conversion", hint: "Leads turned into bookings, last 90 days" },
  { key: "speed", label: "Response speed", hint: "Average hours to accept a lead, last 90 days" },
  { key: "fairShare", label: "Fair share", hint: "Fewest leads from this PIN in the last 7 days" },
  { key: "primary", label: "Primary dealer", hint: "A small edge for the PIN's main dealer" },
];

/** CRM Settings → Lead routing: how Seeka places a lead when several dealers serve its PIN. */
export function LeadRoutingCard() {
  const [saved, setSaved] = useState<RoutingSettings | null>(null);
  const [mode, setMode] = useState<"SCORE" | "PRIMARY">("SCORE");
  const [w, setW] = useState<Weights | null>(null);
  const [cap, setCap] = useState(60);
  const [saving, setSaving] = useState(false);

  const load = (d: RoutingSettings) => { setSaved(d); setMode(d.mode); setW(d.weights); setCap(d.fairCapPct); };
  useEffect(() => {
    api.get<RoutingSettings>("/crm/settings/lead-routing").then(({ data }) => load(data)).catch((e) => toast.error(errMsg(e)));
  }, []);

  if (!saved || !w) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">Loading…</p>;
  const total = Object.values(w).reduce((t, n) => t + n, 0);
  const badTotal = mode === "SCORE" && total !== 100;
  const changed = mode !== saved.mode || cap !== saved.fairCapPct || FACTORS.some((f) => w[f.key] !== saved.weights[f.key]);

  async function save() {
    setSaving(true);
    try {
      const { data } = await api.put<RoutingSettings>("/crm/settings/lead-routing", { mode, weights: w, fairCapPct: cap });
      load(data);
      toast.success("Lead routing saved — new leads use it from now on");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  const num = (v: string, max: number) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Lead routing to dealers</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <p className="text-xs text-muted-foreground">
          Decides which dealer gets a new lead when more than one serves the customer&apos;s PIN code. Dealers that are
          inactive, full, don&apos;t sell the model or already declined the lead are never picked, and a returning customer
          always goes back to the dealer they dealt with. Each lead&apos;s history shows why it went where it did.
        </p>
        <TileSelect value={mode} onChange={(v) => v && setMode(v as "SCORE" | "PRIMARY")} options={MODES} columns={2} />

        {mode === "SCORE" && (
          <>
            <div className="space-y-2">
              <p className="text-sm font-medium">Score weights <span className={badTotal ? "text-destructive" : "text-muted-foreground"}>· total {total} / 100</span></p>
              <ul className="divide-y rounded-lg border">
                {FACTORS.map((f) => (
                  <li key={f.key} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
                    <span className="min-w-0">
                      <Label htmlFor={`rw-${f.key}`} className="text-sm">{f.label}</Label>
                      <span className="block text-xs text-muted-foreground">{f.hint}</span>
                    </span>
                    <Input id={`rw-${f.key}`} type="number" inputMode="numeric" min={0} max={100} className="w-20 text-right tabular-nums" value={w[f.key]} onChange={(e) => setW({ ...w, [f.key]: num(e.target.value, 100) })} />
                  </li>
                ))}
              </ul>
              {badTotal && <p className="text-xs text-destructive">The weights must add up to 100.</p>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
              <span className="min-w-0">
                <Label htmlFor="rw-cap" className="text-sm">Fair-share cap (%)</Label>
                <span className="block text-xs text-muted-foreground">A dealer above this share of a PIN&apos;s leads in the last 7 days is passed over while another dealer can take the lead.</span>
              </span>
              <Input id="rw-cap" type="number" inputMode="numeric" min={10} max={100} className="w-20 text-right tabular-nums" value={cap} onChange={(e) => setCap(num(e.target.value, 100))} />
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" disabled={saving || !changed || badTotal || cap < 10} onClick={save}>{saving ? "Saving…" : "Save"}</Button>
          {saved.updatedAt && <span className="text-xs text-muted-foreground">Last changed by {saved.updatedBy ?? "—"} · {fmtDateTime(saved.updatedAt)}</span>}
        </div>
      </CardContent>
    </Card>
  );
}
