"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlarmClock, CheckCircle2, Flame, MessageSquareWarning, Timer } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import {
  COMPLAINT_CATEGORY_LABELS, COMPLAINT_PRIORITIES, COMPLAINT_PRIORITY_LABELS, COMPLAINT_STATUSES,
  COMPLAINT_STATUS_LABELS,
} from "@/lib/complaint-rules";
import type { ComplaintList } from "./schema";

export const PRIORITY_TONE: Record<string, string> = {
  CRITICAL: "border-rose-200 bg-rose-50 text-rose-700",
  HIGH: "border-orange-200 bg-orange-50 text-orange-700",
  MEDIUM: "border-amber-200 bg-amber-50 text-amber-700",
  LOW: "",
};
export const STATUS_TONE: Record<string, string> = {
  OPEN: "border-blue-200 bg-blue-50 text-blue-700",
  IN_PROGRESS: "border-amber-200 bg-amber-50 text-amber-700",
  REOPENED: "border-rose-200 bg-rose-50 text-rose-700",
  RESOLVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  CLOSED: "",
};

export function ComplaintsView() {
  const sp = useSearchParams();
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [overdue, setOverdue] = useState(sp.get("overdue") === "1");
  const [search, setSearch] = useState("");
  const [d, setD] = useState<ComplaintList | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      const q = new URLSearchParams({ status, priority, ...(overdue ? { overdue: "1" } : {}), ...(search ? { search } : {}) });
      api.get<ComplaintList>(`/crm/complaints?${q}`).then(({ data }) => setD(data));
    }, 250);
    return () => clearTimeout(t);
  }, [status, priority, overdue, search]);

  if (!d) return <Skeleton className="h-96 w-full" />;
  const kpis: StatItem[] = [
    { label: "Open complaints", value: d.kpis.open, icon: MessageSquareWarning, color: "blue" },
    { label: "Past SLA", value: d.kpis.overdue, icon: AlarmClock, tone: d.kpis.overdue > 0 ? "negative" : "default" },
    { label: "High / critical open", value: d.kpis.critical, icon: Flame, tone: d.kpis.critical > 0 ? "warning" : "default" },
    { label: "Resolved this month", value: d.kpis.resolvedThisMonth, icon: CheckCircle2, color: "green" },
    { label: "Avg. resolution time", value: d.kpis.avgResolutionHours != null ? `${d.kpis.avgResolutionHours} h` : "—", icon: Timer, color: "violet" },
  ];

  return (
    <div className="space-y-4">
      <StatCards items={kpis} count={5} className="lg:grid-cols-5" />
      <div className="flex flex-wrap items-center gap-2">
        <Input className="w-64" placeholder="Search complaint, customer, mobile…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {COMPLAINT_STATUSES.map((s) => <SelectItem key={s} value={s}>{COMPLAINT_STATUS_LABELS[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={priority} onValueChange={setPriority}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All priorities</SelectItem>
            {COMPLAINT_PRIORITIES.map((p) => <SelectItem key={p} value={p}>{COMPLAINT_PRIORITY_LABELS[p]}</SelectItem>)}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={overdue} onCheckedChange={(c) => setOverdue(c === true)} /> Past SLA only
        </label>
      </div>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {d.rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No complaints match.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Complaint</th>
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 font-medium">Issue</th>
                  <th className="p-3 font-medium">Dealer · owner</th>
                  <th className="p-3 font-medium">Priority</th>
                  <th className="p-3 font-medium">Due</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((c) => (
                  <tr key={c.id} className="border-b last:border-0">
                    <td className="p-3">
                      <Link href={`/crm/complaints/${c.id}`} className="font-mono text-xs text-primary hover:underline">{c.name}</Link>
                      <span className="block text-[11px] text-muted-foreground">{fmtDateTime(c.createdAt)}</span>
                    </td>
                    <td className="p-3"><Link href={`/crm/customers/${c.customerId}`} className="hover:underline">{c.customer}</Link></td>
                    <td className="p-3">{c.subject}<span className="block text-[11px] text-muted-foreground">{COMPLAINT_CATEGORY_LABELS[c.category] ?? c.category}</span></td>
                    <td className="p-3 text-muted-foreground">{c.dealer ?? "Central"}{c.assignedTo ? ` · ${c.assignedTo}` : ""}</td>
                    <td className="p-3"><Badge variant="outline" className={PRIORITY_TONE[c.priority]}>{COMPLAINT_PRIORITY_LABELS[c.priority]}</Badge></td>
                    <td className={`p-3 whitespace-nowrap ${c.overdue ? "font-medium text-rose-600" : "text-muted-foreground"}`}>
                      {c.dueAt ? fmtDateTime(c.dueAt) : "—"}{c.overdue && <span className="block text-[11px]">Past SLA</span>}
                    </td>
                    <td className="p-3"><Badge variant="outline" className={STATUS_TONE[c.status]}>{COMPLAINT_STATUS_LABELS[c.status]}</Badge></td>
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
