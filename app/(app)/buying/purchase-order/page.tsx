import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { PurchaseOrdersTable } from "@/features/purchase-order/purchase-orders-table";
import { PurchaseOverview } from "@/features/purchase-order/purchase-overview";
import { PurchaseBreakdowns } from "@/features/purchase-order/purchase-breakdowns";
import { PoScanPanel } from "@/features/purchase-order/po-scan-panel";
import {
  getPurchaseOverview,
  getPurchaseBreakdowns,
} from "@/lib/services/purchase-order";

export const metadata = { title: "Purchase Orders · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function PurchaseOrderListPage() {
  const [overview, breakdowns] = await Promise.all([
    getPurchaseOverview(),
    getPurchaseBreakdowns(),
  ]);
  return (
    <>
      <PageHeader
        title="Purchase Orders"
        subtitle="Order goods from suppliers"
        actions={
          <NewButton
            href="/buying/purchase-order/new"
            label="New Purchase Order"
            area="buying"
          />
        }
      />
      <PoScanPanel />
      <PurchaseOverview data={overview} />
      <PurchaseBreakdowns
        bySupplier={breakdowns.bySupplier}
        byWarehouse={breakdowns.byWarehouse}
      />
      <PurchaseOrdersTable />
    </>
  );
}
