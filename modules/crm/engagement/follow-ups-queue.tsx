"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { openRow } from "@/modules/crm/ui";
import { Check, MessageCircle, Phone, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fmtDateTime } from "@/lib/format";
import { errMsg, useCrmMe } from "@/modules/crm/use-crm-me";
import type { FollowUpRow } from "./schema";
import { CrmCalendar } from "./crm-calendar";

const SCOPES: { key: string; label: string }[] = [
  { key: "today", label: "Due today" },
  { key: "overdue", label: "Overdue" },
  { key: "pending", label: "All pending" },
];

export function FollowUpsQueue() {
  const router = useRouter();
  const { data: me } = useCrmMe();
  const [view, setView] = useState<"list" | "calendar">("list");
  const [scope, setScope] = useState("today");
  const [mine, setMine] = useState(false);
  const [rows, setRows] = useState<FollowUpRow[]>([]);
  const load = () =>
    api.get<FollowUpRow[]>(`/crm/follow-ups?scope=${scope}${mine ? "&mine=1" : ""}`).then(({ data }) => setRows(data)).catch(() => setRows([]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [scope, mine]);

  // WhatsApp opens the customer's chat (app or web) with a greeting ready —
  // the salesperson sends it themselves; nothing goes through a provider.
  const waLink = (f: FollowUpRow) =>
    `https://wa.me/91${f.mobile}?text=${encodeURIComponent(`Hi ${f.customer.split(" ")[0]}, this is your Seeka Motor sales team, following up on your enquiry.`)}`;
  // Each tap is recorded on the lead's timeline (and moves a new lead to Contacted).
  function logContact(f: FollowUpRow, type: "CALL" | "WHATSAPP") {
    api.post("/crm/activities", {
      customerId: f.customerId, leadId: f.leadId, type,
      summary: type === "CALL" ? `Called ${f.mobile} from the follow-up list` : `WhatsApp chat opened from the follow-up list`,
    }).catch(() => undefined);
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
        {me && me.level !== "central" && (
          <label className="ml-2 flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> My leads only
          </label>
        )}
        <Button asChild size="sm" className="ml-auto">
          <Link href="/crm/follow-ups/new"><Plus className="size-4" /> New follow-up</Link>
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Nothing here — you&apos;re on top of it.</p>
          ) : (
            <ul className="divide-y text-sm">
              {rows.map((f) => (
                <li
                  key={f.id}
                  onClick={openRow(router.push, `/crm/leads/${f.leadId}?tab=followups`)}
                  className="flex cursor-pointer items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-accent"
                >
                  <span>
                    <Link href={`/crm/leads/${f.leadId}`} className="font-medium text-primary hover:underline">{f.customer}</Link>
                    <span className="ml-2 text-muted-foreground">{f.type ?? "Follow-up"} · {fmtDateTime(f.scheduledAt)}</span>
                    {f.overdue && <Badge variant="outline" className="ml-2 border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-700 dark:text-rose-400">Overdue</Badge>}
                    {f.escalated && <Badge variant="outline" className="ml-1 border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-700 dark:text-amber-400">Escalated</Badge>}
                    <span className="block text-xs text-muted-foreground">
                      {[f.leadName, f.dealer, f.owner].filter(Boolean).join(" · ")}
                      {f.description ? ` — ${f.description}` : ""}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Button asChild size="sm" variant="outline" title={`Call ${f.mobile}`}>
                      <a href={`tel:+91${f.mobile}`} onClick={() => logContact(f, "CALL")}><Phone className="size-4" /> Call</a>
                    </Button>
                    <Button asChild size="sm" variant="outline" className="border-emerald-200 text-emerald-700 hover:bg-emerald-50" title={`WhatsApp ${f.mobile}`}>
                      <a href={waLink(f)} target="_blank" rel="noreferrer" onClick={() => logContact(f, "WHATSAPP")}><MessageCircle className="size-4" /> WhatsApp</a>
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => complete(f.id)}><Check className="size-4" /> Done</Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
