"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, Eye, LifeBuoy, Copy, Users, X, UserCheck, CalendarCheck, CircleCheckBig, UserPlus, AlertCircle } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import type { CustomerStats } from "@/lib/services/crm-leads";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Combobox } from "@/components/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import type { ListResponse } from "@/lib/api-list";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { useCrmMe } from "@/modules/crm/use-crm-me";
import { LEAD_ORIGIN_LABELS } from "@/modules/crm/leads/schema";
import { InitialsAvatar, ListSkeleton, RowActions } from "@/modules/crm/ui";

type Row = {
  id: string; code: string; name: string; mobile: string; city: string | null; source: string | null;
  leadCount: number; createdAt: string; stage: "PROSPECT" | "BOOKED" | "BOUGHT"; incomplete: boolean;
};

const STAGE: Record<Row["stage"], { label: string; tone: string }> = {
  PROSPECT: { label: "Not booked yet", tone: "border-blue-200 bg-blue-50 text-blue-700" },
  BOOKED: { label: "Booked", tone: "border-amber-200 bg-amber-50 text-amber-700" },
  BOUGHT: { label: "Bought", tone: "border-emerald-200 bg-emerald-50 text-emerald-700" },
};

// Filters live in the URL, so opening a customer and pressing Back returns to
// the same filtered list (and a filtered view can be shared as a link).
const FILTERS = ["q", "stage", "source", "origin", "dealer", "details", "consent", "days"] as const;
type Filters = Record<(typeof FILTERS)[number], string>;
const ALL = "all";

