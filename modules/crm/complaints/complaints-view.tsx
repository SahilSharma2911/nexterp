"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlarmClock, CheckCircle2, Clock, LifeBuoy, PauseCircle, Search, Star, Eye, UserRound, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { FilterChip, InitialsAvatar, RowActions } from "@/modules/crm/ui";
import { toast } from "sonner";
import { errMsg } from "@/modules/crm/use-crm-me";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import {
  COMPLAINT_CATEGORY_LABELS, COMPLAINT_PRIORITIES, COMPLAINT_PRIORITY_LABELS, COMPLAINT_STATUSES,
  COMPLAINT_STATUS_LABELS, TICKET_STAGE_LABELS, TICKET_TYPES, TICKET_TYPE_LABELS,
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
  WAITING_CUSTOMER: "border-violet-200 bg-violet-50 text-violet-700",
  WAITING_INTERNAL: "border-violet-200 bg-violet-50 text-violet-700",
  RESOLVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  CLOSED: "",
};

export function ComplaintsView() {
  const router = useRouter();
  const sp = useSearchParams();
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [stage, setStage] = useState(sp.get("stage") ?? "all");
  const [type, setType] = useState("all");
  const [overdue, setOverdue] = useState(sp.get("overdue") === "1");
  const [search, setSearch] = useState("");
  const [d, setD] = useState<ComplaintList | null>(null);
  const [reload, setReload] = useState(0);
  async function quick(id: string, body: Record<string, unknown>, ok: string) {
    try { await api.patch(`/crm/complaints/${id}`, body); toast.success(ok); setReload((n) => n + 1); }
    catch (e) { toast.error(errMsg(e)); }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      const q = new URLSearchParams({ status, priority, stage, type, ...(overdue ? { overdue: "1" } : {}), ...(search ? { search } : {}) });
      api.get<ComplaintList>(`/crm/complaints?${q}`).then(({ data }) => setD(data));
    }, 250);
    return () => clearTimeout(t);
  }, [status, priority, stage, type, overdue, search, reload]);

  if (!d) return <Skeleton className="h-96 w-full" />;
  const kpis: StatItem[] = [
    { label: "Open tickets", value: d.kpis.open, icon: LifeBuoy, color: "blue", sub: `${d.kpis.critical} high / critical` },
    { label: "No reply yet", value: d.kpis.firstResponseOverdue, icon: Clock, tone: d.kpis.firstResponseOverdue > 0 ? "negative" : "default", sub: "reply time passed" },
    { label: "Past SLA", value: d.kpis.overdue, icon: AlarmClock, tone: d.kpis.overdue > 0 ? "negative" : "default", sub: "late to resolve" },
    { label: "Waiting", value: d.kpis.waiting, icon: PauseCircle, color: "violet", sub: "SLA paused" },
    { label: "Resolved", value: d.kpis.resolvedThisMonth, icon: CheckCircle2, color: "green", sub: d.kpis.avgResolutionHours != null ? `this month · avg ${d.kpis.avgResolutionHours} h` : "this month" },
    { label: "Rating", value: d.kpis.avgRating != null ? `${d.kpis.avgRating} / 5` : "—", icon: Star, color: "orange", sub: "closed tickets" },
  ];
  const totalOpen = d.byStage.reduce((a, x) => a + x.open, 0);

  return (
    <div className="space-y-4">
      <StatCards items={kpis} count={6} className="lg:grid-cols-3 xl:grid-cols-6" />
      <Card className="gap-0 py-0">
        {/* Where in the journey tickets come from: tabs with open counts. */}
        <div role="tablist" aria-label="Stage" className="flex gap-1 overflow-x-auto border-b px-3 pt-2">
          {[{ stage: "all", open: totalOpen }, ...d.byStage].map((x) => (
            <button
              key={x.stage}
              type="button"
              role="tab"
              aria-selected={stage === x.stage}
              onClick={() => setStage(x.stage)}
              className={cn(
                "-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                stage === x.stage ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {x.stage === "all" ? "All tickets" : TICKET_STAGE_LABELS[x.stage]}
              <span className={cn("rounded-full px-1.5 text-xs tabular-nums", stage === x.stage ? "bg-primary/10" : "bg-muted")}>{x.open}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1 sm:max-w-xs">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search ticket, customer, mobile…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search tickets" />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44" aria-label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="WAITING">Waiting (any)</SelectItem>
              {COMPLAINT_STATUSES.map((s) => <SelectItem key={s} value={s}>{COMPLAINT_STATUS_LABELS[s]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={priority} onValueChange={setPriority}>
            <SelectTrigger className="w-40" aria-label="Priority"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All priorities</SelectItem>
              {COMPLAINT_PRIORITIES.map((p) => <SelectItem key={p} value={p}>{COMPLAINT_PRIORITY_LABELS[p]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-36" aria-label="Type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {TICKET_TYPES.map((t) => <SelectItem key={t} value={t}>{TICKET_TYPE_LABELS[t]}</SelectItem>)}
            </SelectContent>
          </Select>
          <FilterChip on={overdue} onClick={() => setOverdue((v) => !v)}>Overdue only</FilterChip>
          <span className="ml-auto text-sm text-muted-foreground">{d.rows.length} ticket{d.rows.length === 1 ? "" : "s"}</span>
        </div>
        <CardContent className="overflow-x-auto p-0">
          {d.rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No tickets match.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Ticket</th>
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 font-medium">Issue</th>
                  <th className="p-3 font-medium">Dealer · owner</th>
                  <th className="p-3 font-medium">Priority</th>
                  <th className="p-3 font-medium">Due</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="row-actions p-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((c) => (
                  <tr key={c.id} onClick={() => router.push(`/crm/complaints/${c.id}`)} className="cursor-pointer border-b last:border-0">
                    <td className="p-3">
                      <Link href={`/crm/complaints/${c.id}`} onClick={(e) => e.stopPropagation()} className="font-mono text-xs font-semibold text-primary hover:underline">{c.name}</Link>
                      <span className="block text-xs text-muted-foreground">{fmtDateTime(c.createdAt)}</span>
                    </td>
                    <td className="p-3"><span className="flex items-center gap-2"><InitialsAvatar name={c.customer} className="size-8" /><Link href={`/crm/customers/${c.customerId}`} onClick={(e) => e.stopPropagation()} className="font-semibold hover:text-primary hover:underline">{c.customer}</Link></span></td>
                    <td className="p-3"><span className="font-medium">{c.subject}</span><span className="block text-xs text-muted-foreground">{TICKET_TYPE_LABELS[c.ticketType] ?? c.ticketType} · {COMPLAINT_CATEGORY_LABELS[c.category] ?? c.category}{c.stage ? ` · ${TICKET_STAGE_LABELS[c.stage]}` : ""}</span></td>
                    <td className="p-3 text-muted-foreground">{c.dealer ?? "Central"}{c.assignedTo ? ` · ${c.assignedTo}` : ""}</td>
                    <td className="p-3"><Badge variant="outline" className={PRIORITY_TONE[c.priority]}>{COMPLAINT_PRIORITY_LABELS[c.priority]}</Badge></td>
                    <td className={`p-3 whitespace-nowrap ${c.overdue ? "font-medium text-rose-600" : "text-muted-foreground"}`}>
                      {c.dueAt ? fmtDateTime(c.dueAt) : "—"}{c.overdue && <span className="block text-xs">Past SLA</span>}{!c.overdue && c.firstResponseOverdue && <span className="block text-xs font-medium text-rose-600">No response yet</span>}
                    </td>
                    <td className="p-3"><Badge variant="outline" className={STATUS_TONE[c.status]}>{COMPLAINT_STATUS_LABELS[c.status]}</Badge></td>
                    <td className="row-actions p-2" onClick={(e) => e.stopPropagation()}>
                      <RowActions label={c.name} actions={[
                        { label: "Open ticket", icon: Eye, href: `/crm/complaints/${c.id}` },
                        { label: "Customer 360", icon: UserRound, href: `/crm/customers/${c.customerId}` },
                        (c.status === "OPEN" || c.status === "REOPENED") && { label: "Start working", icon: Play, onSelect: () => quick(c.id, { status: "IN_PROGRESS" }, "Picked up") },
                        { label: "Raise another for this customer", icon: LifeBuoy, href: `/crm/complaints/new?customerId=${c.customerId}`, separator: true },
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
