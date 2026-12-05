import { getLowStockAlerts } from "@/lib/services/stock-reports";
import { PageHeader } from "@/components/page-header";
import { LowStockSummary } from "@/features/stock-reports/summaries";
import { LowStockTable } from "./columns";

export const metadata = { title: "Low Stock Alerts · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function LowStockPage() {
  const rows = await getLowStockAlerts();
  return (
    <>
      <PageHeader
        title="Low Stock Alerts"
        subtitle="Items whose on-hand has fallen below their reorder level"
        actions={
          <span className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{rows.length}</span>{" "}
            item{rows.length === 1 ? "" : "s"} to reorder
          </span>
        }
      />
      <div className="space-y-4">
        <LowStockSummary rows={rows} />
        <p className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">How low stock is worked out:</span>{" "}
          an item shows here when its reorder level (set on the item) is above
          zero and its total on-hand quantity across all warehouses has fallen
          below that level. Shortfall = reorder level − on hand; quantity
          already on open purchase orders is shown so you only order the rest.
        </p>
        <LowStockTable data={rows} />
      </div>
    </>
  );
}
