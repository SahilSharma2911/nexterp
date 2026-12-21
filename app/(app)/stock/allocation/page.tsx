import Link from "next/link";
import { ArrowLeftRight } from "lucide-react";
import { listDealerAllocations } from "@/lib/services/dealer-stock";
import {
  AllocationAnalytics,
  type AllocationStats,
} from "@/features/allocation/allocation-analytics";
import { AllocationFilter } from "@/features/allocation/allocation-filter";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Allocation · Seeka Motor" };
export const dynamic = "force-dynamic";

// Allocation history — every stock transfer to a dealer (and returns back),
// whether raised from the Allocate/Return form or a dealer item-request.
export default async function AllocationPage(props: {
  searchParams: Promise<{ dealer?: string }>;
}) {
  const { dealer } = await props.searchParams;
  const all = await listDealerAllocations();

  // Dealer dropdown is built from every dealer that appears in the history.
  const dealerMap = new Map<string, string>();
  for (const r of all) {
    if (r.dealerId) dealerMap.set(r.dealerId, r.dealerName ?? r.dealerId);
  }
  const dealerOpts = [...dealerMap]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const rows = dealer ? all.filter((r) => r.dealerId === dealer) : all;

  const allocated = rows.filter((r) => r.direction === "ALLOCATE");
  const returned = rows.filter((r) => r.direction === "RETURN");
  const byDealerMap = new Map<string, number>();
  for (const r of allocated) {
    const k = r.dealerName ?? "—";
    byDealerMap.set(k, (byDealerMap.get(k) ?? 0) + r.value);
  }
  const stats: AllocationStats = {
    total: rows.length,
    allocated: allocated.length,
    returned: returned.length,
    netQty:
      allocated.reduce((s, r) => s + r.qty, 0) -
      returned.reduce((s, r) => s + r.qty, 0),
    allocatedValue: allocated.reduce((s, r) => s + r.value, 0),
    byDealer: [...byDealerMap]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8),
  };

  return (
    <>
      <PageHeader
        title="Allocation"
        subtitle="Stock allocated to dealers (and returns) — who got what, when"
        actions={
          <div className="flex items-center gap-2">
            <AllocationFilter dealers={dealerOpts} value={dealer ?? ""} />
            <Button asChild size="sm">
              <Link href="/dms/dealer-stock/allocate">
                <ArrowLeftRight className="size-4" />
                Allocate / Return
              </Link>
            </Button>
          </div>
        }
      />
      <div className="mb-6">
        <AllocationAnalytics stats={stats} />
      </div>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {rows.length === 0 ? (
            dealer ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                No allocations for{" "}
                <span className="font-medium">
                  {dealerMap.get(dealer) ?? "this dealer"}
                </span>
                .{" "}
                <Link href="/stock/allocation" className="text-primary hover:underline">
                  Clear filter
                </Link>
              </p>
            ) : (
              <p className="p-6 text-center text-sm text-muted-foreground">
                No allocations yet.{" "}
                <Link href="/dms/dealer-stock/allocate" className="text-primary hover:underline">
                  Allocate stock to a dealer
                </Link>
                .
              </p>
            )
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Ref</th>
                  <th className="p-3 font-medium">When</th>
                  <th className="p-3 font-medium">Direction</th>
                  <th className="p-3 font-medium">Dealer</th>
                  <th className="p-3 font-medium">Items</th>
                  <th className="p-3 text-right font-medium">Qty</th>
                  <th className="p-3 text-right font-medium">Value</th>
                  <th className="p-3 font-medium">Company warehouse</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="p-3">
                      <Link href={`/stock/allocation/${r.id}`} className="font-mono text-xs text-primary hover:underline">{r.ref}</Link>
                    </td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{fmtDateTime(r.at)}</td>
                    <td className="p-3">
                      {r.direction === "ALLOCATE" ? (
                        <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">Allocated</Badge>
                      ) : (
                        <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400">Returned</Badge>
                      )}
                    </td>
                    <td className="p-3">
                      {r.dealerId ? (
                        <Link href={`/dms/dealers/${r.dealerId}`} className="text-primary hover:underline">{r.dealerName}</Link>
                      ) : (
                        r.dealerName ?? "—"
                      )}
                    </td>
                    <td className="p-3">{r.itemsLabel}</td>
                    <td className="p-3 text-right tabular-nums">{fmtQty(r.qty)}</td>
                    <td className="p-3 text-right tabular-nums">{fmtMoney(r.value)}</td>
                    <td className="p-3 text-muted-foreground">{r.counterparty ?? "—"}</td>
                    <td className="p-3 text-muted-foreground">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
