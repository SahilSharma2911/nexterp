"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type N = {
  id: string;
  area: string;
  title: string;
  message: string;
  severity: string;
  href: string | null;
  read: boolean;
  createdAt: string;
};

const DOT: Record<string, string> = {
  ACTION: "bg-red-500",
  WARNING: "bg-amber-500",
  SUCCESS: "bg-emerald-500",
  INFO: "bg-blue-500",
};

function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function NotificationsView() {
  const router = useRouter();
  const [items, setItems] = useState<N[] | null>(null);
  const [area, setArea] = useState<string>("all");
  const [unreadOnly, setUnreadOnly] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/notifications?limit=100", { cache: "no-store" });
      if (!r.ok) {
        setItems([]);
        return;
      }
      const d = await r.json();
      setItems(d.items ?? []);
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function post(body: object) {
    await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => {});
    load();
  }

  const areas = useMemo(() => {
    const set = new Set((items ?? []).map((n) => n.area));
    return ["all", ...Array.from(set).sort()];
  }, [items]);

  const shown = (items ?? []).filter(
    (n) => (area === "all" || n.area === area) && (!unreadOnly || !n.read),
  );
  const unread = (items ?? []).filter((n) => !n.read).length;

  function openItem(n: N) {
    if (!n.read) post({ ids: [n.id] });
    if (n.href) router.push(n.href);
  }

  if (items === null) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {areas.map((a) => (
            <Button
              key={a}
              variant={area === a ? "secondary" : "ghost"}
              size="sm"
              className="h-7 capitalize"
              onClick={() => setArea(a)}
            >
              {a}
            </Button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant={unreadOnly ? "secondary" : "ghost"}
            size="sm"
            className="h-7"
            onClick={() => setUnreadOnly((v) => !v)}
          >
            Unread only
          </Button>
          {unread > 0 && (
            <Button variant="outline" size="sm" className="h-7" onClick={() => post({})}>
              <CheckCheck className="size-4" />
              Mark all read
            </Button>
          )}
        </div>
      </div>

      {shown.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center text-muted-foreground">
            <Bell className="size-8 opacity-40" />
            <p className="text-sm">No notifications here.</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            {shown.map((n) => (
              <button
                key={n.id}
                onClick={() => openItem(n)}
                className={cn(
                  "flex w-full gap-3 border-b px-4 py-3 text-left last:border-0 hover:bg-accent",
                  !n.read && "bg-primary/5",
                )}
              >
                <span
                  className={cn(
                    "mt-1.5 size-2.5 shrink-0 rounded-full",
                    n.read ? "bg-muted-foreground/30" : (DOT[n.severity] ?? "bg-blue-500"),
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-medium">{n.title}</span>
                    {!n.read && (
                      <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                        New
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    {n.message}
                  </span>
                  <span className="mt-1 block text-[11px] uppercase tracking-wide text-muted-foreground/70">
                    {n.area} · {timeAgo(n.createdAt)}
                  </span>
                </span>
              </button>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
