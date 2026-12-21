"use client";

import { PackageX, Trash2, Undo2, ClipboardList } from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { fmtQty } from "@/lib/format";
import { useRejections } from "./queries";

// Analytics for the rejections / damage register. Open = damaged stock still on
// hand awaiting a decision; events give the lifetime reported / scrapped /
// restored totals and the mix of where defects were found.
export function RejectionAnalytics() {
  const { data, isLoading } = useRejections();
  const open = data?.open ?? [];
  const events = data?.events ?? [];

  const sumBy = (action: string) =>
    events.filter((e) => e.action === action).reduce((s, e) => s + e.qty, 0);
  const openQty = open.reduce((s, r) => s + r.qty, 0);

  // Where defects were found — parsed from the "[source] reason" prefix we store
  // on each report.
  const bySource = new Map<string, number>();
  for (const e of events) {
    if (e.action !== "REPORTED") continue;
    const m = e.reason?.match(/^\[([^\]]+)\]/);
    const name = m ? m[1] : "Unspecified";
    bySource.set(name, (bySource.get(name) ?? 0) + e.qty);
  }
  const sourceData = [...bySource]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const items: StatItem[] = [
    {
      label: "Awaiting decision",
      value: fmtQty(openQty),
      icon: PackageX,
      tone: openQty > 0 ? "negative" : "positive",
      sub: `held across ${open.length} item${open.length === 1 ? "" : "s"} — not sellable`,
    },
    {
      label: "Scrapped",
      value: fmtQty(sumBy("SCRAPPED")),
      icon: Trash2,
      color: "rose",
      sub: "written off the ledger for good",
    },
    {
      label: "Restored",
      value: fmtQty(sumBy("RESTORED")),
      icon: Undo2,
      color: "green",
      sub: "repaired / returned to sellable stock",
    },
    {
      label: "Reported (all time)",
      value: fmtQty(sumBy("REPORTED")),
      icon: ClipboardList,
      color: "amber",
      sub: "total damage ever logged",
    },
  ];

  return (
    <div className="space-y-3">
      <StatCards items={items} loading={isLoading} />
      <CategoryBarChart
        title="Damage by source"
        data={sourceData}
        emptyMessage="No damage reported yet."
        insights
      />
    </div>
  );
}
