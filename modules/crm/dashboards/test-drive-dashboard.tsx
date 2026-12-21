"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, CalendarCheck, Car, MessageCircle, Target } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { TD_STATUS_LABELS } from "@/modules/crm/engagement/schema";
import type { TestDriveDashboard } from "./schema";

const FUNNEL_TONE = ["bg-blue-500", "bg-emerald-500", "bg-amber-500", "bg-violet-500"];
const MSG_TONE: Record<string, string> = {
  SENT: "border-emerald-200 bg-emerald-50 text-emerald-700",
  FAILED: "border-rose-200 bg-rose-50 text-rose-700",
  SKIPPED: "",
  QUEUED: "border-amber-200 bg-amber-50 text-amber-700",
};

/** Test drive & follow-up dashboard — sits above the test drive list. */
export function TestDriveDashboardView() {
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
    { label: "Messages sent", value: k.messagesSent, icon: MessageCircle, color: "violet", sub: `${k.messagesTotal} logged · WhatsApp / SMS / email` },
    { label: "Converted to booking", value: k.booked, icon: Target, color: "teal", sub: `${k.conversionRate}% of completed drives` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>{["7", "30", "90", "365"].map((x) => <SelectItem key={x} value={x}>Last {x} days</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <StatCards items={kpis} count={5} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-sm">Upcoming test drives</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y text-sm">
              {d.upcoming.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 px-4 py-2">
                  <span>
                    {t.leadId ? <Link href={`/crm/leads/${t.leadId}`} className="font-medium hover:underline">{t.customer}</Link> : <span className="font-medium">{t.customer}</span>}
                    <span className="block text-[11px] text-muted-foreground">{t.model} · {fmtDateTime(t.at)}{t.dealer ? ` · ${t.dealer}` : ""}</span>
                  </span>
                  <Badge variant="outline" className="text-[10px]">{TD_STATUS_LABELS[t.status] ?? t.status}</Badge>
                </li>
              ))}
              {d.upcoming.length === 0 && <li className="px-4 py-3 text-muted-foreground">Nothing scheduled.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Follow-up reminders</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y text-sm">
              {d.followUps.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2 px-4 py-2">
                  <span>
                    <Link href={`/crm/leads/${f.leadId}`} className="font-medium hover:underline">{f.customer}</Link>
                    <span className="block text-[11px] text-muted-foreground">{f.type ?? "Follow-up"} · {fmtDateTime(f.at)}</span>
                  </span>
                  <Badge variant="outline" className={f.overdue ? "border-rose-200 bg-rose-50 text-rose-700" : "border-amber-200 bg-amber-50 text-amber-700"}>
                    {f.overdue ? "Overdue" : "Due soon"}
                  </Badge>
                </li>
              ))}
              {d.followUps.length === 0 && <li className="px-4 py-3 text-muted-foreground">No follow-ups due.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Conversion funnel</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {d.funnel.map((f, i) => (
              <div key={f.label}>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{f.label}</span>
                  <span className="font-medium tabular-nums">{f.count}<span className="ml-1 text-xs text-muted-foreground">({f.pct}%)</span></span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                  <div className={`h-full rounded-full ${FUNNEL_TONE[i]}`} style={{ width: `${Math.max(f.pct, f.count ? 4 : 0)}%` }} />
                </div>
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
                {d.recentComms.map((m) => (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className="p-3">{m.leadId ? <Link href={`/crm/leads/${m.leadId}`} className="hover:underline">{m.customer}</Link> : m.customer}</td>
                    <td className="p-3">{m.channel}</td>
                    <td className="max-w-md p-3"><span className="line-clamp-1">{m.body}</span></td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{fmtDateTime(m.at)}</td>
                    <td className="p-3"><Badge variant="outline" className={MSG_TONE[m.status] ?? ""}>{m.status.toLowerCase()}</Badge></td>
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
