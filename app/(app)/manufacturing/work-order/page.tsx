import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { WorkOrdersTable } from "@/features/work-order/work-orders-table";
import { WorkOrderAnalytics } from "@/features/work-order/work-order-analytics";
import { ProductionTracker } from "@/features/work-order/production-tracker";
import { workOrderStats } from "@/lib/services/work-order";

export const metadata = { title: "Work Order · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function WorkOrderListPage() {
  const stats = await workOrderStats();
  return (
    <>
      <PageHeader
        title="Work Orders"
        subtitle="Manufacture finished goods from a BOM"
        actions={
          <NewButton
            href="/manufacturing/work-order/new"
            label="New Work Order"
            area="manufacturing"
          />
        }
      />
      <WorkOrderAnalytics stats={stats} />
      <ProductionTracker />
      <WorkOrdersTable />
    </>
  );
}
