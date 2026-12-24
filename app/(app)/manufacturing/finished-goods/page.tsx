import Link from "next/link";
import { Factory, MapPin, PackageCheck, Truck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fmtMoney, fmtQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getFinishedGoods } from "@/lib/services/finished-goods";
import { FinishedGoodsAnalytics } from "@/features/finished-goods/finished-goods-analytics";

export const metadata = { title: "Finished Goods · Seeka Motor" };
export const dynamic = "force-dynamic";

// Finished product navigation: manufactured products and where they are
// available (per-warehouse free stock), the internal view of a showroom.
export default async function FinishedGoodsPage() {
  const products = await getFinishedGoods();
  const inStock = products.filter((p) => p.totalAvailable > 0).length;
  const retailValue = products.reduce(
    (s, p) => s + p.totalAvailable * p.salesRate,
    0,
  );

  return (
    <>
      <PageHeader
        title="Finished Goods"
        subtitle="Manufactured products and where they are available for sale"
      />

      <FinishedGoodsAnalytics
        total={products.length}
        inStock={inStock}
        outOfStock={products.length - inStock}
        retailValue={retailValue}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => (
          <Card key={p.itemId} className="overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/stock/items/${p.itemId}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {p.itemName}
                  </Link>
                  <p className="font-mono text-xs text-muted-foreground">
                    {p.itemCode}
                    {p.variantOf && (
                      <span className="ml-1 text-muted-foreground">· {p.variantOf}</span>
                    )}
                  </p>
                </div>
                {p.salesRate > 0 && (
                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    {fmtMoney(p.salesRate)}
                  </span>
                )}
              </div>

              <div className="mt-3 flex items-baseline gap-1.5">
                <PackageCheck
                  className={cn(
                    "size-4",
                    p.totalAvailable > 0 ? "text-emerald-600" : "text-muted-foreground",
                  )}
                />
                <span
                  className={cn(
                    "text-2xl font-semibold tabular-nums",
                    p.totalAvailable > 0 ? "text-emerald-600" : "text-muted-foreground",
                  )}
                >
                  {fmtQty(p.totalAvailable)}
                </span>
                <span className="text-xs text-muted-foreground">available</span>
              </div>

              {p.warehouses.length > 0 ? (
                <ul className="mt-2 space-y-1">
                  {p.warehouses.map((w) => (
                    <li
                      key={w.warehouseId}
                      className="flex items-center justify-between text-xs"
                    >
                      <Link
                        href={`/stock/warehouses/${w.warehouseId}`}
                        className="flex items-center gap-1 text-muted-foreground hover:text-primary hover:underline"
                      >
                        <MapPin className="size-3" />
                        {w.name}
                      </Link>
                      <span className="tabular-nums">{fmtQty(w.available)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-amber-600">
                  Out of stock — build to order
                </p>
              )}

              <div className="mt-3 flex gap-2">
                <Button asChild size="sm" variant="outline" className="flex-1">
                  <Link href="/manufacturing/work-order/new">
                    <Factory className="size-4" />
                    Build
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="flex-1">
                  <Link href={`/dms/vehicles/new?itemId=${p.itemId}`}>
                    <Truck className="size-4" />
                    Allocate
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {products.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No finished goods yet. Items produced by a BOM (or flagged Finished
            Good) appear here.
          </p>
        )}
      </div>
    </>
  );
}
