import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { getReconciliationSummary } from "@/lib/services/stock-reports";
import { ReconciliationOverview } from "@/features/stock-reports/summaries";
import { ReconciliationsTable } from "@/features/stock-reconciliation/reconciliations-table";

export const metadata = { title: "Stock Reconciliation · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function StockReconciliationPage() {
  const summary = await getReconciliationSummary();
  return (
    <>
      <PageHeader
        title="Stock Reconciliation"
        subtitle="Set absolute on-hand quantities & valuation"
        actions={
          <NewButton href="/stock/reconciliation/new" label="New Reconciliation" area="stock" />
        }
      />
      <div className="space-y-4">
        <ReconciliationOverview s={summary} />
        <ReconciliationsTable />
      </div>
    </>
  );
}
