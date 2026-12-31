"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, ArrowRight, BarChart3, Car, CalendarClock, CheckCircle2, ClipboardList, Contact, Flame, MessageSquareWarning, Route, Settings, Truck, UserPlus, Users, Workflow, Inbox, Hourglass, PhoneCall, IdCard, Landmark, PackageCheck, AlarmClock,
} from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { IndiaNetworkMap } from "@/components/india-network-map";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import { InitialsAvatar, JourneySteps, StagePipeline, openRow, timeAgo } from "./ui";
import type { CrmOverview as Overview } from "./overview-schema";

// CRM command centre: read it top to bottom — what needs you now, the key
// numbers, how customers move from enquiry to delivery, today's work, and
// (for central / regional teams) how the dealer network is doing.

const LINKS = [
  { href: "/crm/leads", label: "Leads", icon: Users },
  { href: "/crm/customers", label: "Customers", icon: Contact },
  { href: "/crm/follow-ups", label: "Follow-ups", icon: CalendarClock },
  { href: "/crm/test-drives", label: "Test Drives", icon: Car },
  { href: "/crm/bookings", label: "Bookings", icon: ClipboardList },
  { href: "/crm/complaints", label: "Support Tickets", icon: MessageSquareWarning },
  { href: "/crm/routing", label: "Lead Routing", icon: Route, central: true },
  // A Seeka sales manager gets these too (scoped to their dealers); routing,
  // coverage and settings stay central's.
  { href: "/crm/performance", label: "Dealer Performance", icon: BarChart3, central: true, region: true },
  { href: "/crm/analytics", label: "Network Analytics", icon: BarChart3, central: true, region: true },
  { href: "/crm/coverage", label: "Network Coverage", icon: Workflow, central: true },
  { href: "/crm/settings", label: "CRM Settings", icon: Settings, central: true },
];

