import { getLowStockAlerts } from "@/lib/services/stock-reports";
import { PageHeader } from "@/components/page-header";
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
      <LowStockTable data={rows} />
    </>
  );
}
