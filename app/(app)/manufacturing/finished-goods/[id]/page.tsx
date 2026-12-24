import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Boxes,
  Car,
  Factory,
  Layers,
  PackageCheck,
  Truck,
  Users,
  Warehouse,
  History,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import { getFinishedGood } from "@/lib/services/finished-goods";
import { FinishedGoodBuildTrend } from "@/features/finished-goods/fg-build-trend";

export const metadata = { title: "Finished Good · Seeka Motor" };
export const dynamic = "force-dynamic";

const WO_STATUS: Record<string, { label: string; tone: string }> = {
  NOT_STARTED: { label: "Not started", tone: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
  IN_PROCESS: { label: "In process", tone: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  COMPLETED: { label: "Completed", tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  CANCELLED: { label: "Cancelled", tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
};

export default async function FinishedGoodDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const fg = await getFinishedGood(id);
  if (!fg) notFound();

  const built = fg.totalBuilt;
  const inStock = built > 0;
  const stats = [
    { label: "Built via work orders", value: `${fmtQty(built)} ${fg.uom}`, Icon: Factory, chip: "bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/20" },
    { label: "Physically in stock", value: `${fmtQty(fg.totalAvailable)} ${fg.uom}`, Icon: PackageCheck, chip: "bg-blue-50 text-blue-600 ring-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/20" },
    { label: "Work orders", value: String(fg.workOrders.length), Icon: Boxes, chip: "bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/20" },
    { label: "Units allocated", value: String(fg.units.length), Icon: Car, chip: "bg-violet-50 text-violet-600 ring-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/20" },
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/manufacturing/finished-goods"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Finished Goods
      </Link>

      {/* Banner header */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="relative flex h-32 items-center justify-center overflow-hidden bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900">
          {fg.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fg.imageUrl} alt="" className="size-full object-cover" />
          ) : (
            <Factory className="size-12 text-foreground/25" />
          )}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3 px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{fg.itemName}</h1>
              <Badge variant="outline">Finished good</Badge>
              <Badge className={inStock ? "" : "bg-amber-100 text-amber-700 hover:bg-amber-100 dark:bg-amber-500/20 dark:text-amber-300"}>
                {inStock ? `${fmtQty(fg.totalAvailable)} in stock` : "Build to order"}
              </Badge>
            </div>
            <p className="mt-0.5 font-mono text-sm text-muted-foreground">
              {fg.itemCode} · <Link href={`/stock/items/${fg.itemId}`} className="hover:underline">item master</Link>
              {fg.salesRate > 0 && <span> · sells at {fmtMoney(fg.salesRate)}</span>}
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link href="/manufacturing/work-order/new">
                <Factory className="size-4" /> Build
              </Link>
            </Button>
            <Button asChild>
              <Link href={`/dms/vehicles/new?itemId=${fg.itemId}`}>
                <Truck className="size-4" /> Allocate to dealer
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* KPI tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((st) => (
          <Card key={st.label}>
            <CardContent className="flex items-center gap-3.5 p-4">
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${st.chip}`}>
                <st.Icon className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-muted-foreground">{st.label}</p>
                <p className="text-[22px] font-bold leading-tight tabular-nums break-words">{st.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Built by department + build trend — the production truth. */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Users className="size-4 text-muted-foreground" />
              Built by department
              <span className="font-normal text-muted-foreground">· who produced it</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {fg.byDepartment.length === 0 ? (
              <p className="flex items-center gap-2 px-6 pb-6 text-sm text-muted-foreground">
                <Factory className="size-4" /> Not built yet — produce it with a Work Order.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-y bg-muted/40 text-xs text-muted-foreground">
                      <th className="px-6 py-2.5 text-left font-medium">Department</th>
                      <th className="px-4 py-2.5 text-right font-medium">Built</th>
                      <th className="px-4 py-2.5 text-right font-medium">Work orders</th>
                      <th className="px-6 py-2.5 text-right font-medium">Rejected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fg.byDepartment.map((d) => (
                      <tr key={d.name} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="px-6 py-2.5 font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-primary">
                              <Factory className="size-3" />
                            </span>
                            {d.name}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                          {fmtQty(d.produced)} {fg.uom}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                          {d.workOrders}
                        </td>
                        <td className="px-6 py-2.5 text-right tabular-nums">
                          {d.rejected > 0 ? (
                            <span className="text-rose-600 dark:text-rose-400">{fmtQty(d.rejected)}</span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Build rate over time. */}
        <Card>
          <CardContent className="pt-5">
            <FinishedGoodBuildTrend series={fg.buildSeries} />
          </CardContent>
        </Card>
      </div>

      {/* Physical stock locations (all sources, incl. transfers in). */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Warehouse className="size-4 text-muted-foreground" />
            Physically in stock
            <span className="font-normal text-muted-foreground">· all locations &amp; sources</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {fg.warehouses.length === 0 ? (
            <p className="flex items-center gap-2 px-6 pb-6 text-sm text-muted-foreground">
              <Boxes className="size-4" /> None in stock anywhere yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/40 text-xs text-muted-foreground">
                    <th className="px-6 py-2.5 text-left font-medium">Warehouse</th>
                    <th className="px-4 py-2.5 text-right font-medium">On hand</th>
                    <th className="px-6 py-2.5 text-right font-medium">Available</th>
                  </tr>
                </thead>
                <tbody>
                  {fg.warehouses.map((w) => (
                    <tr key={w.warehouseId} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-6 py-2.5">
                        <Link href={`/stock/warehouses/${w.warehouseId}`} className="text-primary hover:underline">
                          {w.name}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(w.onHand)} {fg.uom}</td>
                      <td className="px-6 py-2.5 text-right font-medium tabular-nums">{fmtQty(w.available)} {fg.uom}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* BoMs that build it */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Layers className="size-4 text-muted-foreground" />
              Recipe (BoM) · {fg.boms.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y">
              {fg.boms.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 px-6 py-3">
                  <Link href={`/manufacturing/bom/${b.id}`} className="font-medium text-primary hover:underline">
                    {b.name} <span className="text-muted-foreground">v{b.version}</span>
                  </Link>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary">{b.approvalStatus}</Badge>
                    {fmtMoney(b.totalCost)}/unit
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* Production history */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Factory className="size-4 text-muted-foreground" />
              Produced by · {fg.workOrders.length} work order(s)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {fg.workOrders.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">
                Not produced yet. Build it with a Work Order.
              </p>
            ) : (
              <ul className="divide-y">
                {fg.workOrders.map((w) => {
                  const st = WO_STATUS[w.status] ?? { label: w.status, tone: "bg-muted text-muted-foreground" };
                  return (
                    <li key={w.id} className="px-6 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <Link href={`/manufacturing/work-order/${w.id}`} className="font-medium text-primary hover:underline">
                          {w.name}
                        </Link>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${st.tone}`}>
                          {st.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Target {fmtQty(w.qty)} · produced {fmtQty(w.producedQty)}
                        {w.rejectedQty > 0 && <span className="text-rose-600"> · {fmtQty(w.rejectedQty)} rejected</span>}
                        {" "}· {fmtDateTime(w.createdAt)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Production activity log — every build posting, newest first. */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <History className="size-4 text-muted-foreground" />
            Production activity
            <span className="font-normal text-muted-foreground">· {fg.activity.length} build event(s)</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {fg.activity.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              No production recorded yet. Completing a Work Order logs each build here.
            </p>
          ) : (
            <div className="max-h-[22rem] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="border-y bg-muted text-xs text-muted-foreground">
                    <th className="px-6 py-2.5 text-left font-medium">When</th>
                    <th className="px-4 py-2.5 text-right font-medium">Built</th>
                    <th className="px-4 py-2.5 text-left font-medium">Department</th>
                    <th className="px-4 py-2.5 text-left font-medium">Work order</th>
                    <th className="px-6 py-2.5 text-left font-medium">Entry</th>
                  </tr>
                </thead>
                <tbody>
                  {fg.activity.map((a) => (
                    <tr key={a.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="whitespace-nowrap px-6 py-2.5 text-muted-foreground">
                        {fmtDateTime(a.when)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        +{fmtQty(a.qty)} {fg.uom}
                      </td>
                      <td className="px-4 py-2.5">{a.department}</td>
                      <td className="px-4 py-2.5">
                        {a.woId ? (
                          <Link href={`/manufacturing/work-order/${a.woId}`} className="text-primary hover:underline">
                            {a.woName}
                          </Link>
                        ) : (
                          a.woName ?? "—"
                        )}
                      </td>
                      <td className="px-6 py-2.5 font-mono text-xs text-muted-foreground">{a.entryNo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Allocated units (vehicles) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Car className="size-4 text-muted-foreground" />
            Units allocated to dealers · {fg.units.length}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {fg.units.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              No units created yet. Use <span className="font-medium">Allocate to dealer</span> to register a produced unit.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/40 text-xs text-muted-foreground">
                    <th className="px-6 py-2.5 text-left font-medium">VIN</th>
                    <th className="px-4 py-2.5 text-left font-medium">Status</th>
                    <th className="px-6 py-2.5 text-left font-medium">Dealer</th>
                  </tr>
                </thead>
                <tbody>
                  {fg.units.map((v) => (
                    <tr key={v.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-6 py-2.5">
                        <Link href={`/dms/vehicles/${v.id}`} className="font-mono text-primary hover:underline">
                          {v.vin}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant="secondary">{v.status}</Badge>
                      </td>
                      <td className="px-6 py-2.5 text-muted-foreground">{v.dealerName ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
