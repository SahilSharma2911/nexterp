import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fmtDateTime, fmtQty } from "@/lib/format";
import { listRequisitions } from "@/lib/services/purchase-requisition";
import { RequisitionAnalytics } from "@/features/purchase-requisition/requisition-analytics";

export const metadata = { title: "Purchase Requisitions · Seeka Motor" };
export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  PENDING: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  PARTIALLY_ORDERED: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  ORDERED: "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400",
  CANCELLED: "border-muted bg-muted text-muted-foreground",
};
const STATUS_LABEL: Record<string, string> = {
  PENDING: "Pending",
  PARTIALLY_ORDERED: "Partly ordered",
  ORDERED: "Ordered",
  CANCELLED: "Cancelled",
};

export default async function PurchaseRequisitionsPage() {
  const reqs = await listRequisitions();
  const count = (s: string) => reqs.filter((r) => r.status === s).length;
  const pending = count("PENDING");
  const partlyOrdered = count("PARTIALLY_ORDERED");
  const open = pending + partlyOrdered;

  return (
    <>
      <PageHeader
        title="Purchase Requisitions"
        subtitle="Material purchase requests raised by Material Planning — review, confirm suppliers, then generate POs"
      />

      <RequisitionAnalytics
        total={reqs.length}
        pending={pending}
        partlyOrdered={partlyOrdered}
        ordered={count("ORDERED")}
      />

      {open > 0 && (
        <p className="mb-4 rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-800 dark:text-amber-300">
          <span className="font-semibold">{open}</span> purchase request
          {open === 1 ? "" : "s"} awaiting the Purchasing team.
        </p>
      )}

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Request</th>
                <th className="p-3 font-medium">For manufacturing</th>
                <th className="p-3 text-right font-medium">Target</th>
                <th className="p-3 text-right font-medium">Items</th>
                <th className="p-3 font-medium">Warehouse</th>
                <th className="p-3 font-medium">Raised</th>
                <th className="p-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {reqs.map((r) => (
                <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="p-3">
                    <Link
                      href={`/buying/purchase-requisition/${r.id}`}
                      className="font-mono text-xs font-medium text-primary hover:underline"
                    >
                      {r.name}
                    </Link>
                  </td>
                  <td className="p-3">
                    {r.bomName ?? "—"}
                    {r.finishedItemCode && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {r.finishedItemCode}
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {r.targetQty != null ? fmtQty(r.targetQty) : "—"}
                  </td>
                  <td className="p-3 text-right tabular-nums">{r.itemCount}</td>
                  <td className="p-3 text-muted-foreground">{r.warehouseName ?? "—"}</td>
                  <td className="p-3 whitespace-nowrap text-muted-foreground">
                    {fmtDateTime(r.createdAt)}
                    {r.createdBy && (
                      <span className="ml-1 text-xs">· {r.createdBy}</span>
                    )}
                  </td>
                  <td className="p-3">
                    <Badge variant="outline" className={STATUS_STYLE[r.status]}>
                      {STATUS_LABEL[r.status] ?? r.status}
                    </Badge>
                  </td>
                </tr>
              ))}
              {reqs.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    No purchase requests yet. Raise one from a saved material plan.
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
