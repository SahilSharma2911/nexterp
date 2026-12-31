"use client";

import { Fragment, useEffect, useState } from "react";
import { Users, CheckCircle2, Car, Target, Truck, Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TARGET_STATUS_LABELS, type TargetStatus } from "@/lib/crm-targets";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox } from "@/components/ui/combobox";
import { errMsg } from "@/modules/crm/use-crm-me";
import { PeriodPicker, periodLabel } from "@/components/period-picker";
import type { CrmPerformance } from "./schema";

function pctTone(n: number) {
  return n >= 20 ? "text-emerald-600" : n > 0 ? "text-amber-600" : "text-muted-foreground";
}
const STATUS_TONE: Record<TargetStatus, string> = {
  ACHIEVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  ON_TRACK: "border-blue-200 bg-blue-50 text-blue-700",
  BEHIND: "border-amber-200 bg-amber-50 text-amber-700",
  MISSED: "border-rose-200 bg-rose-50 text-rose-700",
  NO_TARGET: "text-muted-foreground",
};
const BAR_TONE: Record<TargetStatus, string> = {
  ACHIEVED: "bg-emerald-500", ON_TRACK: "bg-primary", BEHIND: "bg-amber-500", MISSED: "bg-rose-500", NO_TARGET: "bg-muted",
};

/** "actual / target" with the target dimmed; just the actual when there is no target. */
function VsTarget({ actual, target }: { actual: number; target?: number }) {
  return (
    <span className="tabular-nums">
      <span className={cn("font-semibold", target && actual >= target ? "text-emerald-700" : "")}>{actual}</span>
      {target ? <span className="text-muted-foreground"> / {target}</span> : null}
    </span>
  );
}

