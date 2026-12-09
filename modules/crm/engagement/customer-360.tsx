"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Users, Car, Activity as ActivityIcon, Bell } from "lucide-react";
import { fmtDateTime } from "@/lib/format";
import { TD_STATUS_LABELS, type Customer360 } from "./schema";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-[11px] text-muted-foreground">{label}</p><p className="text-sm font-medium">{value ?? "—"}</p></div>;
}

export function Customer360View({ customerId }: { customerId: string }) {
  const [d, setD] = useState<Customer360 | null>(null);
  useEffect(() => { api.get<Customer360>(`/crm/customers/${customerId}`).then(({ data }) => setD(data)); }, [customerId]);
  if (!d) return <Skeleton className="h-64 w-full" />;

  const kpis: StatItem[] = [
    { label: "Leads", value: d.counts.leads, icon: Users, color: "blue" },
    { label: "Test drives", value: d.counts.testDrives, icon: Car, color: "violet" },
    { label: "Activities", value: d.counts.activities, icon: ActivityIcon, color: "teal" },
    { label: "Open follow-ups", value: d.counts.openFollowUps, icon: Bell, tone: d.counts.openFollowUps > 0 ? "warning" : "default" },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-sm">{d.customer.name} · {d.customer.code}</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Mobile" value={d.customer.mobile} />
          <Field label="Email" value={d.customer.email} />
          <Field label="City / PIN" value={[d.customer.city, d.customer.pinCode].filter(Boolean).join(" · ") || "—"} />
          <Field label="Acquisition source" value={d.customer.source} />
          <Field label="Since" value={fmtDateTime(d.customer.createdAt)} />
        </CardContent>
      </Card>

      <StatCards items={kpis} count={4} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm">Leads</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y text-sm">
              {d.leads.map((l) => (
                <li key={l.id} className="flex items-center justify-between px-4 py-2">
                  <Link href={`/crm/leads/${l.id}`} className="font-mono text-xs text-primary hover:underline">{l.name}</Link>
                  <span className="flex items-center gap-2 text-muted-foreground">{l.source} · {l.dealer ?? "—"} <Badge variant="outline" className="text-[10px]">{l.status}</Badge></span>
                </li>
              ))}
              {d.leads.length === 0 && <li className="px-4 py-3 text-muted-foreground">No leads.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Test drives</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y text-sm">
              {d.testDrives.map((t) => (
                <li key={t.id} className="flex items-center justify-between px-4 py-2">
                  <span>{t.model}<span className="block text-[11px] text-muted-foreground">{fmtDateTime(t.scheduledAt)}</span></span>
                  <Badge variant="outline" className="text-[10px]">{TD_STATUS_LABELS[t.status] ?? t.status}</Badge>
                </li>
              ))}
              {d.testDrives.length === 0 && <li className="px-4 py-3 text-muted-foreground">No test drives.</li>}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Timeline</CardTitle></CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y text-sm">
            {d.timeline.map((e, i) => (
              <li key={i} className="flex items-start justify-between gap-3 px-4 py-2">
                <span><Badge variant="outline" className="mr-2 text-[10px]">{e.kind}</Badge>{e.text}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{fmtDateTime(e.at)}</span>
              </li>
            ))}
            {d.timeline.length === 0 && <li className="px-4 py-3 text-muted-foreground">No activity yet.</li>}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
