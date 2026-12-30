"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, CalendarCheck, Car, MapPin, MessageCircle, Target } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { TD_STATUS_LABELS } from "@/modules/crm/engagement/schema";
import type { TestDriveDashboard } from "./schema";
import { ChannelIcon, InitialsAvatar } from "@/modules/crm/ui";

function DateTile({ iso }: { iso: string }) {
  const d = new Date(iso);
  return (
    <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
      <span className="text-sm leading-none font-semibold">{d.getDate()}</span>
      <span className="text-[9px] uppercase">{d.toLocaleString("en-IN", { month: "short" })}</span>
    </span>
  );
}
const channelOf = (type: string | null) => {
  const t = (type ?? "").toLowerCase();
  return t.includes("whatsapp") ? "WHATSAPP" : t.includes("sms") ? "SMS" : t.includes("mail") ? "EMAIL" : "CALL";
};

const FUNNEL_TONE = [
  "bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-100",
  "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100",
  "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100",
  "bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-100",
];
const MSG_TONE: Record<string, string> = {
  SENT: "border-emerald-200 bg-emerald-50 text-emerald-700",
  FAILED: "border-rose-200 bg-rose-50 text-rose-700",
  SKIPPED: "",
  QUEUED: "border-amber-200 bg-amber-50 text-amber-700",
};

