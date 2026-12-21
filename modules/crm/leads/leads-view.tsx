"use client";

import { useEffect, useState } from "react";
import { InitialsAvatar, ListSkeleton } from "@/modules/crm/ui";
import { VehicleThumb } from "@/components/vehicle-art";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search, Flame, Users, Inbox, CheckCircle2, Hourglass } from "lucide-react";
import { useCrmMe } from "@/modules/crm/use-crm-me";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ListResponse } from "@/lib/api-list";
import {
  ACCEPTANCE_LABELS,
  LEAD_STATUSES,
  STATUS_LABELS,
  type LeadRow,
  type LeadStats,
  type LeadStatus,
} from "./schema";

const TEMP_STYLE: Record<string, string> = {
  HOT: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
  WARM: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  COLD: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
};

export function LeadsView() {
  const sp = useSearchParams();
  const { data: me } = useCrmMe();
  const [stats, setStats] = useState<LeadStats | null>(null);
  const [rows, setRows] = useState<LeadRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  // Deep links from the overview / notifications land pre-filtered.
  const [status, setStatus] = useState(sp.get("status") ?? "all");
  const [unassigned, setUnassigned] = useState(sp.get("unassigned") === "1");
  const [pending, setPending] = useState(sp.get("pending") === "1");
  const [mine, setMine] = useState(sp.get("mine") === "1");
  const [q, setQ] = useState(sp.get("q") ?? "");

  useEffect(() => {
    api.get<LeadStats>("/crm/leads/stats").then(({ data }) => setStats(data));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const params = new URLSearchParams({ page: "1", limit: "50", sort: "createdAt:desc" });
      if (status !== "all") params.set("status", status);
      if (unassigned) params.set("unassigned", "1");
      if (pending) params.set("pending", "1");
      if (mine) params.set("mine", "1");
      if (q) params.set("q", q);
      api.get<ListResponse<LeadRow>>(`/crm/leads?${params}`).then(({ data }) => setRows(data.rows)).catch(() => setRows([])).finally(() => setLoaded(true));
    }, 250);
    return () => clearTimeout(t);
  }, [status, unassigned, pending, mine, q]);

  const kpis: StatItem[] = stats
    ? [
        { label: "Total leads", value: stats.total, icon: Users, color: "blue" },
        me?.level === "central"
          ? { label: "Unassigned", value: stats.unassigned, icon: Inbox, tone: stats.unassigned > 0 ? "warning" : "default", sub: "no eligible dealer yet" }
          : { label: "Awaiting acceptance", value: stats.pendingAcceptance, icon: Hourglass, tone: stats.pendingAcceptance > 0 ? "warning" : "default", sub: "accept or reject within 24h" },
        { label: "Hot", value: stats.hot, icon: Flame, tone: "negative", sub: `${stats.warm} warm · ${stats.cold} cold` },
        { label: "Converted", value: stats.converted, icon: CheckCircle2, tone: "positive" },
      ]
    : [];

  return (
    <div className="space-y-4">
      {stats && <StatCards items={kpis} count={4} />}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative max-w-xs flex-1">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search name / mobile / lead…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {LEAD_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        {me?.level === "central" && (
          <label className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={unassigned} onChange={(e) => setUnassigned(e.target.checked)} /> Unassigned only
          </label>
        )}
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} /> Awaiting acceptance
        </label>
        {me && me.level !== "central" && (
          <label className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> My leads
          </label>
        )}
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          {!loaded ? <ListSkeleton /> : rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No leads match.{" "}
              <Link href="/crm/leads/new" className="text-primary hover:underline">
                Capture a lead
              </Link>
              .
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Lead</th>
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 font-medium">Source</th>
                  <th className="p-3 font-medium">Model</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Temp</th>
                  <th className="p-3 font-medium">Dealer · salesperson</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="p-3">
                      <Link href={`/crm/leads/${r.id}`} className="font-mono text-xs font-medium text-primary hover:underline">{r.name}</Link>
                    </td>
                    <td className="p-3"><span className="flex items-center gap-2"><InitialsAvatar name={r.customer} className="size-8" /><span>{r.customer}<span className="block text-xs text-muted-foreground">{r.mobile}{r.pinCode ? ` · ${r.pinCode}` : ""}</span></span></span></td>
                    <td className="p-3 text-muted-foreground">{r.source}</td>
                    <td className="p-3 text-muted-foreground">{r.interestedModel ? <span className="flex items-center gap-2"><VehicleThumb model={r.interestedModel} className="size-8" />{r.interestedModel}</span> : "—"}</td>
                    <td className="p-3"><Badge variant="outline">{STATUS_LABELS[r.status as LeadStatus] ?? r.status}</Badge></td>
                    <td className="p-3">{r.temperature ? <Badge variant="outline" className={TEMP_STYLE[r.temperature]}>{r.temperature}</Badge> : "—"}</td>
                    <td className="p-3">
                      {r.dealer ?? <span className="text-amber-600">Unassigned</span>}
                      <span className="block text-xs text-muted-foreground">
                        {r.acceptanceStatus === "PENDING" ? ACCEPTANCE_LABELS.PENDING : r.salesperson ?? ""}
                      </span>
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
