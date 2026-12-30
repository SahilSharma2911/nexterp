"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlarmClock, CalendarCheck, Car, IndianRupee, PackageCheck, Percent, Target, XCircle } from "lucide-react";
import { api } from "@/lib/axios";
import { fmtDateTime, fmtMoney, fmtMoneyShort } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { BackLink } from "@/components/back-link";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { STATUS_LABELS } from "@/modules/crm/leads/schema";
import { BK_STATUS_LABELS } from "@/modules/crm/sales/schema";
import { ACTIVITY_LABELS, TD_STATUS_LABELS } from "@/modules/crm/engagement/schema";
import { errMsg } from "@/modules/crm/use-crm-me";
import { InitialsAvatar, openRow, timeAgo } from "@/modules/crm/ui";

type Detail = {
  days: number;
  person: { id: string; name: string; email: string; active: boolean; role: string | null; dealer: string | null; dealerCode: string | null; since: string };
  kpis: {
    openLeads: number; assigned: number; testDrives: number; bookings: number; delivered: number; lost: number;
    conversion: number; bookedValue: number; overdueFollowUps: number; lastActivityAt: string | null;
  };
  trend: { month: string; leads: number; bookings: number }[];
  byStatus: { status: string; count: number }[];
  openLeads: { id: string; name: string; status: string; temperature: string | null; model: string | null; customer: string; mobile: string; createdAt: string; updatedAt: string }[];
  followUps: { id: string; type: string | null; at: string; leadId: string; customer: string; overdue: boolean }[];
  testDrives: { id: string; model: string; at: string; status: string; leadId: string | null; customer: string }[];
  bookings: { id: string; name: string; model: string; amount: number; status: string; createdAt: string; customer: string }[];
  activities: { id: string; type: string; summary: string | null; at: string; leadId: string | null; by: string | null; customer: string }[];
};

const TEMP_TONE: Record<string, string> = { HOT: "border-rose-200 bg-rose-50 text-rose-700", WARM: "border-amber-200 bg-amber-50 text-amber-700", COLD: "border-sky-200 bg-sky-50 text-sky-700" };

