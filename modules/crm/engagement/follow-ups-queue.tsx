"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fmtDateTime } from "@/lib/format";
import type { FollowUpRow } from "./schema";

const SCOPES = [
  { key: "today", label: "Due today" },
  { key: "overdue", label: "Overdue" },
  { key: "pending", label: "All pending" },
];

export function FollowUpsQueue() {
  const [scope, setScope] = useState("today");
  const [rows, setRows] = useState<FollowUpRow[]>([]);

  const load = (s: string) =>
    api.get<FollowUpRow[]>(`/crm/follow-ups?scope=${s}`).then(({ data }) => setRows(data));
  useEffect(() => { load(scope); }, [scope]);

  async function complete(id: string) {
    try { await api.patch(`/crm/follow-ups/${id}`, {}); toast.success("Completed"); load(scope); }
    catch { toast.error("Failed"); }
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        {SCOPES.map((s) => (
          <Button key={s.key} size="sm" variant={scope === s.key ? "default" : "outline"} onClick={() => setScope(s.key)}>
            {s.label}
          </Button>
        ))}
      </div>
      <Card>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Nothing here — you&apos;re on top of it.</p>
          ) : (
            <ul className="divide-y text-sm">
              {rows.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <span>
                    <Link href={`/crm/leads/${f.leadId}`} className="font-medium text-primary hover:underline">{f.customer}</Link>
                    <span className="ml-2 text-muted-foreground">{f.type ?? "Follow-up"} · {fmtDateTime(f.scheduledAt)}</span>
                    {f.overdue && <Badge variant="outline" className="ml-2 border-rose-500/30 bg-rose-500/10 text-[10px] text-rose-700 dark:text-rose-400">Overdue</Badge>}
                    {f.description && <span className="block text-xs text-muted-foreground">{f.description}</span>}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => complete(f.id)}><Check className="size-4" /> Done</Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
