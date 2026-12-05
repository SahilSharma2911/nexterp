import { getStockBalance } from "@/actions/reports";
import { PageHeader } from "@/components/page-header";
import { fmtMoney } from "@/lib/format";
import type { AgeBucket } from "@/lib/services/stock-reports";
import { StockBalanceSummary } from "@/features/stock-reports/summaries";
import { StockBalanceTable } from "./columns";

export const dynamic = "force-dynamic";

const BUCKETS: AgeBucket[] = ["0–30", "31–90", "91–180", "180+"];

export default async function StockBalancePage({
  searchParams,
}: {
  searchParams: Promise<{ bucket?: string }>;
}) {
  const { bucket } = await searchParams;
  const rows = await getStockBalance();
  const totalValue = rows.reduce((s, r) => s + r.stockValue, 0);
  const initialBucket = BUCKETS.includes(bucket as AgeBucket)
    ? (bucket as AgeBucket)
    : null;

  return (
    <>
      <PageHeader
        title="Stock Balance"
        subtitle="On-hand quantity, value & ageing per warehouse"
        actions={
          <span className="text-sm text-muted-foreground">
            Total value:{" "}
            <span className="font-semibold text-foreground">
              {fmtMoney(totalValue)}
            </span>
          </span>
        }
      />
      <div className="space-y-4">
        <StockBalanceSummary rows={rows} />
        <StockBalanceTable data={rows} initialBucket={initialBucket} />
      </div>
    </>
  );
}
