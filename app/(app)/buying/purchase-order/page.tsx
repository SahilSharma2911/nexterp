import { PageHeader } from "@/components/page-header";
import { PurchaseOrdersTable } from "@/features/purchase-order/purchase-orders-table";
import { PurchaseOverview } from "@/features/purchase-order/purchase-overview";
import { getPurchaseOverview } from "@/lib/services/purchase-order";

export const metadata = { title: "Purchase Orders · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function PurchaseOrderListPage() {
  const overview = await getPurchaseOverview();
  return (
    <>
      <PageHeader title="Purchase Orders" subtitle="Order goods from suppliers" />
      <PurchaseOverview data={overview} />
      <PurchaseOrdersTable />
    </>
  );
}
