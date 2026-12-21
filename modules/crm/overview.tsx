"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users, CalendarClock, Car, ClipboardList, BarChart3, Workflow, Bell, Contact, CheckCircle2, Flame, Inbox, Hourglass, Settings, MessageSquareWarning, Route,
} from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { Skeleton } from "@/components/ui/skeleton";
import type { CrmAnalytics } from "@/lib/services/crm-analytics";

const LINKS = [
  { href: "/crm/leads", label: "Leads", icon: Users, desc: "Capture & pipeline" },
  { href: "/crm/customers", label: "Customers", icon: Contact, desc: "Customer 360" },
  { href: "/crm/follow-ups", label: "Follow-ups", icon: CalendarClock, desc: "Due & overdue" },
  { href: "/crm/test-drives", label: "Test Drives", icon: Car, desc: "Scheduled & done" },
  { href: "/crm/bookings", label: "Bookings", icon: ClipboardList, desc: "Pipeline & delivery" },
  { href: "/crm/complaints", label: "Complaints", icon: MessageSquareWarning, desc: "Customer issues & SLA" },
  { href: "/crm/routing", label: "Lead Routing", icon: Route, desc: "Auto vs manual, assignment time" },
  { href: "/crm/performance", label: "Dealer Performance", icon: BarChart3, desc: "Targets & conversion" },
  { href: "/crm/analytics", label: "Analytics", icon: BarChart3, desc: "Funnel & attribution" },
  { href: "/crm/coverage", label: "Network Coverage", icon: Workflow, desc: "Regions & PIN routing" },
  { href: "/crm/notifications", label: "Notifications", icon: Bell, desc: "CRM events" },
  { href: "/crm/settings", label: "CRM Settings", icon: Settings, desc: "Price master & lead API keys" },
];

export function CrmOverview() {
  const [a, setA] = useState<CrmAnalytics | null>(null);
  useEffect(() => { api.get<CrmAnalytics>("/crm/analytics").then(({ data }) => setA(data)).catch(() => setA(null)); }, []);

  const kpis: StatItem[] = a
    ? [
        { label: "Leads", value: a.totals.leads, icon: Users, color: "blue", href: "/crm/leads" },
        { label: "Converted", value: a.totals.converted, icon: CheckCircle2, tone: "positive", sub: `${a.totals.conversionPct}% conversion` },
        { label: "Hot leads", value: a.totals.hot, icon: Flame, tone: "negative", href: "/crm/leads" },
        { label: "Unassigned", value: a.totals.unassigned, icon: Inbox, tone: a.totals.unassigned > 0 ? "warning" : "default", href: "/crm/leads?unassigned=1" },
        { label: "Awaiting dealer acceptance", value: a.totals.pendingAcceptance, icon: Hourglass, tone: a.totals.pendingAcceptance > 0 ? "warning" : "default", href: "/crm/leads?pending=1" },
      ]
    : [];

  return (
    <div className="space-y-4">
      {a ? (
        <StatCards items={kpis} count={5} className="lg:grid-cols-5" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {LINKS.map((l) => {
          const Icon = l.icon;
          return (
            <Link key={l.href} href={l.href} className="group flex items-center gap-3 rounded-xl border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="size-5" /></span>
              <span>
                <span className="block text-sm font-semibold">{l.label}</span>
                <span className="block text-xs text-muted-foreground">{l.desc}</span>
              </span>
            </Link>
          );
        })}
      </div>

      {a && a.funnel.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <CategoryBarChart title="Lead funnel" data={a.funnel} emptyMessage="No leads yet." />
          <Card>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Top sources</th>
                    <th className="p-3 text-right font-medium">Leads</th>
                    <th className="p-3 text-right font-medium">Conv %</th>
                  </tr>
                </thead>
                <tbody>
                  {a.bySource.slice(0, 6).map((s) => (
                    <tr key={s.source} className="border-b last:border-0">
                      <td className="p-3 font-medium">{s.source}</td>
                      <td className="p-3 text-right tabular-nums">{s.leads}</td>
                      <td className="p-3 text-right tabular-nums">{s.conversionPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
