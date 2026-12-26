import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Boxes, Wallet, Package, User, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import { getSession } from "@/lib/auth";
import { getAllocation } from "@/lib/services/allocations";

export const metadata = { title: "Allocation · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function AllocationDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const session = await getSession();
  const a = await getAllocation(session, id);
  if (!a) notFound();

  const stats = [
    { label: "Items", value: fmtQty(a.lines.length), Icon: Package, chip: "bg-blue-50 text-blue-600 ring-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/20" },
    { label: "Units moved", value: fmtQty(a.units), Icon: Boxes, chip: "bg-violet-50 text-violet-600 ring-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/20" },
    { label: "Value moved", value: fmtMoney(a.totalValue), Icon: Wallet, chip: "bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/20" },
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/manufacturing/allocations"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Allocations
      </Link>

      {/* Allocations are a direct Store/Admin push — no separate review. */}
      <div className="rounded-lg border bg-muted/40 px-4 py-2.5 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">
          Posted directly{a.createdBy ? ` by ${a.createdBy}` : ""}
        </span>{" "}
        — an allocation is a Store / Admin action, so the stock moved on posting
        (no review step).
      </div>

      {/* Header */}
      <div className="rounded-2xl border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-muted-foreground">{a.name}</p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight">
              {a.departmentName ?? "Allocation"}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                {a.fromWarehouse ?? "—"}
                <ArrowRight className="size-3.5" />
                <span className="font-medium text-foreground">{a.toWarehouse ?? "—"}</span>
              </span>
            </p>
          </div>
          <div className="space-y-1 text-right text-xs text-muted-foreground">
            <p className="flex items-center justify-end gap-1.5">
              <Clock className="size-3.5" /> {fmtDateTime(a.postingAt)}
            </p>
            {a.createdBy && (
              <p className="flex items-center justify-end gap-1.5">
                <User className="size-3.5" /> {a.createdBy}
              </p>
            )}
          </div>
        </div>
        {a.remarks && (
          <p className="mt-4 rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            {a.remarks}
          </p>
        )}
      </div>

      {/* KPI tiles */}
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((st) => (
          <Card key={st.label}>
            <CardContent className="flex items-center gap-3.5 p-4">
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${st.chip}`}>
                <st.Icon className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-muted-foreground">{st.label}</p>
                <p className="text-[22px] font-bold leading-tight tabular-nums">{st.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Lines */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Package className="size-4 text-muted-foreground" />
            What was handed over · {a.lines.length} item(s)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y bg-muted/40 text-xs text-muted-foreground">
                  <th className="px-6 py-2.5 text-left font-medium">Item</th>
                  <th className="px-4 py-2.5 text-right font-medium">Qty</th>
                  <th className="px-4 py-2.5 text-right font-medium">Rate</th>
                  <th className="px-6 py-2.5 text-right font-medium">Value</th>
                </tr>
              </thead>
              <tbody>
                {a.lines.map((l) => (
                  <tr key={l.itemId} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-6 py-2.5">
                      <Link href={`/stock/items/${l.itemId}`} className="text-primary hover:underline">
                        {l.itemName}
                      </Link>
                      <span className="ml-1 font-mono text-xs text-muted-foreground">{l.itemCode}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(l.qty)} {l.uom}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtMoney(l.valuationRate)}</td>
                    <td className="px-6 py-2.5 text-right font-medium tabular-nums">{fmtMoney(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t bg-muted/20 font-medium">
                  <td className="px-6 py-2.5">Total</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(a.units)}</td>
                  <td />
                  <td className="px-6 py-2.5 text-right tabular-nums">{fmtMoney(a.totalValue)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
