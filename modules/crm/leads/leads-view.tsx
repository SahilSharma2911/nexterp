"use client";

import { useEffect, useState } from "react";
import { FilterChip, InitialsAvatar, ListSkeleton, RowActions } from "@/modules/crm/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { toast } from "sonner";
import { VehicleThumb } from "@/components/vehicle-art";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, Flame, Users, Inbox, CheckCircle2, Hourglass, Eye, UserRound, Copy, Trash2 } from "lucide-react";
import { useCrmMe } from "@/modules/crm/use-crm-me";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ListResponse } from "@/lib/api-list";
import {
  LEAD_CHANNEL_LABELS,
  LEAD_ORIGIN_LABELS,
  ACCEPTANCE_LABELS,
  LEAD_STATUSES,
  STATUS_LABELS,
  type LeadRow,
  type LeadStats,
  type LeadStatus,
} from "./schema";

const TEMP_STYLE: Record<string, string> = {
  HOT: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
  WARM: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  COLD: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
};

// Status pill colour by where the lead is in the journey.
const STATUS_TONE: Partial<Record<LeadStatus, string>> = {
  NEW: "border-blue-200 bg-blue-50 text-blue-700",
  ASSIGNED: "border-blue-200 bg-blue-50 text-blue-700",
  ACCEPTED: "border-sky-200 bg-sky-50 text-sky-700",
  CONTACT_PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  CONTACTED: "border-violet-200 bg-violet-50 text-violet-700",
  INTERESTED: "border-violet-200 bg-violet-50 text-violet-700",
  TEST_DRIVE_SCHEDULED: "border-violet-200 bg-violet-50 text-violet-700",
  TEST_DRIVE_COMPLETED: "border-violet-200 bg-violet-50 text-violet-700",
  QUOTATION_SHARED: "border-orange-200 bg-orange-50 text-orange-700",
  NEGOTIATION: "border-orange-200 bg-orange-50 text-orange-700",
  BOOKING_INITIATED: "border-teal-200 bg-teal-50 text-teal-700",
  CONVERTED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  LOST: "border-rose-200 bg-rose-50 text-rose-700",
  ON_HOLD: "border-slate-200 bg-slate-50 text-slate-600",
};

