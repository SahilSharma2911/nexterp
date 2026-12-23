import Link from "next/link";
import { Boxes, Warehouse } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty } from "@/lib/format";
import { getSession } from "@/lib/auth";
import {
  listProductionStores,
  isScopedProductionUser,
} from "@/lib/services/production-stores";

export const metadata = { title: "Production Stores · Seeka Motor" };
export const dynamic = "force-dynamic";

// What each production team holds. Materials are granted into a production store
// via an approved "For production" request, and Work Orders build only from it.
// Admin/Director see every store; a production-team user sees only their own.
export default async function ProductionStoresPage() {
  const session = await getSession();
  const stores = await listProductionStores(session);
  const scoped = await isScopedProductionUser(session);

  return (
    <>
      <PageHeader
        title="Production Stores"
        subtitle={
          scoped
            ? "Stock your production team currently holds"
            : "Stock held by each production team — granted in before a build"
        }
      />

      {stores.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No production store yet. Create a warehouse with type{" "}
            <span className="font-medium">Work In Progress</span> in{" "}
            <Link href="/stock/warehouses/new" className="text-primary hover:underline">
              Stock › Warehouses
            </Link>
            , then grant materials to it from a &ldquo;For production&rdquo; request.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {stores.map((s) => (
            <Card key={s.id}>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Warehouse className="size-4 text-muted-foreground" />
                  <Link
                    href={`/stock/warehouses/${s.id}`}
                    className="hover:underline"
                  >
                    {s.warehouseName}
                  </Link>
                  {s.departmentName && (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                      {s.departmentName}
                    </span>
                  )}
                  <span className="text-muted-foreground">
                    · {s.itemCount} item{s.itemCount === 1 ? "" : "s"}
                  </span>
                </CardTitle>
                <span className="text-xs text-muted-foreground">
                  Total value:{" "}
                  <span className="font-semibold text-foreground">
                    {fmtMoney(s.totalValue)}
                  </span>
                </span>
              </CardHeader>
              <CardContent className="p-0">
                {s.team.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-4 py-3">
                    <span className="text-xs font-medium text-muted-foreground">Team:</span>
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
                  </div>
                )}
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
          ))}
        </div>
      )}
    </>
  );
}