/** Test drive & follow-up dashboard — sits above the test drive list. */
export function TestDriveDashboardView() {
  const router = useRouter();
  const [days, setDays] = useState("30");
  const [d, setD] = useState<TestDriveDashboard | null>(null);
  useEffect(() => {
    api.get<TestDriveDashboard>(`/crm/test-drives/dashboard?days=${days}`).then(({ data }) => setD(data));
  }, [days]);

  if (!d) return <Skeleton className="h-72 w-full" />;
  const k = d.kpis;
  const kpis: StatItem[] = [
    { label: "Test drives scheduled", value: k.scheduled, icon: CalendarCheck, color: "blue", sub: `Last ${d.days} days` },
    { label: "Completed", value: k.completed, icon: Car, color: "green", sub: `${k.completedPct}% of scheduled` },
    { label: "Follow-ups due", value: k.followUpsDue, icon: BellRing, tone: k.followUpsDue > 0 ? "warning" : "default", sub: "Overdue or within 24 h", href: "/crm/follow-ups" },
    { label: "Messages sent", value: k.messagesSent, icon: MessageCircle, color: "violet", sub: `${k.messagesTotal} logged` },
    { label: "Converted to booking", value: k.booked, icon: Target, color: "teal", sub: `${k.conversionRate}% of completed drives` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Test drive performance</h2>
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>{["7", "30", "90", "365"].map((x) => <SelectItem key={x} value={x}>Last {x} days</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <StatCards items={kpis} count={5} className="lg:grid-cols-5" />

      {/* Test drives per city — today and over the period. */}
      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <h3 className="text-base font-semibold">Test drives by city</h3>
          <span className="text-sm text-muted-foreground">Today · last {d.days} days</span>
        </div>
        <CardContent className="p-3">
          {d.byCity.length === 0 ? (
            <p className="py-3 text-center text-sm text-muted-foreground">No test drives in this period.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {d.byCity.map((c) => (
                <div key={c.city} className="flex min-w-40 flex-1 basis-44 items-center justify-between gap-3 rounded-xl border px-3 py-2.5">
                  <span className="flex items-center gap-2 font-medium"><MapPin className="size-4 text-muted-foreground" />{c.city}</span>
                  <span className="text-right">
                    <span className="block text-lg leading-tight font-bold tabular-nums">{c.today}<span className="ml-1 text-xs font-medium text-muted-foreground">today</span></span>
                    <span className="block text-xs text-muted-foreground tabular-nums">{c.period} in {d.days} days</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="h-[26rem]">
          <CardHeader><CardTitle className="text-sm">Upcoming test drives</CardTitle></CardHeader>
          <CardContent className="scroll-thin min-h-0 flex-1 overflow-y-auto p-0">
            <ul className="divide-y text-sm">
              {d.upcoming.map((t) => (
                <li key={t.id}>
                  {/* The whole row opens the test drive on its lead (else the customer). */}
                  <Link
                    href={t.leadId ? `/crm/leads/${t.leadId}?tab=testdrives` : `/crm/customers/${t.customerId}`}
                    className="flex items-center gap-3 px-4 py-2 transition-colors hover:bg-accent"
                  >
                    <DateTile iso={t.at} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{t.customer}</span>
                      <span className="block truncate text-xs text-muted-foreground">{t.model} · {fmtDateTime(t.at).split(", ").pop()}{t.dealer ? ` · ${t.dealer}` : ""}</span>
                    </span>
                    <Badge variant="outline" className="text-[11px]">{TD_STATUS_LABELS[t.status] ?? t.status}</Badge>
                  </Link>
                </li>
              ))}
              {d.upcoming.length === 0 && <li className="px-4 py-6 text-center text-muted-foreground">Nothing scheduled.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card className="h-[26rem]">
          <CardHeader><CardTitle className="text-sm">Follow-up reminders</CardTitle></CardHeader>
          <CardContent className="scroll-thin min-h-0 flex-1 overflow-y-auto p-0">
            <ul className="divide-y text-sm">
              {d.followUps.map((f) => (
                <li key={f.id}>
                  <Link href={`/crm/leads/${f.leadId}?tab=followups`} className="flex items-center gap-3 px-4 py-2 transition-colors hover:bg-accent">
                    <ChannelIcon channel={channelOf(f.type)} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{f.customer}</span>
                      <span className="block text-xs text-muted-foreground">{f.type ?? "Follow-up"} · {fmtDateTime(f.at)}</span>
                    </span>
                    <Badge variant="outline" className={f.overdue ? "border-rose-200 bg-rose-50 text-rose-700" : "border-amber-200 bg-amber-50 text-amber-700"}>
                      {f.overdue ? "Overdue" : "Due soon"}
                    </Badge>
                  </Link>
                </li>
              ))}
              {d.followUps.length === 0 && <li className="px-4 py-3 text-muted-foreground">No follow-ups due.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card className="h-[26rem]">
          <CardHeader><CardTitle className="text-sm">Conversion funnel</CardTitle></CardHeader>
          <CardContent className="flex-1 space-y-1.5">
            {d.funnel.map((f, i) => (
              <div
                key={f.label}
                className={`mx-auto rounded-md px-3 py-2 text-center ${FUNNEL_TONE[i]}`}
                style={{ width: `${100 - i * 14}%`, clipPath: "polygon(0 0, 100% 0, 94% 100%, 6% 100%)" }}
              >
                <p className="text-xs">{f.label}</p>
                <p className="text-sm font-semibold tabular-nums">{f.count}{i > 0 && <span className="ml-1 text-xs font-normal">({f.pct}%)</span>}</p>
              </div>
            ))}
            <p className="border-t pt-2 text-xs text-muted-foreground">
              Test drive → booking: <span className="font-medium text-foreground">{k.conversionRate}%</span>
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Recent communication log</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {d.recentComms.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No messages yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 font-medium">Channel</th>
                  <th className="p-3 font-medium">Message</th>
                  <th className="p-3 font-medium">Sent at</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {d.recentComms.map((m) => {
                  const href = m.leadId ? `/crm/leads/${m.leadId}?tab=messages` : m.customerId ? `/crm/customers/${m.customerId}` : null;
                  return (
                  <tr
                    key={m.id}
                    className={`border-b last:border-0 ${href ? "cursor-pointer transition-colors hover:bg-accent" : ""}`}
                    onClick={() => href && router.push(href)}
                  >
                    <td className="p-3"><span className="flex items-center gap-2"><InitialsAvatar name={m.customer} className="size-7 text-[11px]" />{href ? <Link href={href} className="hover:underline" onClick={(e) => e.stopPropagation()}>{m.customer}</Link> : m.customer}</span></td>
                    <td className="p-3"><ChannelIcon channel={m.channel} className="size-7" /></td>
                    <td className="max-w-md p-3"><span className="line-clamp-1">{m.body}</span></td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{fmtDateTime(m.at)}</td>
                    <td className="p-3"><Badge variant="outline" className={MSG_TONE[m.status] ?? ""}>{m.status.toLowerCase()}</Badge></td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
