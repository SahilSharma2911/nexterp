import Link from "next/link";
import { ArrowLeftRight } from "lucide-react";
import { listDealerAllocations } from "@/lib/services/dealer-stock";
import {
  AllocationAnalytics,
  type AllocationStats,
} from "@/features/allocation/allocation-analytics";
import { AllocationFilter } from "@/features/allocation/allocation-filter";
import { AllocationRow } from "@/features/allocation/allocation-row";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DistributionNav } from "@/features/distribution/distribution-nav";

export const metadata = { title: "Distribution · Allocate & Sell · Seeka Motor" };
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
        title="Distribution"
        subtitle="Allocate & Sell — allocate or sell to a dealer, sell to a customer, issue under warranty, or take a return"
        actions={
          <div className="flex items-center gap-2">
            <AllocationFilter dealers={dealerOpts} value={dealer ?? ""} />
            <Button asChild size="sm">
              <Link href="/stock/allocation/new">
                <ArrowLeftRight className="size-4" />
                New Allocation / Sale
              </Link>
            </Button>
          </div>
        }
      />
      <DistributionNav />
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
                <Link href="/stock/allocation/new" className="text-primary hover:underline">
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
                  <AllocationRow key={r.id} row={r} />
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
