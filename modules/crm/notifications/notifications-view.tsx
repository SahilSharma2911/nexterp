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

type Notif = { id: string; event: string; message: string; href: string | null; read: boolean; createdAt: string };

export function NotificationsView() {
  const [rows, setRows] = useState<Notif[]>([]);
  const [confirmAll, setConfirmAll] = useState(false);
  const load = () => api.get<Notif[]>("/crm/notifications").then(({ data }) => setRows(data)).catch(() => setRows([]));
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
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No notifications yet — they appear when leads are assigned,
              bookings are created, and so on.
            </p>
          ) : (
            <ul className="divide-y text-sm">
              {rows.map((n) => (
                <li key={n.id} className={"flex items-center justify-between gap-3 px-4 py-2.5 " + (n.read ? "" : "bg-primary/5")}>
                  <span className="min-w-0">
                    <Badge variant="outline" className="mr-2 text-[10px]">{n.event.replace(/([a-z])([A-Z])/g, "$1 $2")}</Badge>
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
