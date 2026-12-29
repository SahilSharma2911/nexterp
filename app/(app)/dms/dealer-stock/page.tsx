import Link from "next/link";
import { ArrowLeftRight, Undo2 } from "lucide-react";
import {
  getDealerStock,
  getDealerStockSummary,
} from "@/lib/services/dealer-stock";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty } from "@/lib/format";
import { DealerStockLinesTable } from "./columns";

export const metadata = { title: "Dealer Stock · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function DealerStockPage() {
  const [summary, lines] = await Promise.all([
    getDealerStockSummary(),
    getDealerStock(),
  ]);
  const totalValue = summary.reduce((s, r) => s + r.stockValue, 0);

  return (
    <>
      <PageHeader
        title="Dealer Stock"
        subtitle="Inventory held across dealer warehouses"
        actions={
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">
              Total:{" "}
              <span className="font-semibold text-foreground">
                {fmtMoney(totalValue)}
              </span>
            </span>
            <Button asChild variant="outline">
              <Link href="/stock/item-requests?tab=returns">
                <Undo2 className="size-4" />
                Return / replace
              </Link>
            </Button>
            <Button asChild>
              <Link href="/stock/item-requests?tab=allocations">
                <ArrowLeftRight className="size-4" />
                Allocate
              </Link>
            </Button>
          </div>
        }
      />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">By dealer</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Dealer</th>
                  <th className="p-3 text-right font-medium">Warehouses</th>
                  <th className="p-3 text-right font-medium">Items</th>
                  <th className="p-3 text-right font-medium">Qty</th>
                  <th className="p-3 text-right font-medium">Stock Value</th>
                </tr>
              </thead>
              <tbody>
                {summary.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="p-4 text-center text-muted-foreground"
                    >
                      No dealer holds stock yet. Use “Allocate” to move stock
                      into a dealer’s warehouse.
                    </td>
                  </tr>
                ) : (
                  summary.map((d) => (
                    <tr key={d.dealerId} className="border-b last:border-0">
                      <td className="p-3">
                        <Link
                          href={`/dms/dealers/${d.dealerId}`}
                          className="text-primary hover:underline"
                        >
                          <span className="font-mono text-xs text-muted-foreground">
                            {d.dealerCode}
                          </span>{" "}
                          {d.dealerName}
                        </Link>
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {d.warehouses}
                      </td>
                      <td className="p-3 text-right tabular-nums">{d.items}</td>
                      <td className="p-3 text-right tabular-nums">
                        {fmtQty(d.totalQty)}
                      </td>
                      <td className="p-3 text-right font-medium tabular-nums">
                        {fmtMoney(d.stockValue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <div>
          <h2 className="mb-2 text-sm font-medium">Stock lines</h2>
          <DealerStockLinesTable data={lines} />
        </div>
      </div>
    </>
  );
}