const ATTENTION_STYLE = {
  warning: { border: "border-amber-200 dark:border-amber-500/30", icon: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300", count: "text-amber-700 dark:text-amber-300" },
  negative: { border: "border-rose-200 dark:border-rose-500/30", icon: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300", count: "text-rose-700 dark:text-rose-300" },
  positive: { border: "border-emerald-200 dark:border-emerald-500/30", icon: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300", count: "text-emerald-700 dark:text-emerald-300" },
};
const ATTENTION_ICON: Record<string, React.ElementType> = {
  unassigned: Inbox, awaiting: Hourglass, followups: PhoneCall, kyc: IdCard, loans: Landmark, handover: PackageCheck, complaints: AlarmClock,
};
const ACTIVITY_DOT = { lead: "bg-blue-500", booking: "bg-emerald-500", complaint: "bg-rose-500" };
const ACTIVITY_LABEL = { lead: "Lead", booking: "Booking", complaint: "Ticket" };

function CountPill({ n }: { n: number }) {
  return n > 0 ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">{n}</span> : null;
}

export function CrmOverview() {
  const router = useRouter();
  const [days, setDays] = useState("30");
  const [d, setD] = useState<Overview | null>(null);
  useEffect(() => {
    api.get<Overview>(`/crm/overview?days=${days}`).then(({ data }) => setD(data)).catch(() => setD(null));
  }, [days]);

  if (!d) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const network = d.level === "central" || d.level === "region";
  const k = d.kpis;
  const kpis: StatItem[] = [
    { label: "New leads", value: k.leads, icon: UserPlus, color: "blue", href: "/crm/leads", sub: `Last ${d.days} days` },
    { label: "Hot leads", value: k.hot, icon: Flame, tone: k.hot > 0 ? "negative" : "default", href: "/crm/leads", sub: "Buying in 7 days" },
    { label: "Test drives", value: k.testDrives, icon: Car, color: "violet", href: "/crm/test-drives", sub: "Completed" },
    { label: "Bookings", value: k.booked, icon: ClipboardList, color: "teal", href: "/crm/bookings" },
    { label: "Delivered", value: k.delivered, icon: Truck, color: "green", href: "/crm/bookings", sub: `${k.conversionPct}% converted` },
    { label: "Open tickets", value: k.openComplaints, icon: MessageSquareWarning, tone: k.complaintsOverdue > 0 ? "negative" : "default", href: "/crm/complaints", sub: k.complaintsOverdue ? `${k.complaintsOverdue} past SLA` : "Open, within SLA" },
  ];
  const actionable = d.attention.filter((a) => a.count > 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {d.level === "central" ? "Your whole dealer network" : d.level === "region" ? "The dealers you look after" : d.level === "dealer" ? "Your dealership" : "Your leads and customers"} at a glance.
        </p>
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>{["7", "30", "90", "365"].map((x) => <SelectItem key={x} value={x}>Last {x} days</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {/* 1. What needs attention right now — open items as cards, clear ones as quiet chips. */}
      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <span className={cn("flex size-7 items-center justify-center rounded-lg", actionable.length ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700")}>
              {actionable.length ? <AlertTriangle className="size-4" /> : <CheckCircle2 className="size-4" />}
            </span>
            Needs your attention
          </h2>
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", actionable.length ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700")}>
            {actionable.length
              ? `${actionable.reduce((t, a) => t + a.count, 0)} item${actionable.reduce((t, a) => t + a.count, 0) === 1 ? "" : "s"} across ${actionable.length} of ${d.attention.length} checks`
              : `All ${d.attention.length} checks clear`}
          </span>
        </div>
        <CardContent className="space-y-3 p-4">
          {actionable.length === 0 ? (
            <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              <CheckCircle2 className="size-4" /> All caught up — nothing is waiting on you.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {actionable.map((a) => {
                const Icon = ATTENTION_ICON[a.key] ?? AlertTriangle;
                const t = ATTENTION_STYLE[a.tone];
                return (
                  <Link key={a.key} href={a.href} className={cn("group flex items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/40", t.border)}>
                    <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", t.icon)}><Icon className="size-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-2xl leading-none font-bold tabular-nums", t.count)}>{a.count}</span>
                      <span className="mt-1 block text-sm leading-snug font-medium text-foreground/85">{a.label}</span>
                    </span>
                    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <ArrowRight className="size-3.5" />
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
          {d.attention.some((a) => a.count === 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">All clear</span>
              {d.attention.filter((a) => a.count === 0).map((a) => (
                <Link key={a.key} href={a.href} className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                  <CheckCircle2 className="size-3.5 text-emerald-600" />{a.label}
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Key numbers */}
      <StatCards items={kpis} count={6} className="lg:grid-cols-3 xl:grid-cols-6" />

      {/* 3. Customer journey */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Customer journey — from enquiry to delivery</CardTitle>
          <p className="text-xs text-muted-foreground">Leads captured in the last {d.days} days and how far they have got.</p>
        </CardHeader>
        <CardContent><JourneySteps steps={d.journey} /></CardContent>
      </Card>

      {/* 4. Bookings → delivery */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle className="text-sm">Booking to delivery</CardTitle>
            <p className="text-xs text-muted-foreground">
              {d.pipeline.kpis.total} live bookings · {d.pipeline.kpis.inProgress} in progress · {d.pipeline.kpis.readyForDelivery} ready for handover
            </p>
          </div>
          <Link href="/crm/bookings" className="text-xs text-primary hover:underline">Open bookings</Link>
        </CardHeader>
        <CardContent><StagePipeline stages={d.pipeline.stages} total={d.pipeline.kpis.total} hrefFor={(k) => `/crm/bookings?stage=${k}`} /></CardContent>
      </Card>

      {/* 5. Today + recent activity — equal-height cards, lists scroll inside. */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="h-[26rem]">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 border-b pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">Today&apos;s test drives<CountPill n={d.today.testDrives.length} /></CardTitle>
            <Link href="/crm/test-drives" className="text-xs font-medium text-primary hover:underline">View all</Link>
          </CardHeader>
          <CardContent className="scroll-thin min-h-0 flex-1 overflow-y-auto p-0">
            <ul className="h-full divide-y text-sm">
              {d.today.testDrives.map((t) => (
                <li
                  key={t.id}
                  onClick={openRow(router.push, t.leadId ? `/crm/leads/${t.leadId}?tab=testdrives` : null)}
                  className={cn("flex items-center gap-3 px-4 py-2", t.leadId && "cursor-pointer transition-colors hover:bg-accent")}
                >
                  <InitialsAvatar name={t.customer} className="size-8" />
                  <span className="min-w-0 flex-1">
                    {t.leadId ? <Link href={`/crm/leads/${t.leadId}`} className="font-medium hover:underline">{t.customer}</Link> : <span className="font-medium">{t.customer}</span>}
                    <span className="block truncate text-xs text-muted-foreground">{t.model}{t.dealer ? ` · ${t.dealer}` : ""}</span>
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">{fmtDateTime(t.at).split(", ").pop()}</span>
                </li>
              ))}
              {d.today.testDrives.length === 0 && <li className="flex h-full min-h-60 flex-col items-center justify-center gap-1 px-4 text-center text-muted-foreground"><Car className="size-5 opacity-60" />No test drives today.<Link href="/crm/test-drives" className="text-xs font-medium text-primary hover:underline">Schedule one</Link></li>}
            </ul>
          </CardContent>
        </Card>

        <Card className="h-[26rem]">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 border-b pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">Follow-ups due<CountPill n={d.today.followUps.length} /></CardTitle>
            <Link href="/crm/follow-ups" className="text-xs font-medium text-primary hover:underline">View all</Link>
          </CardHeader>
          <CardContent className="scroll-thin min-h-0 flex-1 overflow-y-auto p-0">
            <ul className="h-full divide-y text-sm">
              {d.today.followUps.map((f) => (
                <li
                  key={f.id}
                  onClick={openRow(router.push, `/crm/leads/${f.leadId}?tab=followups`)}
                  className="flex cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-accent"
                >
                  <InitialsAvatar name={f.customer} className="size-8" />
                  <span className="min-w-0 flex-1">
                    <Link href={`/crm/leads/${f.leadId}`} className="font-medium hover:underline">{f.customer}</Link>
                    <span className="block text-xs text-muted-foreground">{f.type ?? "Follow-up"} · {fmtDateTime(f.at)}</span>
                  </span>
                  <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", f.overdue ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700")}>
                    {f.overdue ? "Overdue" : "Today"}
                  </span>
                </li>
              ))}
              {d.today.followUps.length === 0 && <li className="flex h-full min-h-60 flex-col items-center justify-center gap-1 px-4 text-center text-muted-foreground"><CheckCircle2 className="size-5 text-emerald-600" />No follow-ups due.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card className="h-[26rem]">
          <CardHeader className="border-b pb-3"><CardTitle className="text-sm">Latest activity</CardTitle></CardHeader>
          <CardContent className="scroll-thin min-h-0 flex-1 overflow-y-auto p-0">
            <ul className="divide-y text-sm">
              {d.activity.map((a, i) => (
                <li key={i}>
                  <Link href={a.href} className="flex items-start gap-3 px-4 py-2 hover:bg-muted/40">
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", ACTIVITY_DOT[a.kind])} />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{a.who}</span>
                      <span className="block truncate text-xs text-muted-foreground">{ACTIVITY_LABEL[a.kind]} · {a.text}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(a.at)}</span>
                  </Link>
                </li>
              ))}
              {d.activity.length === 0 && <li className="flex min-h-60 items-center justify-center px-4 text-muted-foreground">Nothing yet.</li>}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* 6. Network view — central & regional teams */}
      {network && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-sm">Dealer leaderboard</CardTitle>
              <Link href="/crm/performance" className="text-xs text-primary hover:underline">Dealer performance</Link>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              {d.dealers.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">No dealer has leads in this period yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="p-3 font-medium">Dealer</th>
                      <th className="p-3 text-right font-medium">Leads</th>
                      <th className="p-3 text-right font-medium">Booked</th>
                      <th className="p-3 text-right font-medium">Delivered</th>
                      <th className="p-3 text-right font-medium">Conversion</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.dealers.slice(0, 8).map((x, i) => (
                      <tr key={x.id} className="border-b last:border-0">
                        <td className="p-3">
                          <span className="flex items-center gap-2">
                            <span className="w-4 text-xs text-muted-foreground tabular-nums">{i + 1}</span>
                            <span className="font-medium">{x.name}</span>
                            {x.city && <span className="text-xs text-muted-foreground">· {x.city}</span>}
                          </span>
                        </td>
                        <td className="p-3 text-right tabular-nums">{x.leads}</td>
                        <td className="p-3 text-right tabular-nums">{x.booked}</td>
                        <td className="p-3 text-right tabular-nums">{x.delivered}</td>
                        <td className="p-3 text-right tabular-nums">{x.conversionPct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm">Leads across India</CardTitle></CardHeader>
            <CardContent>
              {d.dealers.some((x) => x.city || x.state)
                ? <IndiaNetworkMap unit="lead" className="mx-auto max-w-xs" dealers={d.dealers.map((x) => ({ id: x.id, name: x.name, city: x.city, state: x.state, vehicles: x.leads }))} />
                : <p className="text-sm text-muted-foreground">Add a city to dealers to see them on the map.</p>}
            </CardContent>
          </Card>
          <div className="lg:col-span-3">
            <CategoryBarChart title="Where leads come from" data={d.sources} emptyMessage="No leads in this period." />
          </div>
        </div>
      )}

      {/* 7. Jump to */}
      <div className="flex flex-wrap gap-2">
        {LINKS.filter((l) => !l.central || d.level === "central" || (d.level === "region" && "region" in l)).map((l) => {
          const Icon = l.icon;
          return (
            <Link key={l.href} href={l.href} className="flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs transition-colors hover:border-primary/40 hover:text-primary">
              <Icon className="size-3.5" />{l.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
