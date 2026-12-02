"use client";

import { Check, Minus, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import type { PdiChecklistRow, PdiItemStatus } from "./schema";
import { useUpdatePdiItem } from "./queries";

const OPTIONS: { value: PdiItemStatus; label: string; icon: typeof Check; cls: string }[] = [
  {
    value: "PASS",
    label: "Pass",
    icon: Check,
    cls: "data-[on=true]:bg-emerald-500 data-[on=true]:text-white data-[on=true]:border-emerald-500",
  },
  {
    value: "FAIL",
    label: "Fail",
    icon: X,
    cls: "data-[on=true]:bg-red-500 data-[on=true]:text-white data-[on=true]:border-red-500",
  },
  {
    value: "NA",
    label: "N/A",
    icon: Minus,
    cls: "data-[on=true]:bg-muted-foreground data-[on=true]:text-white data-[on=true]:border-muted-foreground",
  },
];

export function PdiChecklist({
  pdiId,
  items,
  passCount,
  itemCount,
  readOnly,
}: {
  pdiId: string;
  items: PdiChecklistRow[];
  passCount: number;
  itemCount: number;
  readOnly?: boolean;
}) {
  const canWrite = useCanWrite("dms") && !readOnly;
  const update = useUpdatePdiItem(pdiId);

  // group items by category, preserving template order
  const groups: { category: string; rows: PdiChecklistRow[] }[] = [];
  for (const row of items) {
    let g = groups.find((x) => x.category === row.category);
    if (!g) {
      g = { category: row.category, rows: [] };
      groups.push(g);
    }
    g.rows.push(row);
  }

  function setStatus(row: PdiChecklistRow, value: PdiItemStatus) {
    if (!canWrite) return;
    // tapping the active status again clears it back to PENDING
    const next = row.status === value ? "PENDING" : value;
    update.mutate({ itemId: row.id, values: { status: next, note: row.note } });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-sm">PDI Checklist</CardTitle>
        <span className="text-xs tabular-nums text-muted-foreground">
          {passCount}/{itemCount} passed
        </span>
      </CardHeader>
      <CardContent className="space-y-5">
        {groups.map((g) => (
          <div key={g.category}>
            <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {g.category}
            </p>
            <ul className="divide-y rounded-lg border">
              {g.rows.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-3 px-3 py-2"
                >
                  <span className="min-w-0 flex-1 text-sm">{row.label}</span>
                  <div className="flex shrink-0 items-center gap-1">
                    {OPTIONS.map((o) => {
                      const Icon = o.icon;
                      const on = row.status === o.value;
                      return (
                        <button
                          key={o.value}
                          type="button"
                          data-on={on}
                          disabled={!canWrite || update.isPending}
                          onClick={() => setStatus(row, o.value)}
                          title={o.label}
                          className={cn(
                            "inline-flex size-7 items-center justify-center rounded-md border bg-background text-muted-foreground transition-colors hover:bg-muted disabled:opacity-60",
                            o.cls,
                          )}
                        >
                          <Icon className="size-4" />
                        </button>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
