import { getStockAgeing, type AgeBucket } from "@/lib/services/stock-reports";
import { PageHeader } from "@/components/page-header";
import { fmtMoney } from "@/lib/format";
import { AgeingTable } from "./columns";

export const metadata = { title: "Stock Ageing · Seeka Motor" };

export const dynamic = "force-dynamic";

const BUCKETS: AgeBucket[] = ["0–30", "31–90", "91–180", "180+"];

export default async function StockAgeingPage() {
  const rows = await getStockAgeing();
  const byBucket = BUCKETS.map((b) => ({
    bucket: b,
    value: rows
      .filter((r) => r.bucket === b)
      .reduce((s, r) => s + r.stockValue, 0),
    count: rows.filter((r) => r.bucket === b).length,
  }));

  return (
    <>
      <PageHeader
        title="Stock Ageing"
        subtitle="On-hand stock by age since last receipt — slow-movers first"
      />
      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {byBucket.map((b) => (
            <div key={b.bucket} className="rounded-lg border bg-card p-4">
              <p className="text-xs text-muted-foreground">{b.bucket} days</p>
              <p className="mt-1 text-lg font-semibold">{fmtMoney(b.value)}</p>
              <p className="text-xs text-muted-foreground">
                {b.count} line{b.count === 1 ? "" : "s"}
              </p>
            </div>
          ))}
        </div>
        <AgeingTable data={rows} />
      </div>
    </>
  );
}
