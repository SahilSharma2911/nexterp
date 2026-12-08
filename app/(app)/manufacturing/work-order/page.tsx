import { PageHeader } from "@/components/page-header";
import { WorkOrdersTable } from "@/features/work-order/work-orders-table";
import { WorkOrderAnalytics } from "@/features/work-order/work-order-analytics";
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
      />
      <WorkOrderAnalytics stats={stats} />
      <WorkOrdersTable />
    </>
  );
}
