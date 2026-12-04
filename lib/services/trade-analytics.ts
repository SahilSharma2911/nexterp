import { prisma } from "@/lib/prisma";
import type { TradeAnalytics } from "@/features/trade/schema";

// Owner-facing analytics for the Stock Trade area (Buying + Selling). One batch
// of aggregate reads → KPIs, a 6-month trade trend, top suppliers/customers, a
// full supplier + customer summary, the approval queue and status breakdowns.
// Read-only; values are order grand totals (net + tax).

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const DAY = 86_400_000;

export async function getTradeAnalytics(): Promise<TradeAnalytics> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const trendStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    suppliers,
    customers,
    pos,
    sos,
    receipts,
    salesInvAgg,
    purchInvAgg,
    salesInvByCustomer,
    monthSalesAgg,
    monthPurchAgg,
  ] = await Promise.all([
    prisma.supplier.findMany({
      select: { id: true, code: true, supplierName: true, approvalStatus: true },
    }),
    prisma.customer.findMany({
      select: {
        id: true,
        code: true,
        customerName: true,
        approvalStatus: true,
        creditLimit: true,
      },
    }),
    prisma.purchaseOrder.findMany({
      where: { status: { not: "CANCELLED" } },
      select: {
        supplierId: true,
        status: true,
        approvalStatus: true,
        grandTotal: true,
        postingAt: true,
      },
    }),
    prisma.salesOrder.findMany({
      where: { status: { not: "CANCELLED" } },
      select: {
        customerId: true,
        status: true,
        approvalStatus: true,
        grandTotal: true,
        postingAt: true,
      },
    }),
    prisma.purchaseReceipt.findMany({
      where: { status: "SUBMITTED" },
      select: {
        supplierId: true,
        postingAt: true,
        purchaseOrder: { select: { requiredBy: true } },
        items: { select: { qty: true, rejectedQty: true } },
      },
    }),
    prisma.salesInvoice.aggregate({
      _sum: { outstanding: true },
      where: { status: "SUBMITTED" },
    }),
    prisma.purchaseInvoice.aggregate({
      _sum: { outstanding: true },
      where: { status: "SUBMITTED" },
    }),
    prisma.salesInvoice.groupBy({
      by: ["customerId"],
      where: { status: "SUBMITTED", outstanding: { gt: 0 } },
      _sum: { outstanding: true },
    }),
    prisma.salesOrder.aggregate({
      _sum: { grandTotal: true },
      where: { status: { not: "CANCELLED" }, postingAt: { gte: monthStart } },
    }),
    prisma.purchaseOrder.aggregate({
      _sum: { grandTotal: true },
      where: { status: { not: "CANCELLED" }, postingAt: { gte: monthStart } },
    }),
  ]);

  // ---- supplier summary (orders · value · open · on-time% · rejection% · last) ----
  type SAgg = {
    orders: number;
    openOrders: number;
    value: number;
    last: number | null;
  };
  const supAgg = new Map<string, SAgg>();
  for (const p of pos) {
    const a =
      supAgg.get(p.supplierId) ?? { orders: 0, openOrders: 0, value: 0, last: null };
    a.orders += 1;
    if (p.status === "TO_FULFILL") a.openOrders += 1;
    a.value += Number(p.grandTotal);
    const t = p.postingAt.getTime();
    a.last = a.last === null ? t : Math.max(a.last, t);
    supAgg.set(p.supplierId, a);
  }
  // on-time + rejection from receipts
  const supRcpt = new Map<
    string,
    { onTime: number; dated: number; accepted: number; rejected: number }
  >();
  for (const r of receipts) {
    const a =
      supRcpt.get(r.supplierId) ?? { onTime: 0, dated: 0, accepted: 0, rejected: 0 };
    const due = r.purchaseOrder?.requiredBy;
    if (due) {
      a.dated += 1;
      if (Math.floor((r.postingAt.getTime() - due.getTime()) / DAY) <= 0) a.onTime += 1;
    }
    for (const it of r.items) {
      a.accepted += it.qty;
      a.rejected += it.rejectedQty;
    }
    supRcpt.set(r.supplierId, a);
  }
  const supplierSummary = suppliers
    .map((s) => {
      const a = supAgg.get(s.id);
      const r = supRcpt.get(s.id);
      const inspected = (r?.accepted ?? 0) + (r?.rejected ?? 0);
      return {
        id: s.id,
        code: s.code,
        name: s.supplierName,
        approvalStatus: s.approvalStatus,
        orders: a?.orders ?? 0,
        openOrders: a?.openOrders ?? 0,
        purchaseValue: round2(a?.value ?? 0),
        onTimePct:
          r && r.dated > 0 ? Math.round((r.onTime / r.dated) * 100) : null,
        rejectionRate:
          inspected > 0 ? Math.round(((r?.rejected ?? 0) / inspected) * 100) : null,
        lastOrderAt: a?.last ? new Date(a.last).toISOString() : null,
      };
    })
    .sort((a, b) => b.purchaseValue - a.purchaseValue);

  // ---- customer summary (orders · value · open · outstanding · credit) ----
  type CAgg = {
    orders: number;
    openOrders: number;
    value: number;
    last: number | null;
  };
  const custAgg = new Map<string, CAgg>();
  for (const s of sos) {
    const a =
      custAgg.get(s.customerId) ?? { orders: 0, openOrders: 0, value: 0, last: null };
    a.orders += 1;
    if (s.status === "TO_FULFILL") a.openOrders += 1;
    a.value += Number(s.grandTotal);
    const t = s.postingAt.getTime();
    a.last = a.last === null ? t : Math.max(a.last, t);
    custAgg.set(s.customerId, a);
  }
  const outstandingByCust = new Map(
    salesInvByCustomer.map((g) => [g.customerId, Number(g._sum.outstanding ?? 0)]),
  );
  const customerSummary = customers
    .map((c) => {
      const a = custAgg.get(c.id);
      const outstanding = round2(outstandingByCust.get(c.id) ?? 0);
      const creditLimit = c.creditLimit != null ? Number(c.creditLimit) : null;
      return {
        id: c.id,
        code: c.code,
        name: c.customerName,
        approvalStatus: c.approvalStatus,
        orders: a?.orders ?? 0,
        openOrders: a?.openOrders ?? 0,
        salesValue: round2(a?.value ?? 0),
        outstanding,
        creditLimit,
        creditUsedPct:
          creditLimit && creditLimit > 0
            ? Math.round((outstanding / creditLimit) * 100)
            : null,
        lastOrderAt: a?.last ? new Date(a.last).toISOString() : null,
      };
    })
    .sort((a, b) => b.salesValue - a.salesValue);

  // ---- 6-month trade trend (PO value vs SO value) ----
  const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;
  const buckets = new Map<string, { month: string; purchases: number; sales: number }>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.set(monthKey(d), {
      month: d.toLocaleString("en-US", { month: "short" }),
      purchases: 0,
      sales: 0,
    });
  }
  for (const p of pos) {
    if (p.postingAt < trendStart) continue;
    const b = buckets.get(monthKey(p.postingAt));
    if (b) b.purchases += Number(p.grandTotal);
  }
  for (const s of sos) {
    if (s.postingAt < trendStart) continue;
    const b = buckets.get(monthKey(s.postingAt));
    if (b) b.sales += Number(s.grandTotal);
  }
  const monthlyTrend = Array.from(buckets.values()).map((b) => ({
    month: b.month,
    purchases: round2(b.purchases),
    sales: round2(b.sales),
  }));

  // ---- status breakdowns + approval queue ----
  const poStatus = { draft: 0, pending: 0, toFulfill: 0, completed: 0 };
  let poPending = 0;
  for (const p of pos) {
    if (p.status === "TO_FULFILL") poStatus.toFulfill += 1;
    else if (p.status === "COMPLETED") poStatus.completed += 1;
    else if (p.approvalStatus === "PENDING") poStatus.pending += 1;
    else poStatus.draft += 1;
    if (p.approvalStatus === "PENDING") poPending += 1;
  }
  const soStatus = { draft: 0, pending: 0, toFulfill: 0, completed: 0 };
  let soPending = 0;
  for (const s of sos) {
    if (s.status === "TO_FULFILL") soStatus.toFulfill += 1;
    else if (s.status === "COMPLETED") soStatus.completed += 1;
    else if (s.approvalStatus === "PENDING") soStatus.pending += 1;
    else soStatus.draft += 1;
    if (s.approvalStatus === "PENDING") soPending += 1;
  }

  const openPoValue = round2(
    pos.filter((p) => p.status === "TO_FULFILL").reduce((s, p) => s + Number(p.grandTotal), 0),
  );
  const openSoValue = round2(
    sos.filter((s) => s.status === "TO_FULFILL").reduce((a, s) => a + Number(s.grandTotal), 0),
  );

  return {
    kpis: {
      suppliersTotal: suppliers.length,
      suppliersApproved: suppliers.filter((s) => s.approvalStatus === "APPROVED").length,
      customersTotal: customers.length,
      customersApproved: customers.filter((c) => c.approvalStatus === "APPROVED").length,
      monthPurchases: round2(Number(monthPurchAgg._sum.grandTotal ?? 0)),
      monthSales: round2(Number(monthSalesAgg._sum.grandTotal ?? 0)),
      openPoCount: poStatus.toFulfill,
      openPoValue,
      openSoCount: soStatus.toFulfill,
      openSoValue,
      payables: round2(Number(purchInvAgg._sum.outstanding ?? 0)),
      receivables: round2(Number(salesInvAgg._sum.outstanding ?? 0)),
      pendingApprovals: poPending + soPending +
        suppliers.filter((s) => s.approvalStatus === "DRAFT").length +
        customers.filter((c) => c.approvalStatus === "DRAFT").length,
    },
    approvalQueue: {
      purchaseOrders: poPending,
      salesOrders: soPending,
      suppliers: suppliers.filter((s) => s.approvalStatus === "DRAFT").length,
      customers: customers.filter((c) => c.approvalStatus === "DRAFT").length,
    },
    poStatus,
    soStatus,
    monthlyTrend,
    topSuppliers: supplierSummary
      .filter((s) => s.purchaseValue > 0)
      .slice(0, 8)
      .map((s) => ({ name: s.name, value: s.purchaseValue })),
    topCustomers: customerSummary
      .filter((c) => c.salesValue > 0)
      .slice(0, 8)
      .map((c) => ({ name: c.name, value: c.salesValue })),
    supplierSummary,
    customerSummary,
  };
}
