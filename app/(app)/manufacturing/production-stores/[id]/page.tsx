import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Boxes,
  Factory,
  PackagePlus,
  Users,
  Warehouse,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import { getSession } from "@/lib/auth";
import {
  productionStoreDetail,
  productionStoreAnalytics,
} from "@/lib/services/production-stores";
import { ProductionStoreAnalytics } from "@/features/production-stores/production-store-analytics";

export const metadata = { title: "Production Team · Seeka Motor" };
export const dynamic = "force-dynamic";

const WO_STATUS: Record<string, { label: string; tone: string }> = {
  NOT_STARTED: { label: "Not started", tone: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
  IN_PROGRESS: { label: "In progress", tone: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  COMPLETED: { label: "Completed", tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  CANCELLED: { label: "Cancelled", tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
};

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}

export default async function ProductionStoreDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const session = await getSession();
  const s = await productionStoreDetail(session, id);
  if (!s) notFound();
  const analytics = await productionStoreAnalytics(session, id);

  const title = s.departmentName ?? s.warehouseName;

  return (
    <div className="space-y-6">
      <Link
        href="/manufacturing/production-stores"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Production Teams
      </Link>

      {/* Banner header — matches the Departments look. */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="h-28 bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900" />
        <div className="-mt-10 flex flex-wrap items-end gap-4 px-6 pb-4">
          <div className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-background text-xl font-bold shadow-md ring-4 ring-background">
            {initials(title)}
          </div>
          <div className="flex-1 pb-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
              <Badge variant="outline">Production team</Badge>
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
              <Warehouse className="size-3.5" />
              <Link href={`/stock/warehouses/${s.id}`} className="hover:underline">
                {s.warehouseName}
              </Link>
            </p>
          </div>
          <Link
            href="/manufacturing/allocations/requests/new"
            className="mb-1 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            <PackagePlus className="size-4" /> Request materials
          </Link>
        </div>
      </div>

      {analytics && <ProductionStoreAnalytics data={analytics} />}

      {/* Team chips */}
      {s.team.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Users className="size-4 text-muted-foreground" />
              Team ({s.team.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {s.team.map((m) => (
              <span
                key={m.id}
                className="inline-flex items-center gap-1.5 rounded-full border bg-background py-1 pl-1 pr-2.5 text-xs"
                title={m.email}
              >
                <span className="flex size-5 items-center justify-center rounded-full bg-muted text-[10px] font-semibold">
                  {initials(m.name)}
                </span>
                {m.name}
                {m.isManager && <span className="font-medium text-primary">· manager</span>}
                {m.isCoordinator && <span className="font-medium text-primary">· coordinator</span>}
              </span>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Inventory on hand */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Boxes className="size-4 text-muted-foreground" />
            Inventory on hand
            <span className="font-normal text-muted-foreground">· {s.rows.length} item(s)</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {s.rows.length === 0 ? (
            <p className="flex items-center gap-2 px-6 pb-6 text-sm text-muted-foreground">
              <Boxes className="size-4" /> Empty — nothing has been granted to this
              store yet.
            </p>
          ) : (
            <div className="max-h-[20rem] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="border-y bg-muted text-xs text-muted-foreground">
                    <th className="px-6 py-2.5 text-left font-medium">Item</th>
                    <th className="px-4 py-2.5 text-right font-medium">On hand</th>
                    <th className="px-6 py-2.5 text-right font-medium">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {s.rows.map((r) => (
                    <tr key={r.itemId} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-6 py-2.5">
                        <Link
                          href={`/stock/items/${r.itemId}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {r.itemCode}
                        </Link>
                        <span className="text-muted-foreground"> — {r.itemName}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                        {fmtQty(r.onHand)}
                        {r.uom ? ` ${r.uom}` : ""}
                      </td>
                      <td className="px-6 py-2.5 text-right tabular-nums">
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

      {/* Two-column: allocations + work orders */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Materials granted to this team */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <PackagePlus className="size-4 text-muted-foreground" />
              Allocated to this team
              <span className="font-normal text-muted-foreground">· {s.grants.length}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {s.grants.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">
                No materials granted yet. Raise a &ldquo;For production&rdquo;
                request targeting this store.
              </p>
            ) : (
              <div className="max-h-[20rem] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-y bg-muted text-xs text-muted-foreground">
                      <th className="px-6 py-2.5 text-left font-medium">Request</th>
                      <th className="px-3 py-2.5 text-right font-medium">Items</th>
                      <th className="px-3 py-2.5 text-left font-medium">From</th>
                      <th className="px-6 py-2.5 text-right font-medium">When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.grants.map((g) => (
                      <tr key={g.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="px-6 py-2.5">
                          <Link
                            href={`/stock/item-requests/${g.id}`}
                            className="font-mono text-xs text-primary hover:underline"
                          >
                            {g.name}
                          </Link>
                          <Badge variant="secondary" className="ml-2 align-middle text-[10px]">
                            {g.status}
                          </Badge>
                        </td>
                        <td
                          className="px-3 py-2.5 text-right tabular-nums"
                          title={g.lines.map((l) => `${l.itemCode} ×${fmtQty(l.qty)}`).join(", ")}
                        >
                          {g.lines.length}
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">
                          {g.fromWarehouse ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-6 py-2.5 text-right text-xs text-muted-foreground">
                          {fmtDateTime(g.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Work orders built from this store */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Factory className="size-4 text-muted-foreground" />
              Work orders built here
              <span className="font-normal text-muted-foreground">· {s.workOrders.length}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {s.workOrders.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">
                No work orders built from this store yet. A Work Order with this as
                its production store will appear here.
              </p>
            ) : (
              <div className="max-h-[20rem] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-y bg-muted text-xs text-muted-foreground">
                      <th className="px-6 py-2.5 text-left font-medium">Finished good</th>
                      <th className="px-3 py-2.5 text-right font-medium">Produced</th>
                      <th className="px-3 py-2.5 text-left font-medium">Status</th>
                      <th className="px-6 py-2.5 text-right font-medium">When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.workOrders.map((w) => {
                      const st = WO_STATUS[w.status] ?? { label: w.status, tone: "bg-muted text-muted-foreground" };
                      return (
                        <tr key={w.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="px-6 py-2.5">
                            <Link
                              href={`/manufacturing/work-order/${w.id}`}
                              className="font-medium text-primary hover:underline"
                            >
                              {w.product}
                            </Link>
                            <span className="block text-[11px] text-muted-foreground">
                              {w.name} · {w.bomName}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {fmtQty(w.producedQty)}
                            <span className="text-muted-foreground">/{fmtQty(w.qty)}</span>
                            {w.rejectedQty > 0 && (
                              <span className="block text-[11px] text-rose-600">
                                {fmtQty(w.rejectedQty)} rej
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${st.tone}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-6 py-2.5 text-right text-xs text-muted-foreground">
                            {fmtDateTime(w.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
