"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { TileSelect } from "@/components/tile-select";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { errMsg, useCrmMe } from "@/modules/crm/use-crm-me";

type Settings = {
  dealerId: string; dealer: string; mode: "MANUAL" | "AUTO"; unassigned: number;
  team: { id: string; name: string; open: number }[];
  assigned?: number;
};

const OPTIONS = [
  { value: "MANUAL", label: "Manual", description: "The owner / manager picks a salesperson on each lead." },
  { value: "AUTO", label: "Automatic", description: "Each accepted lead goes to the sales executive with the fewest open leads." },
];

/** CRM Settings → Lead assignment: how a dealership's leads reach its salespeople. */
export function LeadAssignmentCard() {
  const { data: me } = useCrmMe();
  const central = me?.level === "central";
  const { data: dealers = [] } = useDealerOptions();
  const [dealerId, setDealerId] = useState("");
  const [data, setData] = useState<Settings | null>(null);
  const [mode, setMode] = useState<"MANUAL" | "AUTO">("MANUAL");
  const [assignWaiting, setAssignWaiting] = useState(true);
  const [saving, setSaving] = useState(false);

  // Central picks a dealership; a dealer owner / manager always sees their own.
  const query = central ? (dealerId ? `?dealer=${dealerId}` : null) : "";
  useEffect(() => {
    if (query === null) return;
    api
      .get<Settings>(`/crm/settings/lead-assignment${query}`)
      .then(({ data }) => { setData(data); setMode(data.mode); })
      .catch((e) => { setData(null); toast.error(errMsg(e)); });
  }, [query]);

  async function save() {
    if (query === null) return;
    setSaving(true);
    try {
      const { data: next } = await api.put<Settings>(`/crm/settings/lead-assignment${query}`, {
        mode, assignWaiting: mode === "AUTO" && assignWaiting,
      });
      setData(next);
      toast.success(next.assigned ? `Saved — ${next.assigned} waiting lead${next.assigned === 1 ? "" : "s"} handed out` : "Saved");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Lead assignment to salespeople</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          Decides who works a lead once it is with the dealership — a lead from the dealership&apos;s own ads or website,
          one its manager adds, or one Seeka routes to it and it accepts. A lead a salesperson adds stays theirs, and the
          owner / manager can always change the salesperson on the lead.
        </p>

        {central && (
          <div className="max-w-sm">
            <Combobox
              options={dealers.map((d) => ({ value: d.id, label: d.name }))}
              value={dealerId}
              onChange={setDealerId}
              placeholder="Pick a dealership…"
              searchPlaceholder="Search dealerships…"
            />
          </div>
        )}

        {data && (
          <>
            <TileSelect value={mode} onChange={(v) => v && setMode(v as "MANUAL" | "AUTO")} options={OPTIONS} columns={2} />

            {mode === "AUTO" && data.team.length === 0 && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                {data.dealer} has no active sales executive login yet, so leads can&apos;t be auto-assigned — the owner and
                managers will get an alert to assign each one. Add sales executives under Team &amp; logins.
              </p>
            )}
            {mode === "AUTO" && data.mode !== "AUTO" && data.unassigned > 0 && data.team.length > 0 && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={assignWaiting} onCheckedChange={(v) => setAssignWaiting(v === true)} />
                Also hand out the {data.unassigned} lead{data.unassigned === 1 ? "" : "s"} waiting without a salesperson now
              </label>
            )}

            <div className="flex items-center gap-3">
              <Button size="sm" disabled={saving || mode === data.mode} onClick={save}>{saving ? "Saving…" : "Save"}</Button>
              {mode === data.mode && <span className="text-xs text-muted-foreground">{data.dealer} is on {mode === "AUTO" ? "automatic" : "manual"} assignment.</span>}
            </div>

            {data.team.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Sales executives — open leads now (next lead goes to the top one)</p>
                <ul className="divide-y rounded-lg border text-sm">
                  {data.team.map((p, i) => (
                    <li key={p.id} className="flex items-center justify-between px-3 py-2">
                      <span className="flex items-center gap-2">
                        {p.name}
                        {i === 0 && data.mode === "AUTO" && <Badge variant="outline" className="border-primary/30 bg-primary/5 text-[11px] text-primary">Next</Badge>}
                      </span>
                      <span className="tabular-nums text-muted-foreground">{p.open}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
