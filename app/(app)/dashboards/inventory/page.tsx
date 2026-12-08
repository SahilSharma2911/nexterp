import { PageHeader } from "@/components/page-header";
import { StockOverview } from "@/features/stock-reports/summaries";
import { itemAnalytics } from "@/lib/services/items";
import {
  getLedgerSummary,
  getLowStockAlerts,
  getStockEntrySummary,
  getStockHealth,
} from "@/lib/services/stock-reports";

export const metadata = { title: "Inventory & Supply · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function InventoryDashboardPage() {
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
        title="Inventory & Supply"
        subtitle="Live inventory health, what's coming in, and what needs action"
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
