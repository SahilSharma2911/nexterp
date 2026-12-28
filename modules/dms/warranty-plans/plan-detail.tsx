import Link from "next/link";
import {
  ArrowLeft,
  Edit,
  ShieldCheck,
  ScrollText,
  Car,
  CalendarPlus,
  FileWarning,
  Layers,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TrendChart } from "@/components/analytics/trend-chart";
import { HBarChart } from "@/components/analytics/h-bar-chart";
import { fmtMoney } from "@/lib/format";
import {
  coverageMeta,
  yearsLabel,
} from "@/modules/dms/warranty-registrations/coverage-meta";
import type { WarrantyPlanDetail } from "@/lib/services/warranty-plans";

const d = (iso: string) => new Date(iso).toLocaleDateString("en-GB");

export function PlanDetail({
  p,
  canWrite,
}: {
  p: WarrantyPlanDetail;
  canWrite: boolean;
}) {
  const covers = p.coverages ?? [];
  const maxMonths = Math.max(0, ...covers.map((c) => c.months));
  const u = p.usage;

  return (
    <div className="space-y-5">
      <Link
        href="/dms/warranties/plans"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Warranty Plans
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight">
            {p.name}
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
          </h1>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">{p.code}</p>
          {p.description && (
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{p.description}</p>
          )}
        </div>
        {canWrite && (
          <Button asChild>
            <Link href={`/dms/warranties/plans/${p.id}/edit`}>
              <Edit className="size-4" /> Edit plan
            </Link>
          </Button>
        )}
      </div>

      {/* Usage stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Stat icon={ScrollText} tone="text-blue-600 bg-blue-50 dark:bg-blue-500/10" label="Registrations" value={String(u.registrations)} sub={`${u.active} active · ${u.voided} void`} />
        <Stat icon={Car} tone="text-violet-600 bg-violet-50 dark:bg-violet-500/10" label="Vehicles covered" value={String(u.vehicles)} sub="under this plan" />
        <Stat icon={CalendarPlus} tone="text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10" label="Registered this month" value={String(u.thisMonth)} sub="at delivery" />
        <Stat icon={Layers} tone="text-amber-600 bg-amber-50 dark:bg-amber-500/10" label="Component coverages" value={String(u.coverages)} sub="activated" />
        <Stat icon={FileWarning} tone="text-rose-600 bg-rose-50 dark:bg-rose-500/10" label="Claims" value={String(u.claims)} sub={u.claimValue > 0 ? fmtMoney(u.claimValue) : "none yet"} />
        <Stat icon={ShieldCheck} tone="text-sky-600 bg-sky-50 dark:bg-sky-500/10" label="Max coverage" value={maxMonths ? yearsLabel(maxMonths) : "—"} sub={`${covers.length} components`} />
      </div>

      {/* Coverage — full detail, nothing truncated */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Coverage details</CardTitle></CardHeader>
        <CardContent className="p-0">
          {covers.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-muted-foreground">No coverage lines.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/30 text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Component</th>
                    <th className="px-3 py-2 font-medium">Duration</th>
                    <th className="px-3 py-2 font-medium">Distance</th>
                    <th className="px-3 py-2 font-medium">Battery SoH</th>
                    <th className="px-3 py-2 text-right font-medium">Claimable</th>
                    <th className="px-4 py-2 font-medium">Transferable</th>
                  </tr>
                </thead>
                <tbody>
                  {covers.map((c) => {
                    const m = coverageMeta(c.component);
                    const Icon = m.icon;
                    return (
                      <tr key={c.id} className="border-b last:border-0 align-top">
                        <td className="px-4 py-3">
                          <div className="flex items-start gap-2.5">
                            <span className={`flex size-7 shrink-0 items-center justify-center rounded-md ${m.soft}`}>
                              <Icon className={`size-4 ${m.text}`} />
                            </span>
                            <div>
                              <p className="font-medium">{m.name}</p>
                              <p className="text-xs text-muted-foreground">{m.desc}</p>
                              {c.notes && (
                                <p className="mt-0.5 text-xs text-muted-foreground">{c.notes}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">{yearsLabel(c.months)}</td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {c.kmLimit ? `${c.kmLimit.toLocaleString("en-IN")} km` : "Unlimited"}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">
                          {c.soHThreshold != null ? `below ${c.soHThreshold}%` : "—"}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{c.claimablePct}%</td>
                        <td className="px-4 py-3">
                          <span className={c.transferable ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}>
                            {c.transferable ? "Yes" : "No"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Usage charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <TrendChart title="Registrations / month" data={u.trend} />
        <HBarChart title="Registrations by model" data={u.topModels} emptyMessage="No registrations yet." />
      </div>

      {/* Recent registrations under this plan */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Registrations under this plan</CardTitle></CardHeader>
        <CardContent className="p-0">
          {u.recent.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-muted-foreground">
              No vehicles registered under this plan yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/30 text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Certificate</th>
                    <th className="px-3 py-2 font-medium">Vehicle</th>
                    <th className="px-3 py-2 font-medium">Customer</th>
                    <th className="px-3 py-2 font-medium">Delivered</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {u.recent.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-2">
                        <Link
                          href={`/dms/warranties/registrations/${r.id}`}
                          className="font-mono text-xs text-primary hover:underline"
                        >
                          {r.certNo}
                        </Link>
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-mono text-xs">{r.vehicle}</span>
                        <span className="ml-2 text-muted-foreground">{r.model}</span>
                      </td>
                      <td className="px-3 py-2">{r.customerName ?? "—"}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{d(r.deliveryDate)}</td>
                      <td className="px-4 py-2">
                        <Badge
                          variant="secondary"
                          className={
                            r.status === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                          }
                        >
                          {r.status === "ACTIVE" ? "Active" : "Void"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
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
          <p className="truncate text-xl font-bold tabular-nums">{value}</p>
          <p className="truncate text-[11px] text-muted-foreground">{sub}</p>
        </div>
      </CardContent>
    </Card>
  );
}
