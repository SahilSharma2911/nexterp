"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Hand, Inbox, Shuffle, Timer, Users } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { useCrmMe } from "@/modules/crm/use-crm-me";
import { IndiaNetworkMap } from "@/components/india-network-map";
import { InitialsAvatar, timeAgo, openRow } from "@/modules/crm/ui";
import type { RoutingDashboard } from "./schema";

const TYPE_LABEL: Record<string, string> = { AUTO: "Auto assigned", MANUAL: "Manual", REASSIGN: "Reassigned", UNASSIGNED: "Unassigned" };
const TYPE_TONE: Record<string, string> = {
  AUTO: "border-emerald-200 bg-emerald-50 text-emerald-700",
  MANUAL: "border-amber-200 bg-amber-50 text-amber-700",
  REASSIGN: "border-violet-200 bg-violet-50 text-violet-700",
  UNASSIGNED: "border-rose-200 bg-rose-50 text-rose-700",
};

export function RoutingDashboardView() {
  const router = useRouter();
  const { data: me } = useCrmMe();
  const [days, setDays] = useState("30");
  const [regionId, setRegionId] = useState("all");
  const [regions, setRegions] = useState<{ id: string; name: string }[]>([]);
  const [d, setD] = useState<RoutingDashboard | null>(null);

  useEffect(() => {
    api.get<{ id: string; name: string }[]>("/crm/regions").then(({ data }) => setRegions(Array.isArray(data) ? data : [])).catch(() => setRegions([]));
  }, []);
  useEffect(() => {
    api.get<RoutingDashboard>(`/crm/routing?days=${days}${regionId !== "all" ? `&regionId=${regionId}` : ""}`).then(({ data }) => setD(data));
  }, [days, regionId]);

  if (!d) return <Skeleton className="h-96 w-full" />;
  const k = d.kpis;
  const kpis: StatItem[] = [
    { label: "Leads", value: k.total, icon: Users, color: "blue", sub: `Last ${d.days} days` },
    { label: "Auto assigned", value: k.auto, icon: Shuffle, color: "green", sub: `${k.autoPct}% of leads` },
    { label: "Manual assigned", value: k.manual, icon: Hand, color: "orange", sub: `${k.manualPct}% of leads` },
    { label: "Unassigned", value: k.unassigned, icon: Inbox, tone: k.unassigned > 0 ? "warning" : "default", sub: `${k.unassignedPct}% of leads`, href: "/crm/leads?unassigned=1" },
    { label: "Avg. assignment time", value: k.avgAssign, icon: Timer, color: "violet", sub: "Lead captured → dealer" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            {["7", "30", "90", "365"].map((x) => <SelectItem key={x} value={x}>Last {x} days</SelectItem>)}
          </SelectContent>
        </Select>
        {regions.length > 0 && (
          <Select value={regionId} onValueChange={setRegionId}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All regions</SelectItem>
              {regions.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      <StatCards items={kpis} count={5} className="lg:grid-cols-5" />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-sm">Lead distribution by geography</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {d.regions.map((r) => (
                <span key={r.name} className="rounded-lg border px-3 py-1.5 text-xs">
                  <span className="text-muted-foreground">{r.name}</span> <span className="ml-1 font-semibold tabular-nums">{r.count}</span>
                </span>
              ))}
            </div>
            {d.dealers.some((x) => x.city || x.state)
              ? <IndiaNetworkMap unit="lead" className="mx-auto max-w-sm" dealers={d.dealers.map((x) => ({ id: x.id, name: x.name, city: x.city, state: x.state, vehicles: x.count }))} />
              : <CategoryBarChart title="Leads by region" data={d.regions.map((r) => ({ name: r.name, value: r.count }))} emptyMessage="No leads in this period." />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-sm">Routing criteria</CardTitle>
            {me?.canConfigure && (
              <Button asChild size="sm" variant="outline"><Link href="/crm/coverage">Edit routing rules</Link></Button>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            {d.criteria.map((c) => (
              <div key={c.title}>
                <p className="text-sm font-medium">{c.title}</p>
                <p className="text-xs text-muted-foreground">{c.text}</p>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Dealer acceptance</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Accepted" value={k.accepted} />
            <Row label="Rejected" value={k.rejected} />
            <Row label="Timed out (rerouted)" value={k.timedOut} />
            <Row label="Avg. time to accept" value={k.avgResponse} />
            <div className="border-t pt-2">
              <p className="mb-1 text-xs text-muted-foreground">Top dealers by leads</p>
              {d.dealers.slice(0, 5).map((x) => <Row key={x.name} label={x.name} value={x.count} />)}
              {d.dealers.length === 0 && <p className="text-xs text-muted-foreground">No assigned leads yet.</p>}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Recent routing activity</CardTitle></CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y text-sm">
            {d.recent.map((r) => (
              <li
                key={r.id}
                onClick={openRow(router.push, `/crm/leads/${r.leadId}?tab=assignments`)}
                className="flex cursor-pointer items-start justify-between gap-3 px-4 py-2 transition-colors hover:bg-accent"
              >
                <InitialsAvatar name={r.customer} className="size-8" />
                <span className="min-w-0 flex-1">
                  <Link href={`/crm/leads/${r.leadId}`} className="font-medium hover:underline">{r.customer}</Link>
                  <span className="text-muted-foreground"> · {r.lead}{r.model ? ` · ${r.model}` : ""}</span>
                  <span className="block text-xs text-muted-foreground">
                    {r.dealer ? `→ ${r.dealer}` : "→ unassigned queue"}{r.by ? ` · by ${r.by}` : ""}{r.reason ? ` · ${r.reason}` : ""}{r.response ? ` · ${r.response.toLowerCase().replace("_", " ")}` : ""}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <Badge variant="outline" className={TYPE_TONE[r.type] ?? ""}>{TYPE_LABEL[r.type] ?? r.type}</Badge>
                  <span className="text-xs text-muted-foreground" title={fmtDateTime(r.at)}>{timeAgo(r.at)}</span>
                </span>
              </li>
            ))}
            {d.recent.length === 0 && <li className="px-4 py-3 text-muted-foreground">No routing activity yet.</li>}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}
