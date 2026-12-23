import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Boxes, Factory, PackagePlus, Users, Warehouse } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import { getSession } from "@/lib/auth";
import { productionStoreDetail } from "@/lib/services/production-stores";

export const metadata = { title: "Production Store · Seeka Motor" };
export const dynamic = "force-dynamic";

const WO_STATUS: Record<string, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export default async function ProductionStoreDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const session = await getSession();
  const s = await productionStoreDetail(session, id);
  if (!s) notFound();

  return (
    <>
      <div className="mb-4">
        <Link
          href="/manufacturing/production-stores"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Production Stores
        </Link>
      </div>

      <PageHeader
        title={s.warehouseName}
        subtitle={
          s.departmentName
            ? `${s.departmentName} team · ${s.itemCount} item(s) on hand`
            : `${s.itemCount} item(s) on hand`
        }
        actions={
          <span className="text-sm text-muted-foreground">
            On-hand value:{" "}
            <span className="font-semibold text-foreground">
              {fmtMoney(s.totalValue)}
            </span>
          </span>
        }
      />

      <div className="space-y-6">
        {/* Team */}
        {s.team.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Users className="size-4 text-muted-foreground" />
                Team ({s.team.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {s.team.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1 rounded-full border bg-background px-2 py-0.5 text-xs"
                  title={m.email}
                >
                  {m.name}
                  {m.isManager && (
                    <span className="font-medium text-primary">· manager</span>
                  )}
                </span>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Current inventory */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Warehouse className="size-4 text-muted-foreground" />
              Inventory on hand ({s.rows.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {s.rows.length === 0 ? (
              <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
                <Boxes className="size-4" />
                Empty — nothing has been granted to this store yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-xs text-muted-foreground">
                      <th className="p-3 text-left font-medium">Item</th>
                      <th className="p-3 text-right font-medium">On hand</th>
                      <th className="p-3 text-right font-medium">Reserved</th>
                      <th className="p-3 text-right font-medium">Available</th>
                      <th className="p-3 text-right font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.rows.map((r) => (
                      <tr key={r.itemId} className="border-b last:border-0">
                        <td className="p-3">
                          <Link
                            href={`/stock/items/${r.itemId}`}
                            className="text-primary hover:underline"
                          >
                            {r.itemCode} — {r.itemName}
                          </Link>
                        </td>
                        <td className="p-3 text-right tabular-nums">
                          {fmtQty(r.onHand)}
                          {r.uom ? ` ${r.uom}` : ""}
                        </td>
                        <td className="p-3 text-right tabular-nums text-muted-foreground">
                          {fmtQty(r.reserved)}
                        </td>
                        <td className="p-3 text-right font-medium tabular-nums">
                          {fmtQty(r.available)}
                        </td>
                        <td className="p-3 text-right tabular-nums">
                          {fmtMoney(r.stockValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Materials granted to this team */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <PackagePlus className="size-4 text-muted-foreground" />
              Allocated to this team ({s.grants.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {s.grants.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">
                No materials granted yet. Raise a &ldquo;For production&rdquo;
                request targeting this store; once approved, it&apos;s transferred
                in and appears here.
              </p>
            ) : (
              <ul className="divide-y">
                {s.grants.map((g) => (
                  <li key={g.id} className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/stock/item-requests/${g.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {g.name}
                      </Link>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="secondary">{g.status}</Badge>
                        {fmtDateTime(g.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {g.fromWarehouse ? `From ${g.fromWarehouse} · ` : ""}
                      {g.lines
                        .map((l) => `${l.itemCode} ×${fmtQty(l.qty)}`)
                        .join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Work orders built from this store */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Factory className="size-4 text-muted-foreground" />
              Work orders built here ({s.workOrders.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {s.workOrders.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">
                No work orders built from this store yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-xs text-muted-foreground">
                      <th className="p-3 text-left font-medium">Work order</th>
                      <th className="p-3 text-left font-medium">Product · BoM</th>
                      <th className="p-3 text-right font-medium">Qty</th>
                      <th className="p-3 text-right font-medium">Produced</th>
                      <th className="p-3 text-left font-medium">Status</th>
                      <th className="p-3 text-left font-medium">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.workOrders.map((w) => (
                      <tr key={w.id} className="border-b last:border-0">
                        <td className="p-3">
                          <Link
                            href={`/manufacturing/work-order/${w.id}`}
                            className="font-medium text-primary hover:underline"
                          >
                            {w.name}
                          </Link>
                        </td>
                        <td className="p-3">
                          {w.product}
                          <span className="text-muted-foreground"> · {w.bomName}</span>
                        </td>
                        <td className="p-3 text-right tabular-nums">{fmtQty(w.qty)}</td>
                        <td className="p-3 text-right tabular-nums">
                          {fmtQty(w.producedQty)}
                          {w.rejectedQty > 0 && (
                            <span className="text-rose-600"> (−{fmtQty(w.rejectedQty)})</span>
                          )}
                        </td>
                        <td className="p-3">
                          <Badge variant="secondary">
                            {WO_STATUS[w.status] ?? w.status}
                          </Badge>
                        </td>
                        <td className="p-3 whitespace-nowrap text-muted-foreground">
                          {fmtDateTime(w.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
