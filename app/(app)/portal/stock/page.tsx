import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDealerStock } from "@/lib/services/dealer-stock";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney } from "@/lib/format";

export const metadata = { title: "My Stock · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalStockPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const lines = await getDealerStock(session.dealerId);
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  const totalValue = lines.reduce((s, l) => s + l.stockValue, 0);
  const stats: StatItem[] = [
    { label: "Stock lines", value: lines.length, color: "blue" },
    { label: "Units on hand", value: totalQty },
    { label: "Stock value", value: fmtMoney(totalValue), color: "green" },
  ];

  return (
    <>
      <PageHeader title="My Stock" subtitle="What you currently hold in your dealership warehouse" />
      <div className="space-y-4">
        <StatCards items={stats} count={3} />
        <Card>
          <CardContent className="overflow-x-auto p-0">
            {lines.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-muted-foreground">
                No stock in your warehouse yet. Raise a request to get stock allocated.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Item</th>
                    <th className="p-3 font-medium">Warehouse</th>
                    <th className="p-3 text-right font-medium">Qty</th>
                    <th className="p-3 text-right font-medium">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.id} className="border-b last:border-0">
                      <td className="p-3">
                        <div className="font-medium">{l.itemName}</div>
                        <div className="font-mono text-xs text-muted-foreground">{l.itemCode}</div>
                      </td>
                      <td className="p-3 text-muted-foreground">{l.warehouse}</td>
                      <td className="p-3 text-right tabular-nums">
                        {l.qty} <span className="text-xs text-muted-foreground">{l.uom}</span>
                      </td>
                      <td className="p-3 text-right tabular-nums">{fmtMoney(l.stockValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
