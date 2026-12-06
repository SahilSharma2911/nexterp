"use client";

import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  CheckCircle2,
  Clock,
  Hourglass,
  Lock,
  PackageX,
  Receipt,
  Scale,
  ShoppingCart,
  Factory,
  FileClock,
  Store,
  User,
  Target,
  TrendingUp,
  Wallet,
  Warehouse,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";
import type {
  LedgerSummary,
  LowStockRow,
  ReconciliationSummary,
  ReservationSummary,
  StockEntrySummary,
} from "@/lib/services/stock-reports";
import { reservationPurposeLabel } from "@/features/reservations/schema";

// Owner-facing summary cards for the stock report pages. Server pages hand in
// plain rows; the cards (with their icons) render client-side.

const n = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 2 });

function compactMoney(v: number) {
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  return fmtMoney(v);
}

export function LowStockSummary({ rows }: { rows: LowStockRow[] }) {
  const shortage = rows.reduce((s, r) => s + r.shortfall, 0);
  const ordered = rows.reduce((s, r) => s + Math.min(r.ordered, r.shortfall), 0);
  const uncovered = rows.reduce((s, r) => s + r.uncovered, 0);
  const stockouts = rows.filter((r) => r.onHand <= 0).length;
  const notCovered = rows.filter((r) => r.uncovered > 0).length;
  const items: StatItem[] = [
    {
      label: "Items below reorder level",
      value: rows.length,
      icon: AlertTriangle,
      tone: rows.length ? "negative" : "positive",
      sub: rows.length ? "need attention" : "all items above reorder level",
    },
    {
      label: "Critical stock-outs",
      value: stockouts,
      icon: PackageX,
      tone: stockouts ? "negative" : "positive",
      sub: "zero on hand",
    },
    {
      label: "Total shortage",
      value: n(shortage),
      icon: Boxes,
      sub: "units to reach reorder levels",
    },
    {
      label: "Still to order",
      value: n(uncovered),
      icon: ShoppingCart,
      tone: uncovered ? "warning" : "positive",
      href: "/buying/purchase-order",
      sub: `${n(ordered)} already on open POs · ${notCovered} item${notCovered === 1 ? "" : "s"} uncovered`,
    },
  ];
  return <StatCards items={items} />;
}

type BalanceRow = {
  itemId: string;
  actualQty: number;
  reservedQty: number;
  orderedQty: number;
  stockValue: number;
  ageDays: number | null;
};

export function StockBalanceSummary({ rows }: { rows: BalanceRow[] }) {
  let physical = 0,
    reserved = 0,
    incoming = 0,
    value = 0,
    aged = 0,
    agedValue = 0;
  for (const r of rows) {
    physical += r.actualQty;
    reserved += r.reservedQty;
    incoming += r.orderedQty;
    value += r.stockValue;
    if ((r.ageDays ?? 0) > 90 && r.actualQty > 0) {
      aged += r.actualQty;
      agedValue += r.stockValue;
    }
  }
  const available = Math.max(0, physical - reserved);
  const items = new Set(rows.filter((r) => r.actualQty > 0).map((r) => r.itemId)).size;
  const top: StatItem[] = [
    {
      label: "Total stock value",
      value: compactMoney(value),
      icon: Wallet,
      sub: `${items} item${items === 1 ? "" : "s"} on hand`,
    },
    {
      label: "Physical stock",
      value: n(physical),
      icon: Boxes,
      sub: "units on hand, all warehouses",
    },
    {
      label: "Reserved",
      value: n(reserved),
      icon: Lock,
      href: "/stock/reservations",
      sub: "committed to orders / production",
    },
    {
      label: "Available",
      value: n(available),
      icon: CheckCircle2,
      tone: "positive",
      sub: "free to allocate",
    },
  ];
  const bottom: StatItem[] = [
    {
      label: "Incoming",
      value: n(incoming),
      icon: ShoppingCart,
      href: "/buying/purchase-order",
      sub: "ordered from suppliers, not received",
    },
    {
      label: "Projected",
      value: n(available + incoming),
      icon: TrendingUp,
      sub: "available + incoming",
    },
    {
      label: "Ageing stock (90+ days)",
      value: n(aged),
      icon: Hourglass,
      tone: aged ? "warning" : "positive",
      href: "/stock/balance?bucket=91–180",
      sub: aged ? `${compactMoney(agedValue)} tied up` : "nothing older than 90 days",
    },
    {
      label: "Low stock",
      value: "View",
      icon: AlertTriangle,
      href: "/stock/low-stock",
      sub: "items below reorder level",
    },
  ];
  return (
    <div className="space-y-3">
      <StatCards items={top} />
      <StatCards items={bottom} />
    </div>
  );
}

export function LedgerOverview({ s }: { s: LedgerSummary }) {
  const month = new Date(s.from).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
  const net = s.stockIn - s.stockOut;
  const top: StatItem[] = [
    {
      label: "Stock in",
      value: n(s.stockIn),
      icon: ArrowDownToLine,
      tone: "positive",
      sub: `units received · ${month}`,
    },
    {
      label: "Stock out",
      value: n(s.stockOut),
      icon: ArrowUpFromLine,
      tone: "negative",
      sub: `units issued · ${month}`,
    },
    {
      label: "Net movement",
      value: `${net >= 0 ? "+" : ""}${n(net)}`,
      icon: Scale,
      sub: "inward minus outward",
    },
    {
      label: "Transactions",
      value: s.transactions,
      icon: Receipt,
      sub: "posted documents this month",
    },
  ];
  const bottom: StatItem[] = [
    { label: "Stock in value", value: compactMoney(s.inValue), icon: Wallet, sub: "valuation of receipts" },
    { label: "Stock out value", value: compactMoney(s.outValue), icon: Wallet, sub: "valuation of issues" },
    {
      label: "Adjustments",
      value: s.adjustments,
      icon: Warehouse,
      href: "/stock/reconciliation",
      sub: "stock reconciliations posted",
    },
    { label: "Period", value: month, icon: Clock, sub: "month to date" },
  ];
  return (
    <div className="space-y-3">
      <StatCards items={top} />
      <StatCards items={bottom} />
    </div>
  );
}

