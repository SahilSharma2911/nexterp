import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { SalesOrdersTable } from "@/features/sales-order/sales-orders-table";
import { SalesOverview } from "@/features/sales-order/sales-overview";
import { SalesBreakdowns } from "@/features/sales-order/sales-breakdowns";
import { getSalesOverview, getSalesBreakdowns } from "@/lib/services/sales-order";

export const metadata = { title: "Sales Orders · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function SalesOrderListPage() {
  const [overview, breakdowns] = await Promise.all([
    getSalesOverview(),
    getSalesBreakdowns(),
  ]);
  return (
    <>
      <PageHeader
        title="Sales Orders"
        subtitle="Orders from customers"
        actions={
          <NewButton
            href="/selling/sales-order/new"
            label="New Sales Order"
            area="selling"
          />
        }
      />
      <SalesOverview data={overview} />
      <SalesBreakdowns byCustomer={breakdowns.byCustomer} />
      <SalesOrdersTable />
    </>
  );
}
