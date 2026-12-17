"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useCrmMe } from "@/modules/crm/use-crm-me";

type CalEvent = {
  id: string;
  kind: "FOLLOW_UP" | "TEST_DRIVE";
  at: string;
  title: string;
  subtitle: string;
  status: string;
  overdue: boolean;
  href: string;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Month calendar of follow-ups and test drives (PRD §13.4 "Calendar").
export function CrmCalendar() {
  const { data: me } = useCrmMe();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [mine, setMine] = useState(false);
  const [events, setEvents] = useState<CalEvent[]>([]);
  const month = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;

  useEffect(() => {
    api.get<CalEvent[]>(`/crm/calendar?month=${month}${mine ? "&mine=1" : ""}`).then(({ data }) => setEvents(data)).catch(() => setEvents([]));
  }, [month, mine]);

  // Events by local day.
  const byDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events) {
      const k = ymd(new Date(e.at));
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return m;
  }, [events]);

  // 6-week grid starting on the Monday on/before the 1st.
  const days = useMemo(() => {
    const first = new Date(cursor);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [cursor]);
  const today = ymd(new Date());

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="icon" variant="outline" className="size-8" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft className="size-4" /></Button>
        <span className="min-w-36 text-center text-sm font-semibold">{cursor.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</span>
        <Button size="icon" variant="outline" className="size-8" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight className="size-4" /></Button>
        <Button size="sm" variant="ghost" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</Button>
        {me && me.level !== "central" && (
          <label className="ml-2 flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> My leads only
          </label>
        )}
        <span className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary" />Follow-up</span>
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-violet-500" />Test drive</span>
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-rose-500" />Overdue</span>
        </span>
      </div>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <div className="grid min-w-[720px] grid-cols-7 border-b text-xs font-medium text-muted-foreground">
            {WEEKDAYS.map((w) => <div key={w} className="px-2 py-1.5">{w}</div>)}
          </div>
          <div className="grid min-w-[720px] grid-cols-7">
            {days.map((d) => {
              const k = ymd(d);
              const list = byDay.get(k) ?? [];
              const inMonth = d.getMonth() === cursor.getMonth();
              return (
                <div key={k} className={cn("min-h-28 border-r border-b p-1.5 last:border-r-0", !inMonth && "bg-muted/30")}>
                  <div className={cn("mb-1 text-xs", k === today ? "inline-flex size-5 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground" : inMonth ? "text-foreground" : "text-muted-foreground")}>{d.getDate()}</div>
                  <ul className="space-y-1">
                    {list.slice(0, 4).map((e) => (
                      <li key={`${e.kind}-${e.id}`}>
                        <Link
                          href={e.href}
                          title={`${e.title}${e.subtitle ? ` — ${e.subtitle}` : ""}`}
                          className={cn(
                            "block truncate rounded px-1.5 py-0.5 text-[11px] hover:opacity-80",
                            e.overdue ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : e.kind === "TEST_DRIVE" ? "bg-violet-500/15 text-violet-700 dark:text-violet-300"
                              : e.status === "COMPLETED" ? "bg-muted text-muted-foreground line-through"
                              : "bg-primary/10 text-primary",
                          )}
                        >
                          {new Date(e.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} {e.title}
                        </Link>
                      </li>
                    ))}
                    {list.length > 4 && <li className="px-1.5 text-[11px] text-muted-foreground">+{list.length - 4} more</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
