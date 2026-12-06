import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { SuppliersTable } from "@/features/suppliers/suppliers-table";
import { ModuleAnalytics } from "@/features/analytics/module-analytics";
import { getBuyingAnalytics } from "@/lib/services/trade-analytics";
import { fmtMoney } from "@/lib/format";

export const metadata = { title: "Suppliers · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const a = await getBuyingAnalytics();
  return (
    <>
      <PageHeader
        title="Suppliers"
        subtitle="Vendors you buy from"
        actions={
          <NewButton
            href="/buying/suppliers/new"
            label="New Supplier"
            area="buying"
          />
        }
      />
      <ModuleAnalytics
        barTitle="Top suppliers by spend"
        bars={a.topSuppliers}
        kpis={[
          { label: "Purchases this month", value: fmtMoney(a.monthPurchases) },
          {
            label: "Open purchase orders",
            value: String(a.openPoCount),
            sub: fmtMoney(a.openPoValue),
          },
          { label: "Payables", value: fmtMoney(a.payables), sub: "owed to suppliers" },
          {
            label: "Suppliers",
            value: String(a.suppliersTotal),
            sub: `${a.suppliersApproved} approved · ${a.pendingApprovals} pending`,
          },
        ]}
      />
      <SuppliersTable />
    </>
  );
}
