"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeft, Car, CalendarClock, ClipboardList, FileText, Flame, Mail, NotebookPen, Phone, Sparkles, UserCheck, Activity,
} from "lucide-react";
import { api } from "@/lib/axios";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { FilterChip } from "@/modules/crm/ui";
import type { HistoryItem, HistoryKind } from "@/lib/services/crm-lead-history";

// Everything that happened on a lead, newest first — the same visual language as
// the Customer 360 activity log (tinted icon disc, date chip, what + who).

const KIND: Record<HistoryKind, { icon: React.ElementType; tint: string }> = {
  CREATED: { icon: Sparkles, tint: "bg-blue-50 text-blue-600 ring-blue-50/60" },
  CALL: { icon: Phone, tint: "bg-blue-50 text-blue-600 ring-blue-50/60" },
  NOTE: { icon: NotebookPen, tint: "bg-slate-100 text-slate-600 ring-slate-100/60" },
  MESSAGE: { icon: Mail, tint: "bg-emerald-50 text-emerald-600 ring-emerald-50/60" },
  FOLLOW_UP: { icon: CalendarClock, tint: "bg-amber-50 text-amber-600 ring-amber-50/60" },
  TEST_DRIVE: { icon: Car, tint: "bg-violet-50 text-violet-600 ring-violet-50/60" },
  QUOTATION: { icon: FileText, tint: "bg-cyan-50 text-cyan-600 ring-cyan-50/60" },
  BOOKING: { icon: ClipboardList, tint: "bg-teal-50 text-teal-600 ring-teal-50/60" },
  ASSIGNMENT: { icon: ArrowRightLeft, tint: "bg-indigo-50 text-indigo-600 ring-indigo-50/60" },
  SALESPERSON: { icon: UserCheck, tint: "bg-orange-50 text-orange-600 ring-orange-50/60" },
  STATUS: { icon: Activity, tint: "bg-purple-50 text-purple-600 ring-purple-50/60" },
  TEMPERATURE: { icon: Flame, tint: "bg-rose-50 text-rose-600 ring-rose-50/60" },
};

// Same groups as HISTORY_GROUPS on the server (kept here so the client bundle doesn't import the service).
const FILTERS: { key: string; label: string; kinds: HistoryKind[] | null }[] = [
  { key: "all", label: "All", kinds: null },
  { key: "comms", label: "Calls & messages", kinds: ["CALL", "NOTE", "MESSAGE"] },
  { key: "testdrives", label: "Test drives", kinds: ["TEST_DRIVE"] },
  { key: "followups", label: "Follow-ups", kinds: ["FOLLOW_UP"] },
  { key: "sales", label: "Sales", kinds: ["QUOTATION", "BOOKING"] },
  { key: "assignments", label: "Assignments", kinds: ["ASSIGNMENT", "SALESPERSON"] },
  { key: "changes", label: "Changes", kinds: ["CREATED", "STATUS", "TEMPERATURE"] },
];

const TONE: Record<string, string> = {
  SENT: "border-emerald-200 bg-emerald-50 text-emerald-700",
  FAILED: "border-rose-200 bg-rose-50 text-rose-700",
  SKIPPED: "border-amber-200 bg-amber-50 text-amber-700",
  MISSED: "border-rose-200 bg-rose-50 text-rose-700",
};
const TONE_LABEL: Record<string, string> = { SENT: "Sent", FAILED: "Failed", SKIPPED: "Not sent", MISSED: "Missed" };

export function LeadHistory({ leadId }: { leadId: string }) {
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    let alive = true;
    api.get<HistoryItem[]>(`/crm/leads/${leadId}/history`)
      .then(({ data }) => alive && setItems(data))
      .catch(() => alive && setError(true));
    return () => { alive = false; };
  }, [leadId]);

  if (error) return <p className="py-6 text-center text-sm text-muted-foreground">Couldn&apos;t load the history.</p>;
  if (!items) return <Skeleton className="h-48 w-full" />;
  const kinds = FILTERS.find((f) => f.key === filter)?.kinds ?? null;
  const shown = kinds ? items.filter((i) => kinds.includes(i.kind)) : items;
  const count = (k: HistoryKind[] | null) => (k ? items.filter((i) => k.includes(i.kind)).length : items.length);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <FilterChip key={f.key} on={filter === f.key} onClick={() => setFilter(f.key)}>
            {f.label} <span className="ml-1 tabular-nums opacity-60">{count(f.kinds)}</span>
          </FilterChip>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nothing here yet.</p>
      ) : (
        <ol className="space-y-6">
          {shown.map((e, i) => {
            const k = KIND[e.kind];
            const Icon = k.icon;
            const body = (
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {e.title}
                  {e.tone && <Badge variant="outline" className={cn("text-[10.5px] font-medium", TONE[e.tone])}>{TONE_LABEL[e.tone]}</Badge>}
                </span>
                {(e.detail || e.by) && (
                  <span className="block text-xs text-muted-foreground">
                    {e.detail}
                    {e.by ? `${e.detail ? " · " : ""}by ${e.by}` : ""}
                    <span className="sm:hidden"> · {fmtDateTime(e.at)}</span>
                  </span>
                )}
                {e.recordingUrl && (
                  <span className="mt-1.5 flex flex-wrap items-center gap-2">
                    <audio controls preload="none" src={e.recordingUrl} className="h-9 max-w-full" />
                    <a href={e.recordingUrl} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">Download recording</a>
                  </span>
                )}
              </span>
            );
            return (
              <li key={e.id} className="relative flex items-start gap-4">
                {i < shown.length - 1 && <span className="absolute top-11 bottom-[-24px] left-[22px] w-px bg-border" aria-hidden />}
                <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full ring-4", k.tint)}>
                  <Icon className="size-[18px]" />
                </span>
                <span className="mt-1.5 hidden w-28 shrink-0 rounded-md border bg-card px-2 py-1.5 text-center text-[11px] leading-tight text-muted-foreground tabular-nums sm:block">
                  {fmtDateTime(e.at)}
                </span>
                {e.link ? <Link href={e.link} className="min-w-0 flex-1 pt-1 hover:[&_span]:underline-offset-2">{body}</Link> : <span className="min-w-0 flex-1 pt-1">{body}</span>}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
