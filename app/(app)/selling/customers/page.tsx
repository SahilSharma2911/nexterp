import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { CustomersTable } from "@/features/customers/customers-table";
import { TradeInsights } from "@/features/analytics/trade-insights";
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
          <NewButton href="/selling/customers/new" label="New Customer" area="selling" />
        }
      />
      <TradeInsights
        kpis={[
          { label: "Sales this month", value: fmtMoney(a.kpis.monthSales) },
          {
            label: "Open sales orders",
            value: String(a.kpis.openSoCount),
            sub: fmtMoney(a.kpis.openSoValue),
          },
          {
            label: "Receivables",
            value: fmtMoney(a.kpis.receivables),
            sub:
              a.kpis.receivablesOverdue > 0
                ? `${fmtMoney(a.kpis.receivablesOverdue)} overdue`
                : "nothing overdue",
            tone: a.kpis.receivablesOverdue > 0 ? "text-red-600" : undefined,
          },
          {
            label: "Over credit limit",
            value: String(a.credit.overLimit),
            sub:
              a.credit.backorderUnits > 0
                ? `${a.credit.backorderUnits} units backordered`
                : "no backorders",
            tone: a.credit.overLimit > 0 ? "text-red-600" : undefined,
          },
          {
            label: "Customers",
            value: String(a.kpis.customersTotal),
            sub: `${a.kpis.customersApproved} approved · ${a.kpis.pendingApprovals} pending`,
          },
        ]}
        trendTitle="Sales · last 6 months"
        trend={a.monthly}
        topTitle="Top customers by revenue (share of total)"
        top={a.topCustomers}
        breakdowns={[
          { title: "Customers", items: a.customerStatus },
          { title: "Sales orders", items: a.soStatus },
        ]}
        insights={a.insights}
      />
      <CustomersTable />
    </>
  );
}
