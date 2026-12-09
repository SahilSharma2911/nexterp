"use client";

import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, Activity } from "lucide-react";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoneyShort, fmtQty, fmtDateTime } from "@/lib/format";

type Cat = { name: string; value: number };

export type ActivityRow = {
  id: string;
  when: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  warehouse: string;
  voucherType: string;
  voucherNo: string;
  href: string | null;
  qty: number;
};

export type InventoryInsightsData = {
  composition: { available: number; reserved: number; held: number };
  ageing: Cat[];
  reservations: {
    active: number;
    fulfilled: number;
    released: number;
    byPurpose: Cat[];
  };
  activity: ActivityRow[];
};

// Stock-native analytics for the Inventory & Supply dashboard: how the on-hand
// balance splits, how old it is, what it's committed to, and what just moved.
export function InventoryInsights({ d }: { d: InventoryInsightsData }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <CategoryBarChart
          title="Stock composition"
          data={[
            { name: "Available", value: d.composition.available },
            { name: "Reserved", value: d.composition.reserved },
            { name: "Held (QI/blocked)", value: d.composition.held },
          ]}
          colors={["#10b981", "#f59e0b", "#94a3b8"]}
          valueFormatter={fmtQty}
          emptyMessage="No stock on hand yet."
          hrefFor={(n) =>
            n === "Available" ? "/stock/balance" : "/stock/reservations"
          }
        />

        <CategoryBarChart
          title="Stock ageing by value"
          data={d.ageing}
          colors={["#10b981", "#2563eb", "#f59e0b", "#ef4444"]}
          valueFormatter={fmtMoneyShort}
          emptyMessage="No aged stock yet."
          hrefFor={() => "/stock/ageing"}
        />

        <CategoryBarChart
          title="Reservations by purpose"
          data={d.reservations.byPurpose}
          valueFormatter={fmtQty}
          emptyMessage="Nothing reserved right now."
          hrefFor={() => "/stock/reservations"}
          insights
          secondaryInsight={{
            label: "This month",
            value: `${d.reservations.fulfilled} fulfilled`,
            sub: `${d.reservations.released} released · ${d.reservations.active} active`,
            href: "/stock/reservations",
          }}
        />
      </div>

      {/* Recent stock activity — the latest ledger movements */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Activity className="size-4 text-primary" /> Recent stock activity
          </CardTitle>
          <Link
            href="/stock/ledger"
            className="text-xs font-medium text-primary hover:underline"
          >
            View ledger
          </Link>
        </CardHeader>
        <CardContent>
          {d.activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">No stock movements yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {d.activity.map((a) => {
                const isIn = a.qty >= 0;
                const Icon = isIn ? ArrowDownToLine : ArrowUpFromLine;
                return (
                  <li key={a.id} className="flex items-center gap-3 py-2">
                    <span
                      className={
                        "flex size-8 shrink-0 items-center justify-center rounded-full " +
                        (isIn
                          ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300")
                      }
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <Link
                        href={`/stock/items/${a.itemId}`}
                        className="block truncate font-medium hover:underline"
                      >
                        {a.itemName}
                      </Link>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {a.href ? (
                          <Link href={a.href} className="text-primary hover:underline">
                            {a.voucherType} {a.voucherNo}
                          </Link>
                        ) : (
                          <span>
                            {a.voucherType} {a.voucherNo}
                          </span>
                        )}{" "}
                        · {a.warehouse} · {fmtDateTime(a.when)}
                      </span>
                    </span>
                    <span
                      className={
                        "shrink-0 text-sm font-bold tabular-nums " +
                        (isIn
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400")
                      }
                    >
                      {isIn ? "+" : "−"}
                      {fmtQty(Math.abs(a.qty))}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
