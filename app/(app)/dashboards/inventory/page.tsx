import { PageHeader } from "@/components/page-header";
import { InventoryTrade } from "@/features/dashboards/inventory-trade";
import { PurchaseBreakdowns } from "@/features/purchase-order/purchase-breakdowns";
import { SalesBreakdowns } from "@/features/sales-order/sales-breakdowns";
import { DeliveryBreakdowns } from "@/features/delivery-note/delivery-breakdowns";
import { StockOverview } from "@/features/stock-reports/summaries";
import { itemAnalytics } from "@/lib/services/items";
import { getPurchaseBreakdowns } from "@/lib/services/purchase-order";
import { getSalesBreakdowns } from "@/lib/services/sales-order";
import { getDeliveryBreakdowns } from "@/lib/services/delivery-note";
import {
  getLedgerSummary,
  getLowStockAlerts,
  getStockEntrySummary,
  getStockHealth,
} from "@/lib/services/stock-reports";
import {
  getBuyingAnalytics,
  getSellingAnalytics,
} from "@/lib/services/trade-analytics";

export const metadata = { title: "Inventory & Supply · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function InventoryDashboardPage() {
  const [
    health,
    analytics,
    entry,
    ledger,
    lowStock,
    buying,
    selling,
    poBreakdowns,
    soBreakdowns,
    deliveryBreakdowns,
  ] = await Promise.all([
    getStockHealth(),
    itemAnalytics(),
    getStockEntrySummary(),
    getLedgerSummary(),
    getLowStockAlerts(),
    getBuyingAnalytics(),
    getSellingAnalytics(),
    getPurchaseBreakdowns(),
    getSalesBreakdowns(),
    getDeliveryBreakdowns(),
  ]);

  return (
    <>
      <PageHeader
        title="Inventory & Supply"
        subtitle="Live inventory health, what's coming in, and what needs action"
      />
      <div className="space-y-4">
        <StockOverview
          health={health}
          items={{
            total: analytics.total,
            stockItems: analytics.stockItems,
            inStock: analytics.inStock,
            lowStock: analytics.lowStock,
          }}
          entry={entry}
          ledger={ledger}
          lowStock={lowStock.slice(0, 6)}
        />

        <div className="space-y-1">
          <h2 className="text-sm font-semibold">Stock Trade</h2>
          <p className="text-xs text-muted-foreground">
            Procurement feeding stock in, and sales drawing it out — from the
            Buying &amp; Selling modules.
          </p>
        </div>
        <InventoryTrade
          d={{
            buying: {
              monthPurchases: buying.kpis.monthPurchases,
              openPoCount: buying.kpis.openPoCount,
              openPoValue: buying.kpis.openPoValue,
              payables: buying.kpis.payables,
              suppliersApproved: buying.kpis.suppliersApproved,
            },
            selling: {
              monthSales: selling.kpis.monthSales,
              openSoCount: selling.kpis.openSoCount,
              openSoValue: selling.kpis.openSoValue,
              receivables: selling.kpis.receivables,
              customersApproved: selling.kpis.customersApproved,
            },
            purchasesTrend: buying.monthly.map((m) => ({ name: m.month, value: m.value })),
            salesTrend: selling.monthly.map((m) => ({ name: m.month, value: m.value })),
            topSuppliers: buying.topSuppliers.map((s) => ({ name: s.name, value: s.value })),
            poStatus: buying.poStatus.map((s) => ({ name: s.label, value: s.value })),
            supplierStatus: buying.supplierStatus.map((s) => ({ name: s.label, value: s.value })),
            topCustomers: selling.topCustomers.map((c) => ({ name: c.name, value: c.value })),
            soStatus: selling.soStatus.map((s) => ({ name: s.label, value: s.value })),
            customerStatus: selling.customerStatus.map((s) => ({ name: s.label, value: s.value })),
          }}
        />

        <PurchaseBreakdowns
          bySupplier={poBreakdowns.bySupplier}
          byWarehouse={poBreakdowns.byWarehouse}
        />
        <div className="grid gap-4 lg:grid-cols-2">
          <SalesBreakdowns byCustomer={soBreakdowns.byCustomer} />
          <DeliveryBreakdowns
            byCustomer={deliveryBreakdowns.byCustomer}
            byWarehouse={deliveryBreakdowns.byWarehouse}
          />
        </div>
      </div>
    </>
  );
}