export function CustomersView() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const { data: me } = useCrmMe();
  const central = me?.level === "central" || me?.level === "region";
  const { data: dealers = [] } = useDealerOptions();

  const f = Object.fromEntries(FILTERS.map((k) => [k, sp.get(k) ?? (k === "q" ? "" : ALL)])) as Filters;
  // The search box updates instantly; the URL (and the fetch) follow after a pause.
  const [q, setQ] = useState(f.q);
  const [sources, setSources] = useState<string[]>([]);
  const [stats, setStats] = useState<CustomerStats | null>(null);
  const [data, setData] = useState<{ rows: Row[]; total: number } | null>(null);

  function setFilter(k: keyof Filters, v: string) {
    const next = new URLSearchParams(sp.toString());
    if (!v || v === ALL) next.delete(k);
    else next.set(k, v);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  }
  const active = FILTERS.filter((k) => k !== "q" && f[k] !== ALL).length;

  useEffect(() => {
    api.get<{ sources: string[] }>("/crm/customers?options=1").then(({ data }) => setSources(data.sources)).catch(() => setSources([]));
    api.get<CustomerStats>("/crm/customers?stats=1").then(({ data }) => setStats(data)).catch(() => setStats(null));
  }, []);

  useEffect(() => {
    if (q === f.q) return;
    const t = setTimeout(() => setFilter("q", q), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const query = sp.toString();
  useEffect(() => {
    const params = new URLSearchParams(query);
    params.set("page", "1");
    params.set("limit", "100");
    params.set("sort", "createdAt:desc");
    let alive = true;
    api
      .get<ListResponse<Row>>(`/crm/customers?${params}`)
      .then(({ data }) => alive && setData({ rows: data.rows, total: data.total }))
      .catch(() => alive && setData({ rows: [], total: 0 }));
    return () => { alive = false; };
  }, [query]);

  const select = (k: keyof Filters, label: string, options: [string, string][], width = "w-40") => (
    <Select value={f[k]} onValueChange={(v) => setFilter(k, v)}>
      <SelectTrigger className={width} aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}</SelectItem>
        {options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  );

  const rows = data?.rows ?? [];
  // Each card is a shortcut: it applies the matching filter to the list below.
  const pct = (n: number) => (stats?.total ? `${Math.round((n / stats.total) * 100)}% of customers` : undefined);
  const kpis: StatItem[] = stats
    ? [
        { label: "Total customers", value: stats.total, icon: Users, color: "blue", sub: `${stats.newThisMonth} new this month`, href: pathname },
        { label: "Not booked yet", value: stats.notBooked, icon: UserCheck, color: "violet", sub: pct(stats.notBooked), href: `${pathname}?stage=PROSPECT` },
        { label: "Booked", value: stats.booked, icon: CalendarCheck, color: "orange", sub: pct(stats.booked), href: `${pathname}?stage=BOOKED` },
        { label: "Bought", value: stats.bought, icon: CircleCheckBig, tone: "positive", sub: pct(stats.bought), href: `${pathname}?stage=BOUGHT` },
        { label: "New this month", value: stats.newThisMonth, icon: UserPlus, color: "teal", sub: "converted or added" },
        { label: "Details incomplete", value: stats.incomplete, icon: AlertCircle, tone: stats.incomplete ? "warning" : "default", sub: "missing email or PIN", href: `${pathname}?details=INCOMPLETE` },
      ]
    : [];
  return (
    <div className="space-y-3">
      <StatCards items={stats ? kpis : undefined} loading={!stats} count={6} className="lg:grid-cols-6" />
      <Card className="gap-0 py-0">
        <div className="space-y-2 border-b p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-56 flex-1 sm:max-w-sm">
              <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Search name / mobile / email / city…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
            </div>
            {select("stage", "All stages", Object.entries(STAGE).map(([k, v]) => [k, v.label]), "w-36")}
            {select("source", "All sources", sources.map((s) => [s, s]))}
            {select("origin", "Seeka & dealers", Object.entries(LEAD_ORIGIN_LABELS), "w-44")}
            {central && (
              <div className="w-52">
                <Combobox
                  options={[{ value: "", label: "All dealerships" }, ...dealers.map((d) => ({ value: d.id, label: d.name }))]}
                  value={f.dealer === ALL ? "" : f.dealer}
                  onChange={(v) => setFilter("dealer", v)}
                  placeholder="All dealerships"
                  searchPlaceholder="Search dealerships…"
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {select("details", "Any details", [["INCOMPLETE", "Details incomplete"], ["COMPLETE", "Details complete"]], "w-44")}
            {select("consent", "Any consent", [["YES", "Consent given"], ["NO", "No consent"]], "w-40")}
            {select("days", "Added any time", [["7", "Added last 7 days"], ["30", "Added last 30 days"], ["90", "Added last 90 days"]], "w-44")}
            {(active > 0 || f.q) && (
              <Button size="sm" variant="ghost" onClick={() => { setQ(""); router.replace(pathname, { scroll: false }); }}>
                <X className="size-4" /> Clear filters
              </Button>
            )}
            {data && <span className="ml-auto text-sm text-muted-foreground">{data.total} customer{data.total === 1 ? "" : "s"}{data.total > rows.length ? ` · showing ${rows.length}` : ""}</span>}
          </div>
        </div>
        <CardContent className="list-scroll p-0">
          {!data ? <ListSkeleton /> : rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              {active || f.q ? "No customers match these filters." : <>No customers yet. <Link href="/crm/customers/new" className="text-primary hover:underline">Add one</Link> or open a lead and convert it.</>}
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/60 text-left text-[12.5px] text-foreground/75">
                  <th className="p-3 font-semibold">Customer</th>
                  <th className="p-3 font-semibold">Mobile</th>
                  <th className="p-3 font-semibold">City</th>
                  <th className="p-3 font-semibold">Source</th>
                  <th className="p-3 font-semibold">Stage</th>
                  <th className="p-3 text-right font-semibold">Leads</th>
                  <th className="p-3 font-semibold">Since</th>
                  <th className="row-actions p-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} onClick={() => router.push(`/crm/customers/${c.id}`)} className="cursor-pointer border-b transition-colors last:border-0 hover:bg-accent">
                    <td className="p-3">
                      <span className="flex items-center gap-2.5">
                        <InitialsAvatar name={c.name} className="size-8" />
                        <span>
                          <Link href={`/crm/customers/${c.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold hover:text-primary hover:underline">{c.name}</Link>
                          <span className="block font-mono text-xs text-muted-foreground">{c.code}</span>
                        </span>
                      </span>
                    </td>
                    <td className="p-3">{c.mobile}</td>
                    <td className="p-3 text-muted-foreground">{c.city ?? "—"}</td>
                    <td className="p-3 text-muted-foreground">{c.source ?? "—"}</td>
                    <td className="p-3">
                      <span className="flex flex-wrap gap-1">
                        <Badge variant="outline" className={STAGE[c.stage].tone}>{STAGE[c.stage].label}</Badge>
                        {c.incomplete && <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700" title="Missing email, mobile or PIN — can't be booked yet">Incomplete</Badge>}
                      </span>
                    </td>
                    <td className="p-3 text-right tabular-nums">{c.leadCount}</td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{fmtDateTime(c.createdAt)}</td>
                    <td className="row-actions p-2" onClick={(e) => e.stopPropagation()}>
                      <RowActions label={c.name} actions={[
                        { label: "Customer 360", icon: Eye, href: `/crm/customers/${c.id}` },
                        { label: "Raise support ticket", icon: LifeBuoy, href: `/crm/complaints/new?customerId=${c.id}` },
                        { label: "Copy mobile", icon: Copy, onSelect: () => navigator.clipboard?.writeText(c.mobile) },
                        { label: "Review duplicates", icon: Users, href: "/crm/customers/duplicates", separator: true },
                      ]} />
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
