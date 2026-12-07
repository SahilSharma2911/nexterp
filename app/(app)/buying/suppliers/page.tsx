import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { SuppliersTable } from "@/features/suppliers/suppliers-table";
import { SupplierScanPanel } from "@/features/suppliers/supplier-scan-panel";
import { TradeInsights } from "@/features/analytics/trade-insights";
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
          <NewButton href="/buying/suppliers/new" label="New Supplier" area="buying" />
        }
      />
      <SupplierScanPanel />
      <TradeInsights
        kpis={[
          {
            label: "Purchases this month",
            value: fmtMoney(a.kpis.monthPurchases),
            icon: "rupee",
            color: "blue",
            href: "/buying/purchase-order",
          },
          {
            label: "Open purchase orders",
            value: a.kpis.openPoCount,
            sub: fmtMoney(a.kpis.openPoValue),
            icon: "orders",
            color: "violet",
            href: "/buying/purchase-order?status=TO_FULFILL",
          },
          {
            label: "Payables",
            value: fmtMoney(a.kpis.payables),
            sub:
              a.kpis.payablesOverdue > 0
                ? `${fmtMoney(a.kpis.payablesOverdue)} overdue`
                : "nothing overdue",
            icon: "payables",
            tone: a.kpis.payablesOverdue > 0 ? "negative" : "default",
            href: "/accounts/purchase-invoice",
          },
          {
            label: "On-time delivery",
            value: a.quality.onTimePct == null ? "—" : `${a.quality.onTimePct}%`,
            sub:
              a.quality.rejectionRate == null
                ? "no QC yet"
                : `${a.quality.rejectionRate}% rejected`,
            icon: "truck",
            tone:
              a.quality.onTimePct != null && a.quality.onTimePct >= 90
                ? "positive"
                : "default",
            href: "/buying/purchase-receipt",
          },
          {
            label: "Suppliers",
            value: a.kpis.suppliersTotal,
            sub: `${a.kpis.suppliersApproved} approved · ${a.kpis.pendingApprovals} pending`,
            icon: "building",
            color: "teal",
            href: "/buying/suppliers",
          },
        ]}
        trendTitle="Purchases · last 6 months"
        trend={a.monthly}
        topTitle="Top suppliers by spend (share of total)"
        top={a.topSuppliers}
        breakdowns={[
          { title: "Suppliers", items: a.supplierStatus },
          { title: "Purchase orders", items: a.poStatus },
        ]}
        insights={a.insights}
      />
      <SuppliersTable />
    </>
  );
}
