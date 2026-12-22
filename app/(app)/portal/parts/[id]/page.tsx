import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Package, Plus, Wrench, Car } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getItemById, getItemStock } from "@/lib/services/items";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PortalPartDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { id } = await params;
  const item = await getItemById(id);
  if (!item) notFound();

  const stock = await getItemStock(id);
  const onHand = stock.reduce((s, r) => s + r.onHand, 0);
  const available = stock.reduce((s, r) => s + r.available, 0);
  const inStock = available > 0;
  const isProduct = item.operationalType === "FINISHED_GOOD";
  const noun = isProduct ? "vehicle" : "part";

  return (
    <div className="space-y-4">
      <Link
        href="/portal/parts"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to catalogue
      </Link>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        {/* Image */}
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border bg-muted/40">
          {item.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.imageUrl} alt={item.itemName} className="size-full object-cover" />
          ) : isProduct ? (
            <Car className="size-20 text-muted-foreground/25" />
          ) : (
            <Wrench className="size-20 text-muted-foreground/25" />
          )}
        </div>

        {/* Details */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {item.itemGroup && <Badge variant="secondary">{item.itemGroup}</Badge>}
              {item.brand && <Badge variant="outline">{item.brand}</Badge>}
              <Badge
                className={
                  inStock
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                }
                variant="secondary"
              >
                {inStock ? `${available} ${item.stockUom} available` : "Out of stock"}
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{item.itemName}</h1>
            <p className="font-mono text-xs text-muted-foreground">{item.itemCode}</p>
          </div>

          <div className="flex items-end gap-6 rounded-xl border bg-card p-4">
            <div>
              <div className="text-xs text-muted-foreground">Price</div>
              <div className="text-2xl font-bold tabular-nums">{fmtMoney(item.valuationRate)}</div>
            </div>
            <div className="text-sm text-muted-foreground">
              <span className="tabular-nums font-medium text-foreground">{onHand}</span> on hand ·{" "}
              <span className="tabular-nums font-medium text-foreground">{item.modelNo ?? "—"}</span> model
            </div>
            <Button asChild className="ml-auto">
              <Link href={`/portal/requests/new?item=${item.id}`}>
                <Plus className="size-4" /> Request this {noun}
              </Link>
            </Button>
          </div>

          {item.description && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Description</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{item.description}</CardContent>
            </Card>
          )}

          {item.specifications.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Specifications</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-sm">
                  <tbody>
                    {item.specifications.map((s, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="w-1/3 p-3 text-muted-foreground">{s.label}</td>
                        <td className="p-3 font-medium">{s.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Package className="size-4 text-muted-foreground" /> Availability
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {stock.length === 0 ? (
                <p className="px-6 pb-5 text-sm text-muted-foreground">
                  Not stocked anywhere right now. You can still request it.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-y text-left text-xs text-muted-foreground">
                      <th className="p-3 font-medium">Warehouse</th>
                      <th className="p-3 text-right font-medium">On hand</th>
                      <th className="p-3 text-right font-medium">Available</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stock.map((r) => (
                      <tr key={r.warehouseId} className="border-b last:border-0">
                        <td className="p-3">{r.warehouse}</td>
                        <td className="p-3 text-right tabular-nums">{r.onHand}</td>
                        <td className="p-3 text-right tabular-nums">{r.available}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
