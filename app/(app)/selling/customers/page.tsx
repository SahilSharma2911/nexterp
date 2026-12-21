import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { CustomersTable } from "@/features/customers/customers-table";
import { TradeInsights } from "@/features/analytics/trade-insights";
import { getSellingAnalytics } from "@/lib/services/trade-analytics";
import { fmtMoney } from "@/lib/format";

export const metadata = { title: "Independent Customers · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const a = await getSellingAnalytics();
  return (
    <>
      <PageHeader
        title="Independent Customers"
        subtitle="Direct (non-dealer) customers you sell to"
        actions={
          <NewButton href="/selling/customers/new" label="New Independent Customer" area="selling" />
        }
      />
      <TradeInsights
        kpis={[
          {
            label: "Sales this month",
            value: fmtMoney(a.kpis.monthSales),
            icon: "rupee",
            color: "blue",
            href: "/selling/sales-order",
          },
          {
            label: "Open sales orders",
            value: a.kpis.openSoCount,
            sub: fmtMoney(a.kpis.openSoValue),
            icon: "orders",
            color: "violet",
            href: "/selling/sales-order?status=TO_FULFILL",
          },
          {
            label: "Receivables",
            value: fmtMoney(a.kpis.receivables),
            sub:
              a.kpis.receivablesOverdue > 0
                ? `${fmtMoney(a.kpis.receivablesOverdue)} overdue`
                : "nothing overdue",
            icon: "receivables",
            tone: a.kpis.receivablesOverdue > 0 ? "negative" : "default",
            href: "/accounts/sales-invoice",
          },
          {
            label: "Over credit limit",
            value: a.credit.overLimit,
            sub:
              a.credit.backorderUnits > 0
                ? `${a.credit.backorderUnits} units backordered`
                : "no backorders",
            icon: "credit",
            tone: a.credit.overLimit > 0 ? "negative" : "default",
            href: "/selling/sales-order?report=backordered",
          },
          {
            label: "Customers",
            value: a.kpis.customersTotal,
            sub: `${a.kpis.customersApproved} approved · ${a.kpis.pendingApprovals} pending`,
            icon: "parties",
            color: "teal",
            href: "/selling/customers",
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
      />
      <CustomersTable />
    </>
  );
}
