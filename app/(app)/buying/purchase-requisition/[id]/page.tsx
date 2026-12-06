import { notFound } from "next/navigation";
import Link from "next/link";
import { Printer } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtDateTime, fmtMoney, fmtQty, fmtRate } from "@/lib/format";
import { getRequisition } from "@/lib/services/purchase-requisition";
import { RequisitionActions } from "@/features/purchase-requisition/requisition-actions";

export const metadata = { title: "Purchase Requisition · Seeka Motor" };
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

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value ?? "—"}</p>
    </div>
  );
}

export default async function RequisitionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const r = await getRequisition(id);
  if (!r) notFound();

  return (
    <>
      <PageHeader
        title={r.name}
        subtitle={
          r.bomName ? `For manufacturing ${r.bomName}` : "Material purchase request"
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={STATUS_STYLE[r.status]}>
              {STATUS_LABEL[r.status] ?? r.status}
            </Badge>
            <Button asChild variant="outline">
              <Link href={`/buying/purchase-requisition/${r.id}/print`}>
                <Printer className="size-4" />
                PDF
              </Link>
            </Button>
            <RequisitionActions id={r.id} status={r.status} />
          </div>
        }
      />

      <Card className="mb-6">
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Finished product" value={r.finishedItemCode ?? "—"} />
          <Meta
            label="Target build"
            value={r.targetQty != null ? `${fmtQty(r.targetQty)} unit(s)` : "—"}
          />
          <Meta label="Warehouse" value={r.warehouseName ?? "All"} />
          <Meta
            label="Required by"
            value={r.requiredBy ? fmtDateTime(r.requiredBy) : "—"}
          />
          <Meta label="Raised" value={fmtDateTime(r.createdAt)} />
          <Meta label="Raised by" value={r.createdBy ?? "—"} />
          {r.remarks && (
            <div className="sm:col-span-2">
              <Meta label="Remarks" value={r.remarks} />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Items to procure</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Item</th>
                <th className="p-3 text-right font-medium">Required</th>
                <th className="p-3 text-right font-medium">Ordered</th>
                <th className="p-3 text-right font-medium">Remaining</th>
                <th className="p-3 text-right font-medium">Est. rate</th>
                <th className="p-3 text-right font-medium">Est. value</th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((it) => (
                <tr key={it.id} className="border-b last:border-0">
                  <td className="p-3">
                    <span className="font-mono text-xs">{it.itemCode}</span>
                    <span className="ml-2 text-muted-foreground">{it.itemName}</span>
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(it.qty)} {it.uom}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {it.orderedQty > 0 ? fmtQty(it.orderedQty) : "—"}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {it.remaining > 0 ? fmtQty(it.remaining) : "—"}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {fmtRate(it.estRate)}
                  </td>
                  <td className="p-3 text-right tabular-nums">{fmtMoney(it.estAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Traceability log: where it came from and what it became */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-sm">History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-start gap-3">
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
            <div>
              <p>
                <span className="font-medium">Raised</span> from Material Planning
                {r.bomName ? ` for ${r.bomName}` : ""}
                {r.targetQty != null ? ` (${fmtQty(r.targetQty)} unit(s))` : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                {fmtDateTime(r.createdAt)}
                {r.createdBy ? ` · ${r.createdBy}` : ""}
              </p>
            </div>
          </div>
          {r.purchaseOrders.map((po) => (
            <div key={po.id} className="flex items-start gap-3">
              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-emerald-500" />
              <div>
                <p>
                  <span className="font-medium">Purchase Order generated</span> —{" "}
                  <Link
                    href={`/buying/purchase-order/${po.id}`}
                    className="font-mono text-xs text-primary hover:underline"
                  >
                    {po.name}
                  </Link>{" "}
                  → {po.supplier} · {fmtMoney(po.grandTotal)} ({po.approvalStatus})
                </p>
                <p className="text-xs text-muted-foreground">
                  {fmtDateTime(po.createdAt)}
                  {po.createdBy ? ` · ${po.createdBy}` : ""}
                </p>
              </div>
            </div>
          ))}
          {r.purchaseOrders.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No purchase orders generated yet — the Purchasing team reviews this
              request, confirms suppliers, then generates POs.
            </p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
