"use client";

import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Camera,
  Check,
  ClipboardCheck,
  Minus,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityTimeline } from "@/components/activity-timeline";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";

// Read-only mirror of the staff PDI workspace, for the dealer portal. Shows the
// same structure for an in-progress draft and a finalised inspection.
export type PortalPdiView = {
  code: string;
  status: string;
  inProgress: boolean;
  result: "PASS" | "FAIL" | null;
  inspector: string | null;
  odometer: number | null;
  remarks: string | null;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  categories: { category: string; items: { label: string; status: string; note: string | null }[] }[];
  photos: string[];
  defects: { title: string; description: string | null; severity: string; status: string }[];
  signoffs: { role: string; name: string | null; signed: boolean; signedAt: string | null }[];
  activity: { id: string; message: string; byUser: string | null; at: string }[];
};

const ITEM: Record<string, { label: string; cls: string; icon: typeof Check | null }> = {
  PASS: { label: "Completed", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400", icon: Check },
  FAIL: { label: "Failed", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400", icon: X },
  NA: { label: "N/A", cls: "bg-muted text-muted-foreground", icon: Minus },
  PENDING: { label: "Pending", cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400", icon: null },
};

const SEVERITY: Record<string, string> = {
  LOW: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  MEDIUM: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  HIGH: "bg-orange-500/15 text-orange-700 dark:text-orange-400",
  CRITICAL: "bg-rose-500/15 text-rose-700 dark:text-rose-400",
};

const roleLabel = (r: string) =>
  r
    .toLowerCase()
    .split("_")
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");

function Kpi({
  icon: Icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: typeof Check;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</p>
        <Icon className={cn("size-4 text-muted-foreground", tone)} />
      </div>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function PortalPdiDashboard({ pdi }: { pdi: PortalPdiView }) {
  const items = pdi.categories.flatMap((c) => c.items);
  const total = items.length;
  const passed = items.filter((i) => i.status === "PASS").length;
  const failed = items.filter((i) => i.status === "FAIL").length;
  const na = items.filter((i) => i.status === "NA").length;
  const decided = passed + failed + na;
  const progress = total ? Math.round((decided / total) * 100) : 0;

  const [cat, setCat] = useState(pdi.categories[0]?.category ?? "");

  const statusBadge = pdi.inProgress ? (
    <Badge variant="secondary" className="bg-amber-500/15 text-amber-600 dark:text-amber-400">In Progress</Badge>
  ) : pdi.result === "PASS" ? (
    <Badge variant="secondary" className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">Passed</Badge>
  ) : (
    <Badge variant="secondary" className="bg-rose-500/15 text-rose-600 dark:text-rose-400">Failed</Badge>
  );

  return (
    <div className="space-y-4">
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border bg-card p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] tracking-wide text-muted-foreground uppercase">Overall Progress</p>
            <ClipboardCheck className="size-4 text-muted-foreground" />
          </div>
          <p className="mt-1 text-xl font-bold tabular-nums">{progress}%</p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full", progress >= 100 ? "bg-emerald-500" : "bg-primary")}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
        <Kpi icon={ClipboardCheck} label="Checklist Items" value={`${decided} / ${total}`} sub="Completed" />
        <Kpi icon={Camera} label="Photos" value={pdi.photos.length} sub="Uploaded" />
        <Kpi
          icon={AlertTriangle}
          label="Punch Items"
          value={pdi.defects.length}
          sub={pdi.defects.length ? "To fix" : "None"}
          tone={pdi.defects.length ? "text-amber-600" : undefined}
        />
        <div className="rounded-xl border bg-card p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] tracking-wide text-muted-foreground uppercase">PDI Status</p>
            <BadgeCheck className="size-4 text-muted-foreground" />
          </div>
          <div className="mt-2">{statusBadge}</div>
          <p className="mt-1 font-mono text-[11px] text-muted-foreground">{pdi.code}</p>
        </div>
      </div>

      {/* Checklist · Photos · Punch list */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">PDI Checklist</CardTitle>
          </CardHeader>
          <CardContent>
            {pdi.categories.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">No items.</p>
            ) : (
              <Tabs value={cat} onValueChange={setCat}>
                <TabsList className="flex-wrap">
                  {pdi.categories.map((c) => {
                    const f = c.items.filter((i) => i.status === "FAIL").length;
                    return (
                      <TabsTrigger key={c.category} value={c.category}>
                        {c.category}
                        {f > 0 && (
                          <span className="ml-1 rounded-full bg-rose-500 px-1.5 text-[10px] text-white">{f}</span>
                        )}
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
                {pdi.categories.map((c) => (
                  <TabsContent key={c.category} value={c.category} className="mt-3">
                    <ul className="divide-y rounded-lg border">
                      {c.items.map((it, i) => {
                        const s = ITEM[it.status] ?? ITEM.PENDING;
                        const Icon = s.icon;
                        return (
                          <li key={i} className="flex items-center justify-between gap-3 px-3 py-2">
                            <span className="min-w-0 text-sm">
                              <span className="truncate">{it.label}</span>
                              {it.note && (
                                <span className="block text-xs text-muted-foreground">{it.note}</span>
                              )}
                            </span>
                            <span
                              className={cn(
                                "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium",
                                s.cls,
                              )}
                            >
                              {Icon && <Icon className="size-3" />}
                              {s.label}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </TabsContent>
                ))}
              </Tabs>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Camera className="size-4 text-muted-foreground" /> Photo Documentation
            </CardTitle>
          </CardHeader>
          <CardContent>
            {pdi.photos.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No photos uploaded.</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {pdi.photos.map((url, i) => (
                  <a
                    key={i}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="aspect-square overflow-hidden rounded-lg border bg-muted"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="PDI" className="size-full object-cover" />
                  </a>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Punch List ({pdi.defects.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {pdi.defects.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No issues flagged.</p>
            ) : (
              pdi.defects.map((d, i) => (
                <div key={i} className="rounded-lg border p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="text-sm font-medium">{d.title}</span>
                      {d.description && (
                        <span className="block text-xs text-muted-foreground">{d.description}</span>
                      )}
                    </span>
                    <Badge variant="secondary" className={cn("shrink-0", SEVERITY[d.severity])}>
                      {d.severity}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sign-off · Inspection details · Activity */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">PDI Sign-off</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {pdi.signoffs.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Awaiting sign-off on submit.
              </p>
            ) : (
              pdi.signoffs.map((s, i) => (
                <div key={i} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{roleLabel(s.role)}</p>
                    <p className="text-xs text-muted-foreground">{s.name ?? "—"}</p>
                  </div>
                  {s.signed ? (
                    <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <BadgeCheck className="size-4" />
                      {s.signedAt ? fmtDateTime(s.signedAt) : "Signed"}
                    </span>
                  ) : (
                    <span className="shrink-0 text-xs text-muted-foreground">Pending</span>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Inspection Details</CardTitle>
          </CardHeader>
          <CardContent className="divide-y text-sm">
            {(
              [
                ["PDI no.", pdi.code],
                ["Inspector", pdi.inspector ?? "—"],
                ["Odometer", pdi.odometer != null ? `${pdi.odometer} km` : "—"],
                ["Started", pdi.startedAt ? fmtDateTime(pdi.startedAt) : "—"],
                ["Completed", pdi.completedAt ? fmtDateTime(pdi.completedAt) : "—"],
                ["Remarks", pdi.remarks ?? "—"],
              ] as [string, React.ReactNode][]
            ).map(([k, val]) => (
              <div key={k} className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-muted-foreground">{k}</span>
                <span className="text-right font-medium">{val}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Activity className="size-4 text-muted-foreground" /> Activity Log
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ActivityTimeline
              emptyMessage="No activity yet."
              items={pdi.activity.map((e) => ({
                id: e.id,
                title: e.message,
                at: e.at,
                meta: e.byUser,
                icon: Activity,
              }))}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
