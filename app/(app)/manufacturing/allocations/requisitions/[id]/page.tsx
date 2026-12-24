import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardList,
  Package,
  ShoppingCart,
  User,
  Clock,
  ExternalLink,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import { getSession } from "@/lib/auth";
import { sessionCanNav } from "@/lib/permissions";
import { getManufacturingRequisition } from "@/lib/services/purchase-requisition";

export const metadata = { title: "Material Request · Seeka Motor" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; tone: string }> = {
  PENDING: { label: "With Purchasing", tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  PARTIALLY_ORDERED: { label: "Partly ordered", tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" },
  ORDERED: { label: "Ordered", tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  CANCELLED: { label: "Cancelled", tone: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" },
};
const PO_TONE: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  SUBMITTED: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  COMPLETED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  CANCELLED: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

export default async function ManufacturingRequisitionPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const session = await getSession();
  const r = await getManufacturingRequisition(session, id);
  if (!r) notFound();

  const canSeeBuying = !!session && sessionCanNav(session, "buying");
  const st = STATUS[r.status] ?? { label: r.status, tone: "bg-muted text-muted-foreground" };
  const orderedTotal = r.items.reduce((s, i) => s + i.orderedQty, 0);
  const reqTotal = r.items.reduce((s, i) => s + i.qty, 0);
  const pct = reqTotal > 0 ? Math.round((orderedTotal / reqTotal) * 100) : 0;
  const estValue = r.items.reduce((s, i) => s + i.estAmount, 0);

  return (
    <div className="space-y-6">
      <Link
        href="/manufacturing/allocations"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Allocations &amp; Requests
      </Link>

      {/* Who reviews this request. */}
      <div className="rounded-lg border bg-muted/40 px-4 py-2.5 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">Reviewed by Purchasing</span>{" "}
        — they confirm suppliers and raise the purchase orders. Current status:{" "}
        <span className="font-medium text-foreground">{st.label}</span>.
      </div>

      {/* Buying link — only for people who can open Stock Trade. */}
      {canSeeBuying && (
        <Link href={`/buying/purchase-requisition/${r.id}`} className="group block">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm transition-colors hover:bg-primary/10">
            <span className="flex items-center gap-2 font-medium text-primary">
              <ShoppingCart className="size-4" /> Open in Purchase Requisition (Stock Trade) to process &amp; raise POs
            </span>
            <ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>
      )}

      {/* Header */}
      <div className="rounded-2xl border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-muted-foreground">{r.name}</p>
            <h1 className="mt-0.5 flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight">
              Material request
              <Badge className={st.tone}>{st.label}</Badge>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              For <span className="font-medium text-foreground">{r.warehouseName ?? "—"}</span>
              {r.bomName && <span> · to build {r.finishedItemCode ?? ""} ({r.bomName})</span>}
            </p>
          </div>
          <div className="space-y-1 text-right text-xs text-muted-foreground">
            <p className="flex items-center justify-end gap-1.5">
              <Clock className="size-3.5" /> {fmtDateTime(r.createdAt)}
            </p>
            {r.createdBy && (
              <p className="flex items-center justify-end gap-1.5">
                <User className="size-3.5" /> {r.createdBy}
              </p>
            )}
          </div>
        </div>
        {r.remarks && (
          <p className="mt-4 rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">{r.remarks}</p>
        )}
        {/* Progress — how far procurement has gone. */}
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span>Ordered by Purchasing</span>
            <span className="tabular-nums">{fmtQty(orderedTotal)} / {fmtQty(reqTotal)} ({pct}%)</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Items */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Package className="size-4 text-muted-foreground" /> Materials requested · {r.items.length}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y bg-muted/40 text-xs text-muted-foreground">
                  <th className="px-6 py-2.5 text-left font-medium">Item</th>
                  <th className="px-4 py-2.5 text-right font-medium">Requested</th>
                  <th className="px-4 py-2.5 text-right font-medium">Ordered</th>
                  <th className="px-6 py-2.5 text-right font-medium">Still to order</th>
                </tr>
              </thead>
              <tbody>
                {r.items.map((i) => (
                  <tr key={i.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-6 py-2.5">
                      {i.itemName}
                      <span className="ml-1 font-mono text-xs text-muted-foreground">{i.itemCode}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(i.qty)} {i.uom}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(i.orderedQty)}</td>
                    <td className="px-6 py-2.5 text-right font-medium tabular-nums">
                      {i.remaining > 0 ? (
                        <span className="text-amber-600 dark:text-amber-400">{fmtQty(i.remaining)}</span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">done</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              {estValue > 0 && (
                <tfoot>
                  <tr className="border-t bg-muted/20 text-xs text-muted-foreground">
                    <td className="px-6 py-2" colSpan={3}>Estimated value</td>
                    <td className="px-6 py-2 text-right font-medium tabular-nums">{fmtMoney(estValue)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Where it is in procurement — the purchase orders it became. */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <ShoppingCart className="size-4 text-muted-foreground" /> Procurement progress · {r.purchaseOrders.length} purchase order(s)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {r.purchaseOrders.length === 0 ? (
            <p className="flex items-center gap-2 px-6 pb-6 pt-1 text-sm text-muted-foreground">
              <ClipboardList className="size-4" /> Not ordered yet — it&apos;s sitting with Purchasing. They&apos;ll raise purchase orders against it.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/40 text-xs text-muted-foreground">
                    <th className="px-6 py-2.5 text-left font-medium">PO</th>
                    <th className="px-4 py-2.5 text-left font-medium">Supplier</th>
                    <th className="px-4 py-2.5 text-left font-medium">Status</th>
                    <th className="px-6 py-2.5 text-right font-medium">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {r.purchaseOrders.map((po) => (
                    <tr key={po.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-6 py-2.5 font-mono text-xs">
                        {canSeeBuying ? (
                          <Link href={`/buying/purchase-order/${po.id}`} className="text-primary hover:underline">
                            {po.name}
                          </Link>
                        ) : (
                          po.name
                        )}
                      </td>
                      <td className="px-4 py-2.5">{po.supplier}</td>
                      <td className="px-4 py-2.5">
                        <Badge variant="secondary" className={`capitalize ${PO_TONE[po.status] ?? ""}`}>
                          {po.status.toLowerCase()}
                        </Badge>
                      </td>
                      <td className="px-6 py-2.5 text-right tabular-nums">{fmtMoney(po.grandTotal)}</td>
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
