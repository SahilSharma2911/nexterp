"use client";

import { useEffect, useState } from "react";
import { Check, CheckCheck } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import Link from "next/link";
import { fmtDateTime } from "@/lib/format";
import { ListSkeleton } from "@/modules/crm/ui";

type Notif = { id: string; event: string; message: string; href: string | null; read: boolean; createdAt: string };

// Colour the event tag by what it's about, so the feed scans at a glance.
function eventTone(event: string): string {
  const e = event.toLowerCase();
  if (e.includes("lead")) return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400";
  if (e.includes("booking")) return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
  if (e.includes("quotation")) return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400";
  if (e.includes("test") || e.includes("drive")) return "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-400";
  if (e.includes("deliver")) return "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-400";
  return "";
}

export function NotificationsView() {
  const [rows, setRows] = useState<Notif[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const load = () => api.get<Notif[]>("/crm/notifications").then(({ data }) => setRows(data)).catch(() => setRows([])).finally(() => setLoaded(true));
  useEffect(() => { load(); }, []);

  const unread = rows.filter((n) => !n.read).length;

  async function markAll() { const { data } = await api.patch<Notif[]>("/crm/notifications"); setRows(data); }
  async function markOne(id: string) { const { data } = await api.patch<Notif[]>("/crm/notifications", { id }); setRows(data); }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">
          {unread > 0 ? `${unread} unread` : "All caught up"}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={unread === 0}
          onClick={() => setConfirmAll(true)}
        >
          <CheckCheck className="size-4" /> Mark all read
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          {!loaded ? <ListSkeleton /> : rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No notifications yet — they appear when leads are assigned,
              bookings are created, and so on.
            </p>
          ) : (
            <ul className="divide-y text-sm">
              {rows.map((n) => (
                <li key={n.id} className={"flex items-center justify-between gap-3 px-4 py-2.5 " + (n.read ? "" : "bg-primary/5")}>
                  <span className="min-w-0">
                    <Badge variant="outline" className={"mr-2 text-[11px] " + eventTone(n.event)}>{n.event.replace(/^Complaint/, "Ticket").replace(/([a-z])([A-Z])/g, "$1 $2")}</Badge>
                    {n.href ? <Link href={n.href} className="hover:underline">{n.message}</Link> : n.message}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-muted-foreground">{fmtDateTime(n.createdAt)}</span>
                    {!n.read && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        title="Mark read"
                        onClick={() => markOne(n.id)}
                      >
                        <Check className="size-4" />
                      </Button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title={<>Mark all read?</>}
        description={<>This marks all {unread} unread notification{unread === 1 ? "" : "s"} as read.</>}
        confirmLabel="Mark all read"
        onConfirm={markAll}
      />
    </div>
  );
}
