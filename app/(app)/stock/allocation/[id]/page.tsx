import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getDealerAllocation } from "@/lib/services/dealer-stock";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Allocation · Seeka Motor" };
export const dynamic = "force-dynamic";

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value}</p>
    </div>
  );
}

export default async function AllocationDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const a = await getDealerAllocation(id);
  if (!a) notFound();
  const allocate = a.direction === "ALLOCATE";

  return (
    <>
      <Link
        href="/stock/allocation"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> Allocation
      </Link>
      <PageHeader
        title={a.ref}
        subtitle={
          allocate
            ? `Allocated to ${a.dealerName}`
            : `Returned from ${a.dealerName}`
        }
        actions={
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className={
                allocate
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
              }
            >
              {allocate ? "Allocated" : "Returned"}
            </Badge>
            <Button asChild variant="outline" size="sm">
              <Link href={`/stock/stock-entry/${a.id}`}>View stock entry</Link>
            </Button>
          </div>
        }
      />

      <div className="space-y-6">
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Meta
              label="Dealer"
              value={
                a.dealerId ? (
                  <Link href={`/dms/dealers/${a.dealerId}`} className="text-primary hover:underline">
                    {a.dealerName}
                  </Link>
                ) : (
                  a.dealerName ?? "—"
                )
              }
            />
            <Meta label="Dealer warehouse" value={a.dealerWarehouse ?? "—"} />
            <Meta
              label={allocate ? "From (company)" : "To (company)"}
              value={a.counterparty ?? "—"}
            />
            <Meta label="When" value={fmtDateTime(a.at)} />
            <Meta label="Status" value={a.status} />
            <Meta label="Total qty" value={fmtQty(a.totalQty)} />
            <Meta label="Total value" value={fmtMoney(a.totalValue)} />
            {a.remarks && (
              <div className="sm:col-span-2 lg:col-span-4">
                <Meta label="Remarks" value={a.remarks} />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Item</th>
                  <th className="p-3 text-right font-medium">Qty</th>
                  <th className="p-3 text-right font-medium">Rate</th>
                  <th className="p-3 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {a.lines.map((l) => (
                  <tr key={l.itemId} className="border-b last:border-0">
                    <td className="p-3">
                      <Link href={`/stock/items/${l.itemId}`} className="font-mono text-xs text-primary hover:underline">
                        {l.itemCode}
                      </Link>
                      <span className="ml-2 text-muted-foreground">{l.itemName}</span>
                    </td>
                    <td className="p-3 text-right tabular-nums">{fmtQty(l.qty)} {l.uom}</td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">{fmtMoney(l.rate)}</td>
                    <td className="p-3 text-right tabular-nums">{fmtMoney(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
