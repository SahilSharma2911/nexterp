"use client";

import Link from "next/link";
import { PackageX, Trash2, Undo2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtQty, fmtDateTime } from "@/lib/format";
import { useRejections } from "./queries";
import { RejectionAnalytics } from "./rejection-analytics";

const ACTION_STYLE: Record<string, string> = {
  REPORTED:
    "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
  SCRAPPED: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300",
  RESTORED:
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
};
const ACTION_LABEL: Record<string, string> = {
  REPORTED: "Reported",
  SCRAPPED: "Scrapped",
  RESTORED: "Restored",
};

export function RejectionsView() {
  const { data } = useRejections();
  const open = data?.open ?? [];
  const events = data?.events ?? [];
  const totalDamaged = open.reduce((s, r) => s + r.qty, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <PackageX className="size-5 text-rose-600" /> Rejections / Damage
          </h1>
          <p className="text-sm text-muted-foreground">
            Pull defective stock out of sellable inventory, then scrap it or put
            it back once repaired.
          </p>
        </div>
        <Button asChild>
          <Link href="/stock/rejections/new">
            <AlertTriangle className="size-4" /> Report damage
          </Link>
        </Button>
      </div>

      <RejectionAnalytics />

      {/* Awaiting a decision */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm">
            Awaiting a decision
            {totalDamaged > 0 && (
              <span className="ml-2 text-muted-foreground">
                {fmtQty(totalDamaged)} held across {open.length}{" "}
                {open.length === 1 ? "line" : "lines"}
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {open.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nothing damaged right now — all stock is sellable.
            </p>
          ) : (
            <>
              {/* Plain-English explainer — damaged stock is still counted until a
                  decision is made. First-timers miss this. */}
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs dark:border-amber-500/20 dark:bg-amber-500/5">
                <p className="text-amber-900 dark:text-amber-200">
                  <b>Store / Admin</b> decides each of these. Damaged stock is{" "}
                  <b>still on hand</b> (it&apos;s counted in inventory) but{" "}
                  <b>not sellable</b> — pick an outcome for each line:
                </p>
                <ul className="mt-2 space-y-1 text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <Trash2 className="mt-0.5 size-3.5 shrink-0 text-rose-600" />
                    <span>
                      <b className="text-foreground">Scrap</b> — writes it off
                      inventory for good: on-hand drops and its value comes off the
                      books. Use for truly dead stock.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Undo2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                    <span>
                      <b className="text-foreground">Restore</b> — puts it back as
                      sellable: repaired, or it was reported by mistake.
                    </span>
                  </li>
                </ul>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Item</th>
                      <th className="py-2 pr-3 font-medium">Warehouse</th>
                      <th className="py-2 pr-3 text-right font-medium">Damaged</th>
                      <th className="py-2 pr-3 font-medium">Inventory status</th>
                      <th className="py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {open.map((r) => {
                      const q = `item=${r.itemId}&wh=${r.warehouseId}`;
                      return (
                        <tr key={`${r.itemId}:${r.warehouseId}`} className="border-b">
                          <td className="py-2 pr-3">
                            <div className="font-medium">{r.itemName}</div>
                            <div className="text-xs text-muted-foreground">
                              {r.itemCode}
                            </div>
                          </td>
                          <td className="py-2 pr-3">{r.warehouse}</td>
                          <td className="py-2 pr-3 text-right font-semibold tabular-nums text-rose-600">
                            {fmtQty(r.qty)}
                          </td>
                          <td className="py-2 pr-3">
                            <Badge
                              variant="outline"
                              className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                            >
                              On hand · not sellable
                            </Badge>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              Still in inventory until you scrap it
                            </p>
                          </td>
                          <td className="py-2 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <div className="flex justify-end gap-2">
                                <Button asChild size="sm" variant="outline">
                                  <Link href={`/stock/rejections/dispose?${q}&mode=restore`}>
                                    <Undo2 className="size-4" /> Restore
                                  </Link>
                                </Button>
                                <Button asChild size="sm" variant="destructive">
                                  <Link href={`/stock/rejections/dispose?${q}&mode=scrap`}>
                                    <Trash2 className="size-4" /> Scrap
                                  </Link>
                                </Button>
                              </div>
                              <p className="text-[11px] text-muted-foreground">
                                Restore → back to sellable · Scrap → off inventory
                              </p>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">History</CardTitle>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No damage activity yet.
            </p>
          ) : (
            <ul className="divide-y text-sm">
              {events.map((e) => (
                <li key={e.id} className="flex items-start gap-3 py-2">
                  <span
                    className={
                      "mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium " +
                      (ACTION_STYLE[e.action] ?? "")
                    }
                  >
                    {ACTION_LABEL[e.action] ?? e.action}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{e.itemName}</span>{" "}
                    <span className="text-xs text-muted-foreground">
                      {e.itemCode} · {e.warehouse}
                    </span>
                    {e.reason && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {e.reason}
                      </span>
                    )}
                    <span className="block text-[11px] text-muted-foreground">
                      {fmtDateTime(e.when)}
                      {e.by ? ` · ${e.by}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {fmtQty(e.qty)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
