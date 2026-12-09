import { PageHeader } from "@/components/page-header";
import { InventoryTrade } from "@/features/dashboards/inventory-trade";
import { StockOverview } from "@/features/stock-reports/summaries";
import { itemAnalytics } from "@/lib/services/items";
import {
  getLedgerSummary,
  getLowStockAlerts,
  getStockEntrySummary,
  getStockHealth,
} from "@/lib/services/stock-reports";
import {
  getBuyingAnalytics,
  getSellingAnalytics,
} from "@/lib/services/trade-analytics";

export const metadata = { title: "Inventory & Supply · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function InventoryDashboardPage() {
  const [health, analytics, entry, ledger, lowStock, buying, selling] =
    await Promise.all([
      getStockHealth(),
      itemAnalytics(),
      getStockEntrySummary(),
      getLedgerSummary(),
      getLowStockAlerts(),
      getBuyingAnalytics(),
      getSellingAnalytics(),
    ]);

  return (
    <>
      <PageHeader
        title="Inventory & Supply"
        subtitle="Live inventory health, what's coming in, and what needs action"
      />
      <div className="space-y-4">
        <StockOverview
          health={health}
          items={{
            total: analytics.total,
            stockItems: analytics.stockItems,
            inStock: analytics.inStock,
            lowStock: analytics.lowStock,
          }}
          entry={entry}
          ledger={ledger}
          lowStock={lowStock.slice(0, 6)}
        />

        <div className="space-y-1">
          <h2 className="text-sm font-semibold">Stock Trade</h2>
          <p className="text-xs text-muted-foreground">
            Procurement feeding stock in, and sales drawing it out — from the
            Buying &amp; Selling modules.
          </p>
        </div>
        <InventoryTrade
          d={{
            buying: {
              monthPurchases: buying.kpis.monthPurchases,
              openPoCount: buying.kpis.openPoCount,
              openPoValue: buying.kpis.openPoValue,
              payables: buying.kpis.payables,
              suppliersApproved: buying.kpis.suppliersApproved,
            },
            selling: {
              monthSales: selling.kpis.monthSales,
              openSoCount: selling.kpis.openSoCount,
              openSoValue: selling.kpis.openSoValue,
              receivables: selling.kpis.receivables,
              customersApproved: selling.kpis.customersApproved,
            },
          }}
        />
      </div>
    </>
  );
}
