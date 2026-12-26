"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  Edit,
  ShieldCheck,
  Layers,
  CalendarRange,
  CheckCircle2,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useCanWrite } from "@/components/session-context";
import {
  coverageMeta,
  coverageLabel,
  yearsLabel,
} from "@/modules/dms/warranty-registrations/coverage-meta";
import type { WarrantyPlan } from "./schema";
import { useWarrantyPlans } from "./queries";

export function WarrantyPlansGrid() {
  const [q, setQ] = useState("");
  const { data, isLoading } = useWarrantyPlans({
    page: 1,
    limit: 100,
    q: "",
    sort: "name:asc",
  });
  const canWrite = useCanWrite("dms");
  const all = useMemo(() => data?.rows ?? [], [data]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return all;
    return all.filter((p) =>
      [p.name, p.code, p.description].filter(Boolean).some((v) => v!.toLowerCase().includes(n)),
    );
  }, [all, q]);

  const stats = useMemo(() => {
    const covers = all.flatMap((p) => p.coverages ?? []);
    return {
      total: all.length,
      active: all.filter((p) => p.active).length,
      components: new Set(covers.map((c) => c.component)).size,
      maxMonths: Math.max(0, ...covers.map((c) => c.months)),
    };
  }, [all]);

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[84px] w-full" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-64 w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={ShieldCheck} tone="text-blue-600 bg-blue-50 dark:bg-blue-500/10" label="Total plans" value={String(stats.total)} sub="coverage templates" />
        <Stat icon={CheckCircle2} tone="text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10" label="Active plans" value={String(stats.active)} sub="available at registration" />
        <Stat icon={Layers} tone="text-violet-600 bg-violet-50 dark:bg-violet-500/10" label="Components covered" value={String(stats.components)} sub="distinct component types" />
        <Stat icon={CalendarRange} tone="text-amber-600 bg-amber-50 dark:bg-amber-500/10" label="Longest coverage" value={stats.maxMonths ? yearsLabel(stats.maxMonths) : "—"} sub="across all plans" />
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search plans…"
          className="pl-8"
        />
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-12 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <ShieldCheck className="size-6 text-muted-foreground" />
            </span>
            <p className="font-medium">No warranty plans{q ? " match your search" : " yet"}</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              A plan sets each component&apos;s term once (months + km, claimable %,
              transferable) and is applied at registration.
            </p>
            {canWrite && !q && (
              <Button asChild className="mt-1">
                <Link href="/dms/warranties/plans/new">New plan</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => (
            <PlanCard key={p.id} p={p} canWrite={canWrite} />
          ))}
        </div>
      )}
    </div>
  );
}

function PlanCard({ p, canWrite }: { p: WarrantyPlan; canWrite: boolean }) {
  const covers = p.coverages ?? [];
  const maxMonths = Math.max(0, ...covers.map((c) => c.months));
  return (
    <Card className="flex flex-col">
      <CardContent className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-semibold">
              <span className="truncate">{p.name}</span>
              <Badge
                variant="secondary"
                className={
                  p.active
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "bg-muted text-muted-foreground"
                }
              >
                {p.active ? "Active" : "Inactive"}
              </Badge>
            </p>
            <p className="font-mono text-xs text-muted-foreground">{p.code}</p>
          </div>
          {canWrite && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/dms/warranties/plans/${p.id}/edit`}>
                <Edit className="size-3.5" /> Edit
              </Link>
            </Button>
          )}
        </div>

        {p.description && (
          <p className="text-sm text-muted-foreground">{p.description}</p>
        )}

        <div className="space-y-1.5">
          {covers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No coverage lines.</p>
          ) : (
            covers.map((c) => {
              const m = coverageMeta(c.component);
              const Icon = m.icon;
              return (
                <div
                  key={c.id}
                  className="flex items-center gap-2.5 rounded-lg border px-2.5 py-1.5"
                >
                  <span className={`flex size-6 shrink-0 items-center justify-center rounded-md ${m.soft}`}>
                    <Icon className={`size-3.5 ${m.text}`} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {coverageLabel(c.months, c.kmLimit)}
                  </span>
                  {c.transferable && (
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      Transfer
                    </Badge>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="mt-auto flex items-center justify-between border-t pt-2 text-xs text-muted-foreground">
          <span>
            {covers.length} component{covers.length === 1 ? "" : "s"}
          </span>
          <span>up to {maxMonths ? yearsLabel(maxMonths) : "—"}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function Stat({
  icon: Icon,
  tone,
  label,
  value,
  sub,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-bold tabular-nums">{value}</p>
          <p className="text-[11px] text-muted-foreground">{sub}</p>
        </div>
      </CardContent>
    </Card>
  );
}
