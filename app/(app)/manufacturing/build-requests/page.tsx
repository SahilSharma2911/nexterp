import Link from "next/link";
import { Factory } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fmtDateTime, fmtQty } from "@/lib/format";
import { listBuildRequests } from "@/lib/services/allocation";
import { PRIORITY_LABELS } from "@/modules/dms/allocation/schema";

export const metadata = { title: "Build Requests · Seeka Motor" };
export const dynamic = "force-dynamic";

// Production team's inbox: dealer / distributor allocation requests whose
// shortfall was handed to Production to manufacture (B-5).
export default async function BuildRequestsPage() {
  const rows = await listBuildRequests();
  const totalShort = rows.reduce((s, r) => s + r.shortfall, 0);

  return (
    <>
      <PageHeader
        title="Build Requests"
        subtitle="Dealer & distributor demand handed to Production to manufacture"
      />

      {rows.length > 0 && (
        <p className="mb-4 rounded-md border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-800 dark:text-blue-300">
          <span className="font-semibold">{rows.length}</span> build request
          {rows.length === 1 ? "" : "s"} from the network ·{" "}
          <span className="font-semibold">{fmtQty(totalShort)}</span> unit(s) to produce.
        </p>
      )}

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Request</th>
                <th className="p-3 font-medium">From</th>
                <th className="p-3 font-medium">Product</th>
                <th className="p-3 text-right font-medium">Requested</th>
                <th className="p-3 text-right font-medium">Allocated</th>
                <th className="p-3 text-right font-medium">To build</th>
                <th className="p-3 font-medium">Priority</th>
                <th className="p-3 font-medium">Sent</th>
                <th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="p-3 font-mono text-xs">{r.name}</td>
                  <td className="p-3">
                    {r.dealer}
                    <Badge variant="outline" className="ml-2 text-[10px]">
                      {r.dealerType === "DISTRIBUTOR" ? "Distributor" : "Dealer"}
                    </Badge>
                  </td>
                  <td className="p-3">
                    {r.model}
                    {r.variant && (
                      <span className="ml-1 text-xs text-muted-foreground">
                        {r.variant}
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-right tabular-nums">{fmtQty(r.qty)}</td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {fmtQty(r.qtyAllocated)}
                  </td>
                  <td className="p-3 text-right font-medium tabular-nums text-blue-700 dark:text-blue-400">
                    {fmtQty(r.shortfall)}
                  </td>
                  <td className="p-3">
                    {PRIORITY_LABELS[r.priority] ?? r.priority}
                  </td>
                  <td className="p-3 whitespace-nowrap text-muted-foreground">
                    {r.sentAt ? fmtDateTime(r.sentAt) : "—"}
                  </td>
                  <td className="p-3">
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={`/manufacturing/production-plans/new?qty=${r.shortfall}`}
                      >
                        <Factory className="size-4" />
                        Plan build
                      </Link>
                    </Button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-muted-foreground">
                    No build requests. Dealers/distributors send shortfalls here
                    from DMS › Allocation.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}
