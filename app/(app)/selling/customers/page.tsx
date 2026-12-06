import { IndianRupee, ClipboardList, HandCoins, CreditCard, Users } from "lucide-react";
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
          {
            label: "Sales this month",
            value: fmtMoney(a.kpis.monthSales),
            icon: IndianRupee,
            color: "blue",
          },
          {
            label: "Open sales orders",
            value: a.kpis.openSoCount,
            sub: fmtMoney(a.kpis.openSoValue),
            icon: ClipboardList,
            color: "violet",
          },
          {
            label: "Receivables",
            value: fmtMoney(a.kpis.receivables),
            sub:
              a.kpis.receivablesOverdue > 0
                ? `${fmtMoney(a.kpis.receivablesOverdue)} overdue`
                : "nothing overdue",
            icon: HandCoins,
            tone: a.kpis.receivablesOverdue > 0 ? "negative" : "default",
          },
          {
            label: "Over credit limit",
            value: a.credit.overLimit,
            sub:
              a.credit.backorderUnits > 0
                ? `${a.credit.backorderUnits} units backordered`
                : "no backorders",
            icon: CreditCard,
            tone: a.credit.overLimit > 0 ? "negative" : "default",
          },
          {
            label: "Customers",
            value: a.kpis.customersTotal,
            sub: `${a.kpis.customersApproved} approved · ${a.kpis.pendingApprovals} pending`,
            icon: Users,
            color: "teal",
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