export function LeadsView() {
  const router = useRouter();
  const sp = useSearchParams();
  const pathname = usePathname();
  const { data: me } = useCrmMe();
  const [stats, setStats] = useState<LeadStats | null>(null);
  const [rows, setRows] = useState<LeadRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [del, setDel] = useState<{ id: string; name: string } | null>(null);
  const [reload, setReload] = useState(0);
  const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => toast.success("Copied"), () => toast.error("Couldn't copy"));
  // Deep links from the overview / notifications land pre-filtered.
  const [status, setStatus] = useState(sp.get("status") ?? "all");
  const [unassigned, setUnassigned] = useState(sp.get("unassigned") === "1");
  const [pending, setPending] = useState(sp.get("pending") === "1");
  const [mine, setMine] = useState(sp.get("mine") === "1");
  const [q, setQ] = useState(sp.get("q") ?? "");
  // Who brought it in (Seeka / the dealership) and how (manual, website, Meta ads).
  const [origin, setOrigin] = useState(sp.get("origin") ?? "all");
  const [channel, setChannel] = useState(sp.get("channel") ?? "all");
  const [converted, setConverted] = useState(sp.get("converted") ?? "all");

  useEffect(() => {
    api.get<LeadStats>("/crm/leads/stats").then(({ data }) => setStats(data));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const params = new URLSearchParams({ page: "1", limit: "50", sort: "createdAt:desc" });
      if (status !== "all") params.set("status", status);
      if (unassigned) params.set("unassigned", "1");
      if (pending) params.set("pending", "1");
      if (mine) params.set("mine", "1");
      if (q) params.set("q", q);
      if (origin !== "all") params.set("origin", origin);
      if (channel !== "all") params.set("channel", channel);
      if (converted !== "all") params.set("converted", converted);
      api.get<ListResponse<LeadRow>>(`/crm/leads?${params}`).then(({ data }) => setRows(data.rows)).catch(() => setRows([])).finally(() => setLoaded(true));
    }, 250);
    return () => clearTimeout(t);
  }, [status, unassigned, pending, mine, q, origin, channel, converted, reload]);

  // Mirror the filters into the URL (replace, not push), so opening a lead and
  // pressing Back returns to this list exactly as it was.
  useEffect(() => {
    const next = new URLSearchParams();
    if (status !== "all") next.set("status", status);
    if (unassigned) next.set("unassigned", "1");
    if (pending) next.set("pending", "1");
    if (mine) next.set("mine", "1");
    if (q) next.set("q", q);
    if (origin !== "all") next.set("origin", origin);
    if (channel !== "all") next.set("channel", channel);
    if (converted !== "all") next.set("converted", converted);
    const qs = next.toString();
    if (qs !== sp.toString()) router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, unassigned, pending, mine, q, origin, channel, converted]);

  const kpis: StatItem[] = stats
    ? [
        { label: "Total leads", value: stats.total, icon: Users, color: "blue" },
        me?.level === "central" || me?.level === "region"
          ? { label: "Unassigned", value: stats.unassigned, icon: Inbox, tone: stats.unassigned > 0 ? "warning" : "default", sub: "no eligible dealer yet" }
          : { label: "Awaiting acceptance", value: stats.pendingAcceptance, icon: Hourglass, tone: stats.pendingAcceptance > 0 ? "warning" : "default", sub: "accept or reject within 24h" },
        { label: "Hot", value: stats.hot, icon: Flame, tone: "negative", sub: `${stats.warm} warm · ${stats.cold} cold` },
        { label: "Delivered (won)", value: stats.converted, icon: CheckCircle2, tone: "positive" },
      ]
    : [];

  return (
    <div className="space-y-4">
      {stats && <StatCards items={kpis} count={4} />}

      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1 sm:max-w-xs">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search name / mobile / lead…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search leads" />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-48" aria-label="Lead status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {LEAD_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={origin} onValueChange={setOrigin}>
            <SelectTrigger className="w-44" aria-label="Brought in by"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Seeka &amp; dealers</SelectItem>
              {Object.entries(LEAD_ORIGIN_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={channel} onValueChange={setChannel}>
            <SelectTrigger className="w-40" aria-label="Channel"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All channels</SelectItem>
              {Object.entries(LEAD_CHANNEL_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={converted} onValueChange={setConverted}>
            <SelectTrigger className="w-48" aria-label="Converted to customer"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Leads &amp; customers</SelectItem>
              <SelectItem value="NO">Not converted yet</SelectItem>
              <SelectItem value="YES">Converted to customer</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex flex-wrap gap-2">
            {(me?.level === "central" || me?.level === "region") && <FilterChip on={unassigned} onClick={() => setUnassigned((v) => !v)}>Unassigned</FilterChip>}
            <FilterChip on={pending} onClick={() => setPending((v) => !v)}>Awaiting acceptance</FilterChip>
            {me && me.level !== "central" && <FilterChip on={mine} onClick={() => setMine((v) => !v)}>My leads</FilterChip>}
          </div>
          {loaded && <span className="ml-auto text-sm text-muted-foreground">{rows.length} lead{rows.length === 1 ? "" : "s"}</span>}
        </div>
        <CardContent className="list-scroll p-0">
          {!loaded ? <ListSkeleton /> : rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No leads match.{" "}
              <Link href="/crm/leads/new" className="text-primary hover:underline">
                Capture a lead
              </Link>
              .
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Lead</th>
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 font-medium">Source</th>
                  <th className="p-3 font-medium">Model</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Temp</th>
                  <th className="p-3 font-medium">Dealer · salesperson</th>
                  <th className="row-actions p-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} onClick={() => router.push(`/crm/leads/${r.id}`)} className="cursor-pointer border-b last:border-0">
                    <td className="p-3">
                      <Link href={`/crm/leads/${r.id}`} onClick={(e) => e.stopPropagation()} className="font-mono text-xs font-semibold text-primary hover:underline">{r.name}</Link>
                    </td>
                    <td className="p-3"><span className="flex items-center gap-2"><InitialsAvatar name={r.customer} className="size-8" /><span><span className="flex items-center gap-1.5 font-semibold text-foreground">{r.customer}{r.isCustomer && <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-[10.5px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400">Customer</Badge>}</span><span className="block text-xs text-muted-foreground">{r.mobile}{r.pinCode ? ` · ${r.pinCode}` : ""}</span></span></span></td>
                    <td className="p-3">
                      <span className="block text-muted-foreground">{r.source}</span>
                      <span className="mt-0.5 flex flex-wrap gap-1">
                        <Badge variant="outline" className={r.origin === "DEALER" ? "border-violet-200 bg-violet-50 text-[10.5px] text-violet-700" : "border-blue-200 bg-blue-50 text-[10.5px] text-blue-700"}>
                          {r.origin === "DEALER" ? "Dealer" : "Seeka"}
                        </Badge>
                        <Badge variant="outline" className="text-[10.5px] font-normal">{LEAD_CHANNEL_LABELS[r.channel] ?? r.channel}</Badge>
                      </span>
                    </td>
                    <td className="p-3 text-muted-foreground">{r.interestedModel ? <span className="flex items-center gap-2"><VehicleThumb model={r.interestedModel} className="size-8" />{r.interestedModel}</span> : "—"}</td>
                    <td className="p-3"><Badge variant="outline" className={STATUS_TONE[r.status as LeadStatus]}>{STATUS_LABELS[r.status as LeadStatus] ?? r.status}</Badge></td>
                    <td className="p-3">{r.temperature ? <Badge variant="outline" className={TEMP_STYLE[r.temperature]}>{r.temperature}</Badge> : "—"}</td>
                    <td className="p-3">
                      {r.dealer ? <span className="font-medium">{r.dealer}</span> : <span className="font-medium text-amber-700">Unassigned</span>}
                      <span className="block text-xs text-muted-foreground">
                        {r.acceptanceStatus === "PENDING" ? ACCEPTANCE_LABELS.PENDING : r.salesperson ?? ""}
                      </span>
                    </td>
                    <td className="row-actions p-2" onClick={(e) => e.stopPropagation()}>
                      <RowActions label={r.name} actions={[
                        { label: "Open lead", icon: Eye, href: `/crm/leads/${r.id}` },
                        { label: "Customer 360", icon: UserRound, href: `/crm/customers/${r.customerId}` },
                        { label: "Copy mobile", icon: Copy, onSelect: () => copy(r.mobile) },
                        { label: "Delete lead", icon: Trash2, destructive: true, separator: true, onSelect: () => setDel({ id: r.id, name: r.name }) },
                      ]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Delete ${del?.name ?? "lead"}?`}
        description="Use this for spam or invalid enquiries. The lead and its follow-ups are removed; the customer record stays."
        confirmLabel="Delete lead"
        onConfirm={async () => {
          await api.delete(`/crm/leads/${del!.id}`);
          toast.success("Lead deleted");
          setDel(null);
          setReload((n) => n + 1);
        }}
      />
    </div>
  );
}