const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export function PerformanceView() {
  const [data, setData] = useState<CrmPerformance | null>(null);
  const [period, setPeriod] = useState(thisMonth());
  // A day or a year can be viewed; targets are set per month only.
  const monthly = /^\d{4}-\d{2}$/.test(period);
  const shown = periodLabel(period);
  const [tDealer, setTDealer] = useState("");
  const [tLeads, setTLeads] = useState("0");
  const [tTd, setTTd] = useState("0");
  const [tBk, setTBk] = useState("0");
  const [tDel, setTDel] = useState("0");

  async function setManager(dealerId: string, userId: string | null) {
    try {
      const { data } = await api.put<CrmPerformance>(`/crm/performance/sales-manager?period=${period}`, { dealerId, userId });
      setData(data); toast.success(userId ? "Sales manager assigned" : "Sales manager removed");
    } catch (e) { toast.error(errMsg(e)); }
  }
  function editTarget(r: CrmPerformance["dealers"][number]) {
    setTDealer(r.dealerId);
    setTLeads(String(r.target?.leads ?? 0)); setTTd(String(r.target?.testDrives ?? 0));
    setTBk(String(r.target?.bookings ?? 0)); setTDel(String(r.target?.deliveries ?? 0));
  }

  useEffect(() => {
    api.get<CrmPerformance>(`/crm/performance?period=${period}`).then(({ data }) => setData(data)).catch((e) => toast.error(errMsg(e)));
  }, [period]);

  async function saveTarget() {
    if (!tDealer) { toast.error("Pick a dealer"); return; }
    try {
      const { data } = await api.put<CrmPerformance>("/crm/targets", {
        dealerId: tDealer, period, leads: Number(tLeads) || 0, testDrives: Number(tTd) || 0,
        bookings: Number(tBk) || 0, deliveries: Number(tDel) || 0,
      });
      setData(data); setTDealer(""); toast.success("Target saved");
    } catch (e) { toast.error(errMsg(e)); }
  }

  if (!data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-full max-w-md" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  const t = data.totals;
  const kpis: StatItem[] = [
    { label: "Leads", value: t.leads, icon: Users, color: "blue", sub: "this month" },
    { label: "Converted", value: t.converted, icon: CheckCircle2, tone: "positive", sub: `${t.conversionPct}% conversion` },
    { label: "Test drives", value: t.testDrives, icon: Car, color: "violet" },
    { label: "Bookings", value: t.bookings, icon: Target, color: "teal", sub: `${t.activeDealers} active dealers` },
    { label: "Deliveries", value: t.deliveries, icon: Truck, color: "orange" },
    {
      label: "Targets met", value: `${data.targetSummary.achieved} / ${data.targetSummary.withTarget}`, icon: Flag,
      tone: data.targetSummary.behind > 0 ? "warning" : "positive",
      sub: data.targetSummary.withTarget ? `${data.targetSummary.behind} behind` : "no targets set",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <PeriodPicker value={period} onChange={(v) => v && setPeriod(v)} placeholder="Pick a period" />
        {!monthly && <span className="text-xs text-muted-foreground">Targets are set per month — pick a month to set or change them.</span>}
      </div>
      <StatCards items={kpis} count={6} className="lg:grid-cols-3 xl:grid-cols-6" />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Who brought the sale in · {shown}</CardTitle>
          <p className="text-sm text-muted-foreground">Leads Seeka brought in (website, ads, central team) versus the dealerships&apos; own walk-ins and calls — and how many of each were sold.</p>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {([
            ["Seeka brought in", "Website, Google / Facebook ads, central team", t.seeka, "bg-primary"],
            ["Dealers' own", "Walk-ins and calls the dealership captured", t.own, "bg-emerald-500"],
          ] as const).map(([title, sub, x, bar]) => (
            <div key={title} className="rounded-xl border p-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-semibold">{title}</p>
                <p className="text-2xl font-bold tabular-nums">{x.conversionPct}%</p>
              </div>
              <p className="text-xs text-muted-foreground">{sub}</p>
              <div className="mt-3 h-2 rounded-full bg-muted"><div className={cn("h-2 rounded-full", bar)} style={{ width: `${Math.min(x.conversionPct, 100)}%` }} /></div>
              <p className="mt-2 text-sm"><span className="font-semibold tabular-nums">{x.converted}</span> sold of <span className="font-semibold tabular-nums">{x.leads}</span> leads</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Dealer comparison · {shown}</CardTitle></CardHeader>
        <CardContent className="list-scroll p-0">
          {data.dealers.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No dealers to show for this period.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="min-w-44 p-3 font-medium">Dealer</th>
                  <th className="p-3 font-medium">Seeka sales manager</th>
                  <th className="min-w-44 p-3 font-medium">Target ({shown})</th>
                  <th className="p-3 text-right font-medium">Leads</th>
                  <th className="p-3 text-right font-medium">Test drives</th>
                  <th className="p-3 text-right font-medium">Bookings</th>
                  <th className="p-3 text-right font-medium">Deliveries</th>
                  <th className="p-3 text-right font-medium" title="Leads Seeka brought in (website, ads, central team) → sold">Seeka leads → sold</th>
                  <th className="p-3 text-right font-medium" title="The dealership's own walk-ins / calls → sold">Own leads → sold</th>
                  <th className="p-3 text-right font-medium">Accepted / rejected</th>
                  <th className="p-3 text-right font-medium">Avg response</th>
                  <th className="p-3 text-right font-medium">Follow-ups done / overdue</th>
                </tr>
              </thead>
              <tbody>
                {data.dealers.map((r) => (
                  <Fragment key={r.dealerId}>
                  <tr className="border-b last:border-0">
                    <td className="p-3">
                      <span className="font-semibold">{r.dealer}</span>
                      {r.partyType === "DISTRIBUTOR" && <Badge variant="outline" className="ml-2 text-[11px]">Distributor</Badge>}
                    </td>
                    <td className="p-3">
                      {data.canAssignManagers ? (
                        <Select value={r.salesManager?.id ?? "none"} onValueChange={(v) => setManager(r.dealerId, v === "none" ? null : v)}>
                          <SelectTrigger className="h-8 w-44" aria-label={`Sales manager for ${r.dealer}`}><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Not assigned</SelectItem>
                            {data.salesManagers.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                            {data.salesManagers.length === 0 && (
                              <p className="px-2 py-1.5 text-xs text-muted-foreground">No Seeka sales managers yet — add one in CRM Settings → Team &amp; logins.</p>
                            )}
                          </SelectContent>
                        </Select>
                      ) : (r.salesManager?.name ?? <span className="text-muted-foreground">—</span>)}
                    </td>
                    <td className="p-3">
                      {r.progress.status === "NO_TARGET" ? (
                        data.canSetTargets && monthly
                          ? <Button size="sm" variant="outline" className="h-8" onClick={() => (tDealer === r.dealerId ? setTDealer("") : editTarget(r))}>Set target</Button>
                          : <span className="text-muted-foreground">No target</span>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="outline" className={STATUS_TONE[r.progress.status]}>{TARGET_STATUS_LABELS[r.progress.status]}</Badge>
                            <span className="text-xs font-semibold tabular-nums">{r.progress.pct}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-muted">
                            <div className={cn("h-1.5 rounded-full", BAR_TONE[r.progress.status])} style={{ width: `${Math.min(r.progress.pct ?? 0, 100)}%` }} />
                          </div>
                          {data.canSetTargets && monthly && <button type="button" className="text-xs text-primary hover:underline" onClick={() => (tDealer === r.dealerId ? setTDealer("") : editTarget(r))}>Edit target</button>}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right"><VsTarget actual={r.leads} target={r.target?.leads} /></td>
                    <td className="p-3 text-right"><VsTarget actual={r.testDrivesCompleted} target={r.target?.testDrives} /></td>
                    <td className="p-3 text-right"><VsTarget actual={r.bookings} target={r.target?.bookings} /></td>
                    <td className="p-3 text-right"><VsTarget actual={r.deliveries} target={r.target?.deliveries} /></td>
                    <td className="p-3 text-right tabular-nums">
                      <span className="font-semibold">{r.seeka.converted}</span><span className="text-muted-foreground"> / {r.seeka.leads}</span>
                      <span className={`block text-xs font-medium ${pctTone(r.seeka.conversionPct)}`}>{r.seeka.conversionPct}%</span>
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      <span className="font-semibold">{r.own.converted}</span><span className="text-muted-foreground"> / {r.own.leads}</span>
                      <span className={`block text-xs font-medium ${pctTone(r.own.conversionPct)}`}>{r.own.conversionPct}%</span>
                    </td>
                    <td className="p-3 text-right tabular-nums">{r.accepted} / <span className={r.rejected ? "text-rose-600" : ""}>{r.rejected}</span></td>
                    <td className="p-3 text-right tabular-nums">{r.avgResponseHours == null ? "—" : `${r.avgResponseHours}h`}</td>
                    <td className="p-3 text-right tabular-nums">{r.followUpsCompleted} / {r.overdueFollowUps > 0 ? <span className="text-amber-600">{r.overdueFollowUps}</span> : 0}</td>
                  </tr>
                  {tDealer === r.dealerId && (
                    <tr className="border-b bg-primary/[0.03]">
                      <td colSpan={99} className="p-3">
                        <div className="flex flex-wrap items-end gap-3">
                          <p className="w-full text-sm font-medium">Target for {r.dealer} · {shown}</p>
                          <div className="space-y-1"><Label htmlFor="t-leads" className="text-xs">Leads</Label><Input id="t-leads" type="number" min={0} className="w-28 bg-card" value={tLeads} onChange={(e) => setTLeads(e.target.value)} /></div>
                          <div className="space-y-1"><Label htmlFor="t-td" className="text-xs">Test drives</Label><Input id="t-td" type="number" min={0} className="w-28 bg-card" value={tTd} onChange={(e) => setTTd(e.target.value)} /></div>
                          <div className="space-y-1"><Label htmlFor="t-bk" className="text-xs">Bookings</Label><Input id="t-bk" type="number" min={0} className="w-28 bg-card" value={tBk} onChange={(e) => setTBk(e.target.value)} /></div>
                          <div className="space-y-1"><Label htmlFor="t-del" className="text-xs">Deliveries</Label><Input id="t-del" type="number" min={0} className="w-28 bg-card" value={tDel} onChange={(e) => setTDel(e.target.value)} /></div>
                          <Button size="sm" className="h-9" onClick={saveTarget}>Save target</Button>
                          <Button size="sm" variant="ghost" className="h-9" onClick={() => setTDealer("")}>Cancel</Button>
                        </div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">All figures are for the selected month only, so they compare like-for-like with that month&apos;s targets. Test drives count completed drives. “On track” means the dealer is at least as far through its target as through the month.</p>
    </div>
  );
}
