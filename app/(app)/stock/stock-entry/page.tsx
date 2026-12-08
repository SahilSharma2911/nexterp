import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { getStockEntrySummary } from "@/lib/services/stock-reports";
import { StockEntryOverview } from "@/features/stock-reports/summaries";
import { StockEntriesTable } from "@/features/stock-entry/stock-entries-table";

export const metadata = { title: "Stock Entry · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function StockEntryListPage() {
  const summary = await getStockEntrySummary();
  return (
    <>
      <PageHeader
        title="Stock Entry"
        subtitle="Receipt · Issue · Transfer · Manufacture"
        actions={
          <NewButton href="/stock/stock-entry/new" label="New Stock Entry" area="stock" />
        }
      />
      <div className="space-y-4">
        <StockEntryOverview s={summary} />
        <StockEntriesTable />
      </div>
    </>
  );
}
