import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { CustomersTable } from "@/features/customers/customers-table";
import { ModuleAnalytics } from "@/features/analytics/module-analytics";
import { getSellingAnalytics } from "@/lib/services/trade-analytics";
import { fmtMoney } from "@/lib/format";

export const metadata = { title: "Customers · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const a = await getSellingAnalytics();
  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Parties you sell to"
        actions={
          <NewButton
            href="/selling/customers/new"
            label="New Customer"
            area="selling"
          />
        }
      />
      <ModuleAnalytics
        barTitle="Top customers by revenue"
        bars={a.topCustomers}
        kpis={[
          { label: "Sales this month", value: fmtMoney(a.monthSales) },
          {
            label: "Open sales orders",
            value: String(a.openSoCount),
            sub: fmtMoney(a.openSoValue),
          },
          {
            label: "Receivables",
            value: fmtMoney(a.receivables),
            sub: "owed by customers",
          },
          {
            label: "Customers",
            value: String(a.customersTotal),
            sub: `${a.customersApproved} approved · ${a.pendingApprovals} pending`,
          },
        ]}
      />
      <CustomersTable />
    </>
  );
}
