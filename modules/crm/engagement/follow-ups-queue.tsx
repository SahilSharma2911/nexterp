"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { InitialsAvatar, openRow } from "@/modules/crm/ui";
import { Check, Plus, StickyNote } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PeriodPicker } from "@/components/period-picker";
import { fmtDateTime } from "@/lib/format";
import { errMsg, useCrmMe } from "@/modules/crm/use-crm-me";
import type { FollowUpRow } from "./schema";
import { CrmCalendar } from "./crm-calendar";

const SCOPES: { key: string; label: string }[] = [
  { key: "today", label: "Due today" },
  { key: "overdue", label: "Overdue" },
  { key: "pending", label: "All pending" },
  { key: "done", label: "Done" },
  { key: "all", label: "All" },
];

export function FollowUpsQueue() {
  const router = useRouter();
  const { data: me } = useCrmMe();
  const [view, setView] = useState<"list" | "calendar">("list");
  const [scope, setScope] = useState("today");
  const [mine, setMine] = useState(false);
  const [month, setMonth] = useState("");
  const [rows, setRows] = useState<FollowUpRow[]>([]);
  const load = () =>
    api.get<FollowUpRow[]>(`/crm/follow-ups?scope=${scope}${mine ? "&mine=1" : ""}${month ? `&period=${month}` : ""}`).then(({ data }) => setRows(data)).catch(() => setRows([]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [scope, mine, month]);

  // A quick note on a follow-up row — saved on the lead's timeline (and its history).
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  async function saveNote(f: FollowUpRow) {
    if (!note.trim()) { toast.error("Write the note first."); return; }
    setSaving(true);
    try {
      await api.post("/crm/activities", { customerId: f.customerId, leadId: f.leadId, type: "NOTE", summary: note.trim() });
      toast.success("Note added");
      setNoteFor(null); setNote("");
    } catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  }

  async function complete(id: string) {
    try { await api.patch(`/crm/follow-ups/${id}`, { action: "complete" }); toast.success("Completed"); load(); }
    catch (e) { toast.error(errMsg(e)); }
  }

  const toggle = (
    <div className="flex rounded-lg border p-0.5">
      <Button size="sm" variant={view === "list" ? "secondary" : "ghost"} onClick={() => setView("list")}>List</Button>
      <Button size="sm" variant={view === "calendar" ? "secondary" : "ghost"} onClick={() => setView("calendar")}>Calendar</Button>
    </div>
  );
  if (view === "calendar")
    return (
      <div className="space-y-3">
        <div className="flex justify-end">{toggle}</div>
        <CrmCalendar />
      </div>
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {toggle}
        {SCOPES.map((s) => (
          <Button key={s.key} size="sm" variant={scope === s.key ? "default" : "outline"} onClick={() => setScope(s.key)}>
            {s.label}
          </Button>
        ))}
        <PeriodPicker value={month} onChange={(v) => { setMonth(v); if (v && scope === "today") setScope("all"); }} className="ml-1" />
        {me && me.level !== "central" && (
          <label className="ml-2 flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> My leads only
          </label>
        )}
        <Button asChild size="sm" className="ml-auto">
          <Link href="/crm/follow-ups/new"><Plus className="size-4" /> New follow-up</Link>
        </Button>
      </div>
      <Card className="gap-0 py-0">
        <CardContent className="list-scroll p-0">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">{month ? "No follow-ups in this period for this tab." : "Nothing here — you&apos;re on top of it."}</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/60 text-left text-[12.5px] text-foreground/75">
                  <th className="p-3 font-semibold">Customer</th>
                  <th className="p-3 font-semibold">Mobile</th>
                  <th className="p-3 font-semibold">Due</th>
                  <th className="p-3 font-semibold">Note</th>
                  <th className="p-3 font-semibold">Dealer</th>
                  <th className="p-3 font-semibold">Owner</th>
                  <th className="p-3 font-semibold">Status</th>
                  <th className="p-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => (
                  <Fragment key={f.id}>
                    <tr
                      onClick={openRow(router.push, `/crm/leads/${f.leadId}?tab=followups`)}
                      className="cursor-pointer border-b transition-colors last:border-0 hover:bg-accent"
                    >
                      <td className="p-3">
                        <span className="flex items-center gap-2.5">
                          <InitialsAvatar name={f.customer} className="size-8" />
                          <span>
                            <Link href={`/crm/leads/${f.leadId}`} onClick={(e) => e.stopPropagation()} className="font-semibold hover:text-primary hover:underline">{f.customer}</Link>
                            <span className="block font-mono text-xs text-muted-foreground">{f.leadName}{f.booking ? ` · ${f.booking}` : ""}</span>
                          </span>
                        </span>
                      </td>
                      <td className="p-3 whitespace-nowrap">{f.mobile}</td>
                      <td className="p-3 whitespace-nowrap">{fmtDateTime(f.scheduledAt)}</td>
                      <td className="max-w-64 p-3 text-muted-foreground"><span className="line-clamp-2">{f.description ?? "—"}</span></td>
                      <td className="p-3 text-muted-foreground">{f.dealer ?? "—"}</td>
                      <td className="p-3 text-muted-foreground">{f.owner ?? "—"}</td>
                      <td className="p-3">
                        <span className="flex flex-wrap gap-1">
                          {f.status === "COMPLETED"
                            ? <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-400">Done</Badge>
                            : f.status === "CANCELLED"
                              ? <Badge variant="outline" className="text-[11px] text-muted-foreground">Cancelled</Badge>
                              : f.overdue
                                ? <Badge variant="outline" className="border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-700 dark:text-rose-400">Overdue</Badge>
                                : <Badge variant="outline" className="text-[11px]">Due</Badge>}
                          {f.escalated && <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-700 dark:text-amber-400">Escalated</Badge>}
                        </span>
                      </td>
                      <td className="p-3" onClick={(e) => e.stopPropagation()}>
                        <span className="flex justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => { setNoteFor(noteFor === f.id ? null : f.id); setNote(""); }}>
                            <StickyNote className="size-4" /> Add note
                          </Button>
                          {f.status === "PENDING" && <Button size="sm" variant="outline" onClick={() => complete(f.id)}><Check className="size-4" /> Done</Button>}
                        </span>
                      </td>
                    </tr>
                    {noteFor === f.id && (
                      <tr className="border-b bg-muted/30">
                        <td colSpan={8} className="p-3">
                          <div className="flex flex-wrap items-start gap-2">
                            <Textarea
                              autoFocus rows={2} className="min-w-64 flex-1 bg-card"
                              placeholder={`Note for ${f.customer} — kept on the lead's history`}
                              value={note} onChange={(e) => setNote(e.target.value)}
                            />
                            <span className="flex gap-1.5">
                              <Button size="sm" disabled={saving || !note.trim()} onClick={() => saveNote(f)}>{saving ? "Saving…" : "Save note"}</Button>
                              <Button size="sm" variant="ghost" onClick={() => setNoteFor(null)}>Cancel</Button>
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
