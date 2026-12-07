"use client";

import {
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
  IndianRupee,
  ClipboardList,
  HandCoins,
  CreditCard,
  Users,
  Wallet,
  Truck,
  Building2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

type Tone = "good" | "warn" | "bad" | "info";

// Icon components can't cross the server→client boundary, so pages pass a KPI
// icon by name and it's resolved to a component here (client side).
export type KpiIcon =
  | "rupee"
  | "orders"
  | "receivables"
  | "credit"
  | "parties"
  | "building"
  | "payables"
  | "truck";

const KPI_ICON: Record<KpiIcon, React.ElementType> = {
  rupee: IndianRupee,
  orders: ClipboardList,
  receivables: HandCoins,
  credit: CreditCard,
  parties: Users,
  building: Building2,
  payables: Wallet,
  truck: Truck,
};

export type TradeKpi = Omit<StatItem, "icon"> & { icon?: KpiIcon };

export type TradeInsightsProps = {
  kpis: TradeKpi[];
  trendTitle: string;
  trend: { month: string; value: number }[];
  topTitle: string;
  top: { name: string; value: number; pct: number }[];
  breakdowns: { title: string; items: { label: string; value: number; tone?: string }[] }[];
  insights: { text: string; tone: Tone }[];
};

const TONE_TEXT: Record<string, string> = {
  good: "text-emerald-600",
  warn: "text-amber-600",
  bad: "text-red-600",
  info: "text-sky-600",
};
const TONE_DOT: Record<string, string> = {
  good: "bg-emerald-500",
  warn: "bg-amber-500",
  bad: "bg-red-500",
  info: "bg-sky-500",
  undefined: "bg-muted-foreground/40",
};
const INSIGHT_ICON = {
  good: CheckCircle2,
  warn: AlertTriangle,
  bad: XCircle,
  info: Info,
} as const;

export function TradeInsights({
  kpis,
  trendTitle,
  trend,
  topTitle,
  top,
  breakdowns,
  insights,
}: TradeInsightsProps) {
  const trendMax = Math.max(1, ...trend.map((t) => t.value));
  const topMax = Math.max(1, ...top.map((t) => t.value));

  return (
    <div className="mb-6 space-y-4">
      {/* KPIs */}
      <StatCards
        items={kpis.map((k): StatItem => ({
          ...k,
          icon: k.icon ? KPI_ICON[k.icon] : undefined,
        }))}
        className="sm:grid-cols-2 lg:grid-cols-3"
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Trend */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <TrendingUp className="size-4" /> {trendTitle}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between gap-2 pt-1">
              {trend.map((m) => (
                <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] tabular-nums text-muted-foreground">
                    {m.value >= 1000 ? `${Math.round(m.value / 1000)}k` : m.value || ""}
                  </span>
                  <div className="flex h-28 w-full items-end justify-center">
                    <div
                      className="w-2/3 rounded-t bg-primary/80"
                      style={{ height: `${Math.max(2, (m.value / trendMax) * 100)}%` }}
                      title={fmtMoney(m.value)}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground">{m.month}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Insights */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Insights</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {insights.map((it, i) => {
              const Icon = INSIGHT_ICON[it.tone];
              return (
                <div key={i} className="flex items-start gap-2 text-sm">
                  <Icon className={cn("mt-0.5 size-4 shrink-0", TONE_TEXT[it.tone])} />
                  <span>{it.text}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Top-N share */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">{topTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {top.length === 0 && (
              <p className="text-sm text-muted-foreground">No data yet.</p>
            )}
            {top.map((b) => (
              <div key={b.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate pr-2 font-medium">{b.name}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {fmtMoney(b.value)} · {b.pct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${(b.value / topMax) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Breakdowns */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {breakdowns.map((bd) => (
              <div key={bd.title}>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                  {bd.title}
                </p>
                <div className="space-y-1">
                  {bd.items.map((it) => (
                    <div
                      key={it.label}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={cn(
                            "size-2 rounded-full",
                            TONE_DOT[String(it.tone)],
                          )}
                        />
                        {it.label}
                      </span>
                      <span className="tabular-nums">{it.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
