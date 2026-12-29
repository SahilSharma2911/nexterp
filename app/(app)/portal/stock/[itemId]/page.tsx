import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Car,
  Wrench,
  ArrowDownToLine,
  ArrowUpFromLine,
  Warehouse,
  Store,
  ShoppingCart,
} from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerStockItemDetail } from "@/lib/services/dealer-stock";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtQty, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Stock item · Seeka Motor" };
export const dynamic = "force-dynamic";

function Attr({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="mt-0.5 font-medium">{value || "—"}</p>
    </div>
  );
}

export default async function PortalStockItemPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { itemId } = await params;
  const d = await getDealerStockItemDetail(session.dealerId, itemId);
  if (!d) notFound();

  const it = d.item;
  const isVehicle = it.operationalType === "FINISHED_GOOD";
  const tracking =
    it.hasSerialNo && it.hasBatchNo
      ? "Serial / VIN + Batch"
      : it.hasSerialNo
        ? "Serial / VIN"
        : it.hasBatchNo
          ? "Batch"
          : "Standard";

  // Dealer-safe KPIs only — never Seeka's cost valuation (stockValue / avgRate).
  const received = d.movements
    .filter((m) => m.qty > 0)
    .reduce((s, m) => s + m.qty, 0);
  const issued = d.movements
    .filter((m) => m.qty < 0)
    .reduce((s, m) => s - m.qty, 0);
  const stats: StatItem[] = [
    { label: "On hand", value: `${fmtQty(d.qty)} ${it.stockUom}`, color: "blue" },
    { label: "Total received", value: fmtQty(received), color: "green" },
    { label: "Issued / sold", value: fmtQty(issued) },
    { label: "Activity", value: d.movements.length },
  ];

  return (
    <>
      <div className="mb-1">
        <Link
          href="/portal/stock"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> My Stock
        </Link>
      </div>
      <PageHeader
        title={it.itemName}
        subtitle={it.itemCode}
        actions={
          <div className="flex items-center gap-2">
            <Badge
              className={
                d.qty > 0
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
              }
              variant="secondary"
            >
              {d.qty > 0 ? "In stock" : "Out of stock"}
            </Badge>
            {!isVehicle && d.qty > 0 && (
              <Button asChild>
                <Link href={`/portal/stock/${itemId}/sell`}>
                  <ShoppingCart className="size-4" /> Sell to customer
                </Link>
              </Button>
            )}
          </div>
        }
      />

      <div className="space-y-5">
        <StatCards items={stats} count={4} />

        <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          {/* Image + badges */}
          <div className="space-y-4">
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border bg-gradient-to-br from-muted/60 to-muted/20">
              {it.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.imageUrl} alt={it.itemName} className="size-full object-cover" />
              ) : isVehicle ? (
                <Car className="size-20 text-muted-foreground/25" />
              ) : (
                <Wrench className="size-20 text-muted-foreground/25" />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {it.itemGroup && <Badge variant="secondary">{it.itemGroup}</Badge>}
              {it.brand && <Badge variant="outline">{it.brand}</Badge>}
              {isVehicle && (
                <Badge variant="outline">
                  {it.rtoRequired ? "RTO registration required" : "Non-RTO"}
                </Badge>
              )}
            </div>
          </div>

          {/* Details + specs */}
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Details</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
                <Attr label="Category" value={it.itemGroup} />
                <Attr label="Brand" value={it.brand} />
                {it.manufacturer && <Attr label="Manufacturer" value={it.manufacturer} />}
                {isVehicle && <Attr label="Model number" value={it.modelNo} />}
                <Attr label="Unit" value={it.stockUom} />
                {it.taxCode && <Attr label="HSN / tax code" value={it.taxCode} />}
                <Attr label="Tracking" value={tracking} />
                <Attr label="Warehouse" value={d.warehouse} />
                {isVehicle && (
                  <Attr label="Registration" value={it.rtoRequired ? "RTO required" : "Non-RTO"} />
                )}
              </CardContent>
            </Card>

            {it.description && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Description</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  {it.description}
                </CardContent>
              </Card>
            )}

            {it.specifications.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Specifications</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-x-8 sm:grid-cols-2">
                  {it.specifications.map((s, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-3 border-b py-2.5 text-sm last:border-0"
                    >
                      <span className="text-muted-foreground">{s.label}</span>
                      <span className="text-right font-medium">{s.value}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        {/* Where it is now — who holds this item across the network. Shown when
            there's more than just the viewer's own hand (i.e. a distributor). */}
        {d.holders.length > 1 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Where it is now</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {d.holders.map((h, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={`flex size-7 items-center justify-center rounded-md ${
                        h.isSelf
                          ? "bg-primary/10 text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {h.isSelf ? <Warehouse className="size-4" /> : <Store className="size-4" />}
                    </span>
                    <span className="font-medium">
                      {h.isSelf ? "In my hand" : h.name}
                    </span>
                    {!h.isSelf && (
                      <span className="text-xs text-muted-foreground">(allocated)</span>
                    )}
                  </span>
                  <span className="tabular-nums font-semibold">
                    {fmtQty(h.qty)} {it.stockUom}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Activity — the dealer's own received / returned / sold history.
            Internal Seeka voucher types & numbers are never shown. */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Activity</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            {d.movements.length === 0 ? (
              <p className="px-6 py-6 text-center text-sm text-muted-foreground">
                No activity recorded for this item yet.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Date</th>
                    <th className="p-3 font-medium">Activity</th>
                    <th className="p-3 text-right font-medium">Qty</th>
                    <th className="p-3 text-right font-medium">On hand after</th>
                  </tr>
                </thead>
                <tbody>
                  {d.movements.map((m) => {
                    const inbound = m.qty >= 0;
                    return (
                      <tr key={m.id} className="border-b last:border-0">
                        <td className="p-3 whitespace-nowrap text-muted-foreground">
                          {fmtDateTime(m.at)}
                        </td>
                        <td className="p-3">
                          <span className="inline-flex items-center gap-1.5">
                            {inbound ? (
                              <ArrowDownToLine className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <ArrowUpFromLine className="size-3.5 text-rose-600 dark:text-rose-400" />
                            )}
                            {m.label}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <span
                            className={`tabular-nums ${
                              inbound
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {inbound ? "+" : ""}
                            {fmtQty(m.qty)}
                          </span>
                        </td>
                        <td className="p-3 text-right tabular-nums">{fmtQty(m.balanceAfter)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
