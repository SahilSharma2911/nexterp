"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlarmClock, CalendarCheck, Percent, Search, Target, Users } from "lucide-react";
import { api } from "@/lib/axios";
import { fmtDateTime, fmtMoneyShort } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Combobox } from "@/components/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { useCrmMe } from "@/modules/crm/use-crm-me";
import { InitialsAvatar, ListSkeleton, timeAgo } from "@/modules/crm/ui";

type Row = {
  id: string; name: string; email: string; dealer: string | null; active: boolean;
  openLeads: number; assigned: number; testDrives: number; bookings: number; delivered: number;
  lost: number; conversion: number; bookedValue: number; overdueFollowUps: number; lastActivityAt: string | null;
};
type Data = {
  days: number;
  summary: { salespeople: number; active: number; assigned: number; bookings: number; delivered: number; conversion: number; overdueFollowUps: number };
  rows: Row[];
  dealers: { id: string; name: string }[];
};

const SORTS: [string, string][] = [
  ["bookings", "Most bookings"], ["conversion", "Best conversion"], ["value", "Highest value"],
  ["open", "Most open leads"], ["overdue", "Most overdue follow-ups"], ["name", "Name A–Z"],
];

// Filters live in the URL, so opening a salesperson and pressing Back keeps them.
export function SalespeopleView() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const { data: me } = useCrmMe();
  const days = sp.get("days") ?? "30";
  const dealer = sp.get("dealer") ?? "";
  const status = sp.get("status") ?? "active";
  const sort = sp.get("sort") ?? "bookings";
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [d, setD] = useState<Data | null>(null);

  function set(k: string, v: string, def = "") {
    const next = new URLSearchParams(sp.toString());
    if (!v || v === def) next.delete(k); else next.set(k, v);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  }

  useEffect(() => {
    if (q === (sp.get("q") ?? "")) return;
    const t = setTimeout(() => set("q", q), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const query = sp.toString();
  useEffect(() => {
    const p = new URLSearchParams(query);
    if (!p.get("status")) p.set("status", "active");
    let alive = true;
    api.get<Data>(`/crm/sales-team?${p}`).then(({ data }) => alive && setD(data)).catch(() => alive && setD(null));
    return () => { alive = false; };
  }, [query]);

  const kpis: StatItem[] = d
    ? [
        { label: "Salespeople", value: d.summary.salespeople, icon: Users, color: "blue", sub: `${d.summary.active} active` },
        { label: "Leads handed out", value: d.summary.assigned, icon: Target, color: "violet", sub: `last ${d.days} days` },
        { label: "Bookings", value: d.summary.bookings, icon: CalendarCheck, color: "green", sub: `${d.summary.delivered} delivered` },
        { label: "Lead → booking", value: `${d.summary.conversion}%`, icon: Percent, color: "teal" },
        { label: "Overdue follow-ups", value: d.summary.overdueFollowUps, icon: AlarmClock, tone: d.summary.overdueFollowUps ? "warning" : "default" },
      ]
    : [];

  return (
    <div className="space-y-4">
      <StatCards items={d ? kpis : undefined} loading={!d} count={5} className="lg:grid-cols-5" />
      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1 sm:max-w-xs">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search name / email…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search salespeople" />
          </div>
          <Select value={days} onValueChange={(v) => set("days", v, "30")}>
            <SelectTrigger className="w-36" aria-label="Period"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["365", "Last 12 months"]].map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
          {(me?.level === "central" || me?.level === "region") && d && (
            <div className="w-56">
              <Combobox
                options={[{ value: "", label: "All dealerships" }, ...d.dealers.map((x) => ({ value: x.id, label: x.name }))]}
                value={dealer} onChange={(v) => set("dealer", v)} placeholder="All dealerships" searchPlaceholder="Search dealerships…"
              />
            </div>
          )}
          <Select value={status} onValueChange={(v) => set("status", v, "active")}>
            <SelectTrigger className="w-32" aria-label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="disabled">Disabled</SelectItem>
              <SelectItem value="all">Everyone</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => set("sort", v, "bookings")}>
            <SelectTrigger className="w-52" aria-label="Sort"><SelectValue /></SelectTrigger>
            <SelectContent>{SORTS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <CardContent className="overflow-x-auto p-0">
          {!d ? <ListSkeleton /> : d.rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No sales executives match. Add them under CRM Settings → Team &amp; logins.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/60 text-left text-[12.5px] text-foreground/75">
                  <th className="p-3 font-semibold">Salesperson</th>
                  <th className="p-3 text-right font-semibold">Open leads</th>
                  <th className="p-3 text-right font-semibold">Handed out</th>
                  <th className="p-3 text-right font-semibold">Test drives</th>
                  <th className="p-3 text-right font-semibold">Bookings</th>
                  <th className="p-3 text-right font-semibold">Delivered</th>
                  <th className="p-3 text-right font-semibold">Conversion</th>
                  <th className="p-3 text-right font-semibold">Value booked</th>
                  <th className="p-3 text-right font-semibold">Overdue</th>
                  <th className="p-3 font-semibold">Last activity</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.id} onClick={() => router.push(`/crm/salespeople/${r.id}${days !== "30" ? `?days=${days}` : ""}`)} className="cursor-pointer border-b transition-colors last:border-0 hover:bg-accent">
                    <td className="p-3">
                      <span className="flex items-center gap-2.5">
                        <InitialsAvatar name={r.name} className="size-8" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-2 font-semibold">{r.name}{!r.active && <Badge variant="outline" className="text-[10.5px]">Disabled</Badge>}</span>
                          <span className="block truncate text-xs text-muted-foreground">{r.dealer ?? "—"}</span>
                        </span>
                      </span>
                    </td>
                    <td className="p-3 text-right tabular-nums">{r.openLeads}</td>
                    <td className="p-3 text-right tabular-nums">{r.assigned}</td>
                    <td className="p-3 text-right tabular-nums">{r.testDrives}</td>
                    <td className="p-3 text-right font-semibold tabular-nums">{r.bookings}</td>
                    <td className="p-3 text-right tabular-nums">{r.delivered}</td>
                    <td className="p-3 text-right">
                      <span className="inline-flex items-center gap-2">
                        <span className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-muted sm:block"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(r.conversion, 100)}%` }} /></span>
                        <span className="tabular-nums">{r.conversion}%</span>
                      </span>
                    </td>
                    <td className="p-3 text-right tabular-nums">{r.bookedValue ? fmtMoneyShort(r.bookedValue) : "—"}</td>
                    <td className={`p-3 text-right tabular-nums ${r.overdueFollowUps ? "font-semibold text-rose-600" : ""}`}>{r.overdueFollowUps}</td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground" title={r.lastActivityAt ? fmtDateTime(r.lastActivityAt) : undefined}>
                      {r.lastActivityAt ? timeAgo(r.lastActivityAt) : "None yet"}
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
