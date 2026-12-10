import { PageHeader } from "@/components/page-header";
import { navGuard } from "@/lib/auth";
import { InventoryTrade } from "@/features/dashboards/inventory-trade";
import { InventoryInsights } from "@/features/dashboards/inventory-insights";
import { PurchaseBreakdowns } from "@/features/purchase-order/purchase-breakdowns";
import { SalesBreakdowns } from "@/features/sales-order/sales-breakdowns";
import { DeliveryBreakdowns } from "@/features/delivery-note/delivery-breakdowns";
import { StockOverview } from "@/features/stock-reports/summaries";
import { getStockLedger } from "@/actions/reports";
import { itemAnalytics } from "@/lib/services/items";
import { getPurchaseBreakdowns } from "@/lib/services/purchase-order";
import { getSalesBreakdowns } from "@/lib/services/sales-order";
import { getDeliveryBreakdowns } from "@/lib/services/delivery-note";
import {
  getLedgerSummary,
  getLowStockAlerts,
  getReservationSummary,
  getStockAgeing,
  getStockEntrySummary,
  getStockHealth,
  type AgeBucket,
} from "@/lib/services/stock-reports";
import {
  getBuyingAnalytics,
  getSellingAnalytics,
} from "@/lib/services/trade-analytics";

const AGE_ORDER: AgeBucket[] = ["0–30", "31–90", "91–180", "180+"];

export const metadata = { title: "Inventory & Supply · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function InventoryDashboardPage() {
  // Stock Trade and the Purchase/Sales breakdowns belong to the Buying & Selling
  // modules — only fetch and show them if the viewer can access those areas.
  const can = await navGuard();
  const showBuying = can("buying");
  const showSelling = can("selling");

  // Core stock data — always shown (the page itself is stock-gated).
  const [health, analytics, entry, ledger, lowStock, reservations, ageing, ledgerRows] =
    await Promise.all([
      getStockHealth(),
      itemAnalytics(),
      getStockEntrySummary(),
      getLedgerSummary(),
      getLowStockAlerts(),
      getReservationSummary(),
      getStockAgeing(),
      getStockLedger(),
    ]);

  const [buying, poBreakdowns] = showBuying
    ? await Promise.all([getBuyingAnalytics(), getPurchaseBreakdowns()])
    : [null, null];
  const [selling, soBreakdowns, deliveryBreakdowns] = showSelling
    ? await Promise.all([getSellingAnalytics(), getSalesBreakdowns(), getDeliveryBreakdowns()])
    : [null, null, null];

  // Stock value aged into buckets (0–30 … 180+) for the ageing chart.
  const ageValue = new Map<AgeBucket, number>(AGE_ORDER.map((b) => [b, 0]));
  for (const r of ageing)
    ageValue.set(r.bucket, (ageValue.get(r.bucket) ?? 0) + r.stockValue);
  const ageingData = AGE_ORDER.map((b) => ({ name: b, value: ageValue.get(b) ?? 0 }));

  // Latest real movements for the activity feed.
  const activity = ledgerRows
    .filter((r) => !r.isCancelled)
    .slice(0, 8)
    .map((r) => ({
      id: r.id,
      when: r.postingAt,
      itemId: r.itemId,
      itemCode: r.itemCode,
      itemName: r.itemName,
      warehouse: r.warehouse,
      voucherType: r.voucherType,
      voucherNo: r.voucherNo,
      href: r.voucherHref,
      qty: r.actualQty,
    }));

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
          <h2 className="text-sm font-semibold">Stock insights</h2>
          <p className="text-xs text-muted-foreground">
            How the on-hand balance splits, how old it is, what it&apos;s
            committed to, and what just moved.
          </p>
        </div>
        <InventoryInsights
          d={{
            composition: {
              available: health.available,
              reserved: health.reserved,
              held: health.held,
            },
            ageing: ageingData,
            reservations: {
              active: reservations.activeCount,
              fulfilled: reservations.fulfilledThisMonth,
              released: reservations.releasedThisMonth,
              byPurpose: reservations.byPurpose.map((p) => ({
                name: p.purpose,
                value: p.qty,
              })),
            },
            activity,
          }}
        />

        {(showBuying || showSelling) && (
          <>
            <div className="space-y-1">
              <h2 className="text-sm font-semibold">Stock Trade</h2>
              <p className="text-xs text-muted-foreground">
                Procurement feeding stock in, and sales drawing it out — from the
                Buying &amp; Selling modules.
              </p>
            </div>
            <InventoryTrade
              show={{ buying: showBuying, selling: showSelling }}
              d={{
                buying: buying
                  ? {
                      monthPurchases: buying.kpis.monthPurchases,
                      openPoCount: buying.kpis.openPoCount,
                      openPoValue: buying.kpis.openPoValue,
                      payables: buying.kpis.payables,
                      suppliersApproved: buying.kpis.suppliersApproved,
                    }
                  : undefined,
                selling: selling
                  ? {
                      monthSales: selling.kpis.monthSales,
                      openSoCount: selling.kpis.openSoCount,
                      openSoValue: selling.kpis.openSoValue,
                      receivables: selling.kpis.receivables,
                      customersApproved: selling.kpis.customersApproved,
                    }
                  : undefined,
                purchasesTrend: buying?.monthly.map((m) => ({ name: m.month, value: m.value })),
                salesTrend: selling?.monthly.map((m) => ({ name: m.month, value: m.value })),
                topSuppliers: buying?.topSuppliers.map((s) => ({ name: s.name, value: s.value })),
                poStatus: buying?.poStatus.map((s) => ({ name: s.label, value: s.value })),
                supplierStatus: buying?.supplierStatus.map((s) => ({ name: s.label, value: s.value })),
                topCustomers: selling?.topCustomers.map((c) => ({ name: c.name, value: c.value })),
                soStatus: selling?.soStatus.map((s) => ({ name: s.label, value: s.value })),
                customerStatus: selling?.customerStatus.map((s) => ({ name: s.label, value: s.value })),
              }}
            />
          </>
        )}

        {showBuying && poBreakdowns && (
          <PurchaseBreakdowns
            bySupplier={poBreakdowns.bySupplier}
            byWarehouse={poBreakdowns.byWarehouse}
          />
        )}
        {showSelling && soBreakdowns && deliveryBreakdowns && (
          <div className="grid gap-4 lg:grid-cols-2">
            <SalesBreakdowns byCustomer={soBreakdowns.byCustomer} />
            <DeliveryBreakdowns
              byCustomer={deliveryBreakdowns.byCustomer}
              byWarehouse={deliveryBreakdowns.byWarehouse}
            />
          </div>
        )}
      </div>
    </>
  );
}