export function StockEntryOverview({ s }: { s: StockEntrySummary }) {
  const top: StatItem[] = [
    {
      label: "Total stock received",
      value: n(s.received),
      icon: ArrowDownToLine,
      tone: "positive",
      sub: "units in, month to date",
    },
    {
      label: "Purchase order receipts",
      value: n(s.poReceipts),
      icon: ShoppingCart,
      href: "/buying/purchase-receipt",
      sub: "received against POs",
    },
    {
      label: "Direct purchases",
      value: n(s.directReceipts),
      icon: Boxes,
      sub: "received without a PO",
    },
    {
      label: "Opening stock",
      value: n(s.openingStock),
      icon: Warehouse,
      sub: "initial inventory entered",
    },
  ];
  const bottom: StatItem[] = [
    { label: "Stock issued", value: n(s.issued), icon: ArrowUpFromLine, sub: "material issues, month to date" },
    { label: "Warehouse transfers", value: n(s.transferred), icon: Warehouse, sub: "units moved, month to date" },
    {
      label: "Draft entries",
      value: s.drafts,
      icon: FileClock,
      tone: s.drafts ? "warning" : "positive",
      sub: s.drafts ? `not posted · ${s.awaitingApproval} awaiting approval` : "nothing pending",
    },
    { label: "Entries posted", value: s.posted, icon: Receipt, sub: "submitted this month" },
  ];
  return (
    <div className="space-y-3">
      <StatCards items={top} />
      <StatCards items={bottom} />
    </div>
  );
}

const PURPOSE_ICON: Record<string, React.ElementType> = {
  "Work Order": Factory,
  "Dealer Request": Store,
  "Sales Order": Receipt,
  "Independent Customer": User,
};

export function ReservationOverview({ s }: { s: ReservationSummary }) {
  const qtyFor = (...keys: string[]) =>
    s.byPurpose.filter((p) => keys.includes(p.purpose)).reduce((a, p) => a + p.qty, 0);
  const items: StatItem[] = [
    {
      label: "Reserved now",
      value: n(s.activeQty),
      icon: Lock,
      sub: `${s.activeCount} active reservation${s.activeCount === 1 ? "" : "s"}`,
    },
    {
      label: "For manufacturing",
      value: n(qtyFor("Work Order")),
      icon: PURPOSE_ICON["Work Order"],
      sub: "BOM / work orders",
    },
    {
      label: "For dealers",
      value: n(qtyFor("Dealer Request")),
      icon: PURPOSE_ICON["Dealer Request"],
      sub: "dealer / distributor requests",
    },
    {
      label: "For independent sales",
      value: n(qtyFor("Sales Order", "Independent Customer")),
      icon: PURPOSE_ICON["Independent Customer"],
      sub: `${n(qtyFor("Manual"))} more held manually`,
    },
  ];
  return (
    <div className="space-y-2">
      <StatCards items={items} />
      <p className="text-xs text-muted-foreground">
        This month: {s.fulfilledThisMonth} fulfilled · {s.releasedThisMonth} released.
        {s.byPurpose.length > 0 &&
          " Reserved by purpose — " +
            s.byPurpose
              .map((p) => `${reservationPurposeLabel(p.purpose)}: ${n(p.qty)}`)
              .join(" · ")}
      </p>
    </div>
  );
}

export function ReconciliationOverview({ s }: { s: ReconciliationSummary }) {
  const items: StatItem[] = [
    { label: "Total reconciliations", value: s.total, icon: Scale, sub: "physical counts recorded" },
    {
      label: "Pending",
      value: s.pending,
      icon: FileClock,
      tone: s.pending ? "warning" : "positive",
      sub: "drafts not yet posted",
    },
    {
      label: "Lines with variance",
      value: s.itemsWithVariance,
      icon: AlertTriangle,
      tone: s.itemsWithVariance ? "negative" : "positive",
      sub: "count ≠ system qty",
    },
    {
      label: "Inventory accuracy",
      value: s.accuracy == null ? "—" : `${s.accuracy.toFixed(1)}%`,
      icon: Target,
      tone: s.accuracy == null || s.accuracy >= 98 ? "positive" : "warning",
      sub: "counted vs system qty",
    },
  ];
  const max = Math.max(1, ...s.byGroup.map((g) => Math.max(g.shortage, g.excess)));
  return (
    <div className="space-y-3">
      <StatCards items={items} />
      <Card className="gap-3">
        <CardHeader>
          <CardTitle className="text-sm">Stock variance by classification</CardTitle>
        </CardHeader>
        <CardContent>
          {s.byGroup.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No variances yet — posted counts matched the system.
            </p>
          ) : (
            <div className="space-y-3">
              {s.byGroup.map((g) => (
                <div key={g.name} className="grid grid-cols-[8rem_1fr] items-center gap-3 text-sm">
                  <span className="truncate font-medium">{g.name}</span>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 rounded-full bg-rose-500"
                        style={{ width: `${(g.shortage / max) * 100}%`, minWidth: g.shortage ? 4 : 0 }}
                      />
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {n(g.shortage)} short
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 rounded-full bg-emerald-500"
                        style={{ width: `${(g.excess / max) * 100}%`, minWidth: g.excess ? 4 : 0 }}
                      />
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {n(g.excess)} excess
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
