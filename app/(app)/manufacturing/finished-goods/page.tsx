import Link from "next/link";
import { Factory, PackageCheck, Truck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fmtMoney, fmtQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getFinishedGoods, finishedGoodsAnalytics } from "@/lib/services/finished-goods";
import { FinishedGoodsAnalytics } from "@/features/finished-goods/finished-goods-analytics";

export const metadata = { title: "Finished Goods · Seeka Motor" };
export const dynamic = "force-dynamic";

// Finished product navigation: products built via work orders and which team
// built them — the internal view of the showroom.
export default async function FinishedGoodsPage() {
  const [products, analytics] = await Promise.all([
    getFinishedGoods(),
    finishedGoodsAnalytics(),
  ]);

  return (
    <>
      <PageHeader
        title="Finished Goods"
        subtitle="Products made from a BoM — quantity = units actually built via Work Orders, credited to the department that built them (seeded or transferred-in stock isn't counted)"
      />

      <FinishedGoodsAnalytics data={analytics} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => {
          const built = p.totalProduced > 0;
          return (
            <Card key={p.itemId} className="overflow-hidden pt-0 transition-shadow hover:shadow-md">
              <Link href={`/manufacturing/finished-goods/${p.itemId}`}>
                {/* Product image or a tinted fallback. */}
                <div className="relative flex h-36 items-center justify-center overflow-hidden bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt="" className="size-full object-cover" />
                  ) : (
                    <Factory className="size-10 text-foreground/25" />
                  )}
                  <span
                    className={cn(
                      "absolute right-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
                      built
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
                    )}
                  >
                    <PackageCheck className="size-3" />
                    {built ? `${fmtQty(p.totalProduced)} built` : "Build to order"}
                  </span>
                </div>
              </Link>

              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/manufacturing/finished-goods/${p.itemId}`}
                      className="font-semibold hover:text-primary hover:underline"
                    >
                      {p.itemName}
                    </Link>
                    <p className="font-mono text-xs text-muted-foreground">
                      {p.itemCode}
                      {p.variantOf && <span className="ml-1">· {p.variantOf}</span>}
                    </p>
                  </div>
                  {p.salesRate > 0 && (
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {fmtMoney(p.salesRate)}
                    </span>
                  )}
                </div>

                {p.byDepartment.length > 0 ? (
                  <div className="border-t pt-2">
                    <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      Built by department
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {p.byDepartment.slice(0, 3).map((d) => (
                        <span
                          key={d.name}
                          className="inline-flex items-center gap-1 rounded-full border bg-muted/40 py-0.5 pl-1.5 pr-2 text-xs font-medium"
                          title={`${d.name} built ${fmtQty(d.qty)}`}
                        >
                          <span className="flex size-4 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <Factory className="size-2.5" />
                          </span>
                          {d.name}
                          <span className="tabular-nums text-muted-foreground">· {fmtQty(d.qty)}</span>
                        </span>
                      ))}
                      {p.byDepartment.length > 3 && (
                        <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                          +{p.byDepartment.length - 3}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="border-t pt-2 text-xs text-muted-foreground">
                    Not built yet — produce it with a Work Order.
                  </p>
                )}

                <div className="flex gap-2">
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
          );
        })}
        {products.length === 0 && (
          <Card className="sm:col-span-2 lg:col-span-3">
            <CardContent className="p-6 text-sm text-muted-foreground">
              No finished goods yet. An item appears here once it has a BoM —
              define one in Manufacturing › BOM.
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
