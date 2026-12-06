import { PageHeader } from "@/components/page-header";
import { StockOverview } from "@/features/stock-reports/summaries";
import { itemAnalytics } from "@/lib/services/items";
import {
  getLedgerSummary,
  getLowStockAlerts,
  getStockEntrySummary,
  getStockHealth,
} from "@/lib/services/stock-reports";

export const metadata = { title: "Stock Overview · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function StockOverviewPage() {
  const [health, analytics, entry, ledger, lowStock] = await Promise.all([
    getStockHealth(),
    itemAnalytics(),
    getStockEntrySummary(),
    getLedgerSummary(),
    getLowStockAlerts(),
  ]);

  return (
    <>
      <PageHeader
        title="Stock Overview"
        subtitle="Live inventory health, what needs action, and every stock report in one place"
      />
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
    </>
  );
}
