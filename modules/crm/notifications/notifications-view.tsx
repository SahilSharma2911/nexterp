"use client";

import { useEffect, useState } from "react";
import { CheckCheck } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { fmtDateTime } from "@/lib/format";

type Notif = { id: string; event: string; message: string; href: string | null; read: boolean; createdAt: string };

export function NotificationsView() {
  const [rows, setRows] = useState<Notif[]>([]);
  const load = () => api.get<Notif[]>("/crm/notifications").then(({ data }) => setRows(data)).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  async function markRead() { const { data } = await api.patch<Notif[]>("/crm/notifications"); setRows(data); }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={markRead}><CheckCheck className="size-4" /> Mark all read</Button>
      </div>
      <Card>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {rows.map((n) => (
                <li key={n.id} className={"flex items-center justify-between gap-3 px-4 py-2.5 " + (n.read ? "" : "bg-primary/5")}>
                  <span>
                    <Badge variant="outline" className="mr-2 text-[10px]">{n.event.replace(/([a-z])([A-Z])/g, "$1 $2")}</Badge>
                    {n.href ? <Link href={n.href} className="hover:underline">{n.message}</Link> : n.message}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{fmtDateTime(n.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