export function SalespersonDetailView({ id }: { id: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const days = sp.get("days") ?? "30";
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.get<Detail>(`/crm/sales-team/${id}?days=${days}`)
      .then(({ data }) => alive && setD(data))
      .catch((e) => alive && setError(errMsg(e, "Salesperson not found")));
    return () => { alive = false; };
  }, [id, days]);

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!d) return <Skeleton className="h-96 w-full" />;
  const k = d.kpis;
  const kpis: StatItem[] = [
    { label: "Open leads", value: k.openLeads, icon: Target, color: "blue" },
    { label: "Test drives done", value: k.testDrives, icon: Car, color: "violet" },
    { label: "Bookings", value: k.bookings, icon: CalendarCheck, color: "green", sub: `${k.assigned} leads handed out` },
    { label: "Lead → booking", value: `${k.conversion}%`, icon: Percent, color: "teal" },
    { label: "Delivered", value: k.delivered, icon: PackageCheck, color: "green" },
    { label: "Value booked", value: k.bookedValue ? fmtMoneyShort(k.bookedValue) : "₹0", icon: IndianRupee, color: "amber" },
    { label: "Lost", value: k.lost, icon: XCircle, tone: k.lost ? "negative" : "default" },
    { label: "Overdue follow-ups", value: k.overdueFollowUps, icon: AlarmClock, tone: k.overdueFollowUps ? "warning" : "default" },
  ];
  const max = Math.max(1, ...d.trend.flatMap((t) => [t.leads, t.bookings]));
  const goLead = (leadId: string | null, tab = "") => (leadId ? `/crm/leads/${leadId}${tab ? `?tab=${tab}` : ""}` : null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackLink fallbackHref="/crm/salespeople" fallbackLabel="Salespeople" />
        <Select value={days} onValueChange={(v) => router.replace(`${pathname}${v === "30" ? "" : `?days=${v}`}`, { scroll: false })}>
          <SelectTrigger className="w-40" aria-label="Period"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["365", "Last 12 months"]].map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 pt-1">
          <InitialsAvatar name={d.person.name} className="size-14 text-base" />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              {d.person.name}
              <Badge variant="outline" className={d.person.active ? "border-emerald-200 bg-emerald-50 text-emerald-700" : ""}>{d.person.active ? "Active" : "Disabled"}</Badge>
            </p>
            <p className="text-sm text-muted-foreground">
              Sales executive · {d.person.dealer ?? "—"}{d.person.dealerCode ? ` (${d.person.dealerCode})` : ""} · {d.person.email}
            </p>
          </div>
          <div className="text-right text-sm text-muted-foreground">
            <p>Login since {fmtDateTime(d.person.since).split(",")[0]}</p>
            <p>Last activity {k.lastActivityAt ? timeAgo(k.lastActivityAt) : "— none yet"}</p>
          </div>
        </CardContent>
      </Card>

      <StatCards items={kpis} count={8} className="lg:grid-cols-4" />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Leads vs bookings — last 6 months</CardTitle>
            <span className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary/40" /> Leads</span>
              <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary" /> Bookings</span>
            </span>
          </CardHeader>
          <CardContent>
            <div className="flex h-44 items-end gap-3">
              {d.trend.map((t) => (
                <div key={t.month} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-36 w-full items-end justify-center gap-1">
                    <div className="w-1/3 rounded-t bg-primary/40" style={{ height: `${(t.leads / max) * 100}%` }} title={`${t.leads} leads`} />
                    <div className="w-1/3 rounded-t bg-primary" style={{ height: `${(t.bookings / max) * 100}%` }} title={`${t.bookings} bookings`} />
                  </div>
                  <span className="text-xs text-muted-foreground">{t.month}</span>
                  <span className="text-[11px] tabular-nums text-muted-foreground">{t.leads} / {t.bookings}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">All their leads by status</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {d.byStatus.sort((a, b) => b.count - a.count).map((r) => {
                const total = d.byStatus.reduce((t, x) => t + x.count, 0);
                return (
                  <li key={r.status} className="flex items-center gap-2">
                    <span className="w-40 truncate">{STATUS_LABELS[r.status as keyof typeof STATUS_LABELS] ?? r.status}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${(r.count / total) * 100}%` }} /></span>
                    <span className="w-8 text-right tabular-nums text-muted-foreground">{r.count}</span>
                  </li>
                );
              })}
              {d.byStatus.length === 0 && <li className="text-muted-foreground">No leads yet.</li>}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="pt-1">
          <Tabs defaultValue="leads">
            <TabsList className="w-full justify-start">
              <TabsTrigger value="leads">Open leads ({d.openLeads.length})</TabsTrigger>
              <TabsTrigger value="upcoming">Upcoming ({d.followUps.length + d.testDrives.length})</TabsTrigger>
              <TabsTrigger value="bookings">Bookings ({d.bookings.length})</TabsTrigger>
              <TabsTrigger value="activity">Recent activity</TabsTrigger>
            </TabsList>

            <TabsContent value="leads">
              <Table empty="No open leads." head={["Lead", "Customer", "Model", "Status", "Temperature", "Last update"]}>
                {d.openLeads.map((l) => (
                  <tr key={l.id} onClick={openRow(router.push, `/crm/leads/${l.id}`)} className="cursor-pointer border-b last:border-0 hover:bg-accent">
                    <td className="p-2"><Link href={`/crm/leads/${l.id}`} className="font-mono text-xs text-primary hover:underline">{l.name}</Link></td>
                    <td className="p-2">{l.customer}<span className="block text-xs text-muted-foreground">{l.mobile}</span></td>
                    <td className="p-2 text-muted-foreground">{l.model ?? "—"}</td>
                    <td className="p-2"><Badge variant="outline" className="text-[11px]">{STATUS_LABELS[l.status as keyof typeof STATUS_LABELS] ?? l.status}</Badge></td>
                    <td className="p-2">{l.temperature ? <Badge variant="outline" className={TEMP_TONE[l.temperature]}>{l.temperature.toLowerCase()}</Badge> : "—"}</td>
                    <td className="p-2 whitespace-nowrap text-muted-foreground">{timeAgo(l.updatedAt)}</td>
                  </tr>
                ))}
              </Table>
            </TabsContent>

            <TabsContent value="upcoming">
              <Table empty="Nothing coming up." head={["When", "What", "Customer", ""]}>
                {[
                  ...d.followUps.map((f) => ({ id: f.id, at: f.at, what: f.type ?? "Follow-up", customer: f.customer, href: goLead(f.leadId, "followups"), tag: f.overdue ? "Overdue" : null })),
                  ...d.testDrives.map((t) => ({ id: t.id, at: t.at, what: `Test drive · ${t.model}`, customer: t.customer, href: goLead(t.leadId, "testdrives"), tag: TD_STATUS_LABELS[t.status] ?? t.status })),
                ]
                  .sort((a, b) => a.at.localeCompare(b.at))
                  .map((x) => (
                    <tr key={x.id} onClick={openRow(router.push, x.href)} className="cursor-pointer border-b last:border-0 hover:bg-accent">
                      <td className="p-2 whitespace-nowrap">{fmtDateTime(x.at)}</td>
                      <td className="p-2">{x.what}</td>
                      <td className="p-2">{x.customer}</td>
                      <td className="p-2">{x.tag && <Badge variant="outline" className={x.tag === "Overdue" ? "border-rose-200 bg-rose-50 text-rose-700" : "text-[11px]"}>{x.tag}</Badge>}</td>
                    </tr>
                  ))}
              </Table>
            </TabsContent>

            <TabsContent value="bookings">
              <Table empty="No bookings yet." head={["Booking", "Customer", "Model", "Amount", "Status", "Booked"]}>
                {d.bookings.map((b) => (
                  <tr key={b.id} onClick={openRow(router.push, `/crm/bookings/${b.id}`)} className="cursor-pointer border-b last:border-0 hover:bg-accent">
                    <td className="p-2"><Link href={`/crm/bookings/${b.id}`} className="font-mono text-xs text-primary hover:underline">{b.name}</Link></td>
                    <td className="p-2">{b.customer}</td>
                    <td className="p-2">{b.model}</td>
                    <td className="p-2 tabular-nums">{fmtMoney(b.amount)}</td>
                    <td className="p-2"><Badge variant="outline" className="text-[11px]">{BK_STATUS_LABELS[b.status] ?? b.status}</Badge></td>
                    <td className="p-2 whitespace-nowrap text-muted-foreground">{fmtDateTime(b.createdAt).split(",")[0]}</td>
                  </tr>
                ))}
              </Table>
            </TabsContent>

            <TabsContent value="activity">
              <Table empty="No activity logged yet." head={["When", "Type", "Customer", "What happened"]}>
                {d.activities.map((a) => (
                  <tr key={a.id} onClick={openRow(router.push, goLead(a.leadId))} className="cursor-pointer border-b last:border-0 hover:bg-accent">
                    <td className="p-2 whitespace-nowrap text-muted-foreground">{fmtDateTime(a.at)}</td>
                    <td className="p-2">{ACTIVITY_LABELS[a.type] ?? a.type}</td>
                    <td className="p-2">{a.customer}</td>
                    <td className="p-2"><span className="line-clamp-2">{a.summary ?? "—"}</span></td>
                  </tr>
                ))}
              </Table>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}

function Table({ head, empty, children }: { head: string[]; empty: string; children: React.ReactNode[] }) {
  if (!children.length) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b text-left text-xs text-muted-foreground">{head.map((h, i) => <th key={i} className="p-2 font-medium">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
