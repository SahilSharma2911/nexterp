import { prisma } from "@/lib/prisma";
import { fmtMoney } from "@/lib/format";

// Deep per-module analytics for the Suppliers (buying) and Customers (selling)
// pages. Read-only aggregate reads → KPIs, 6-month trend, status breakdowns,
// top-N with concentration %, quality/credit signals and a derived insights
// feed. Values are order grand totals (net + tax).

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const DAY = 86_400_000;

export type Insight = { text: string; tone: "good" | "warn" | "bad" | "info" };
export type Bar = { name: string; value: number; pct: number };
export type MonthPoint = { month: string; value: number };
export type Breakdown = { label: string; value: number; tone?: string };

function months6(): { key: string; month: string }[] {
  const now = new Date();
  const out: { key: string; month: string }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({
      key: `${d.getFullYear()}-${d.getMonth()}`,
      month: d.toLocaleString("en-US", { month: "short" }),
    });
  }
  return out;
}
const mKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;

export type BuyingAnalytics = {
  kpis: {
    suppliersTotal: number;
    suppliersApproved: number;
    pendingApprovals: number;
    monthPurchases: number;
    openPoCount: number;
    openPoValue: number;
    payables: number;
    payablesOverdue: number;
    avgPoValue: number;
    totalPos: number;
  };
  supplierStatus: Breakdown[];
  poStatus: Breakdown[];
  monthly: MonthPoint[];
  topSuppliers: Bar[];
  quality: { onTimePct: number | null; rejectionRate: number | null; avgDelayDays: number };
  insights: Insight[];
};

export async function getBuyingAnalytics(): Promise<BuyingAnalytics> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const trendStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [suppliers, pos, receipts, payInvoices] = await Promise.all([
    prisma.supplier.findMany({
      select: { id: true, supplierName: true, approvalStatus: true },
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
    prisma.purchaseReceipt.findMany({
      where: { status: "SUBMITTED" },
      select: {
        postingAt: true,
        purchaseOrder: { select: { requiredBy: true } },
        items: { select: { qty: true, rejectedQty: true } },
      },
    }),
    prisma.purchaseInvoice.findMany({
      where: { status: "SUBMITTED", outstanding: { gt: 0 } },
      select: { outstanding: true, dueDate: true },
    }),
  ]);

  // supplier status breakdown
  const sStat = { APPROVED: 0, DRAFT: 0, REJECTED: 0, SUSPENDED: 0 } as Record<string, number>;
  for (const s of suppliers) sStat[s.approvalStatus] = (sStat[s.approvalStatus] ?? 0) + 1;

  // PO aggregates
  const spend = new Map<string, number>();
  const poStat = { draft: 0, pending: 0, toFulfill: 0, completed: 0 };
  let openPoCount = 0,
    openPoValue = 0,
    posPending = 0,
    totalSpend = 0;
  const buckets = new Map(months6().map((m) => [m.key, { month: m.month, value: 0 }]));
  for (const p of pos) {
    const v = Number(p.grandTotal);
    totalSpend += v;
    spend.set(p.supplierId, (spend.get(p.supplierId) ?? 0) + v);
    if (p.status === "TO_FULFILL") {
      poStat.toFulfill += 1;
      openPoCount += 1;
      openPoValue += v;
    } else if (p.status === "COMPLETED") poStat.completed += 1;
    else if (p.approvalStatus === "PENDING") poStat.pending += 1;
    else poStat.draft += 1;
    if (p.approvalStatus === "PENDING") posPending += 1;
    if (p.postingAt >= trendStart) {
      const b = buckets.get(mKey(p.postingAt));
      if (b) b.value += v;
    }
  }

  const nameOf = new Map(suppliers.map((s) => [s.id, s.supplierName]));
  const topSuppliers: Bar[] = Array.from(spend.entries())
    .map(([id, value]) => ({
      name: nameOf.get(id) ?? "—",
      value: round2(value),
      pct: totalSpend > 0 ? Math.round((value / totalSpend) * 100) : 0,
    }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  // quality: on-time + rejection across submitted receipts
  let onTime = 0,
    dated = 0,
    delaySum = 0,
    accepted = 0,
    rejected = 0;
  for (const r of receipts) {
    const due = r.purchaseOrder?.requiredBy;
    if (due) {
      dated += 1;
      const d = Math.floor((r.postingAt.getTime() - due.getTime()) / DAY);
      if (d <= 0) onTime += 1;
      else delaySum += d;
    }
    for (const it of r.items) {
      accepted += it.qty;
      rejected += it.rejectedQty;
    }
  }
  const inspected = accepted + rejected;
  const onTimePct = dated > 0 ? Math.round((onTime / dated) * 100) : null;
  const rejectionRate = inspected > 0 ? Math.round((rejected / inspected) * 100) : null;
  const delayed = dated - onTime;

  // payables + overdue
  let payables = 0,
    payablesOverdue = 0;
  for (const pi of payInvoices) {
    const o = Number(pi.outstanding);
    payables += o;
    if (pi.dueDate && pi.dueDate < now) payablesOverdue += o;
  }

  const monthPurchases = round2(
    pos.filter((p) => p.postingAt >= monthStart).reduce((s, p) => s + Number(p.grandTotal), 0),
  );
  const avgPoValue = pos.length ? round2(totalSpend / pos.length) : 0;

  // insights
  const insights: Insight[] = [];
  if (posPending + sStat.DRAFT > 0)
    insights.push({
      tone: "warn",
      text: `${posPending} purchase order(s) and ${sStat.DRAFT} supplier(s) awaiting approval.`,
    });
  if (payablesOverdue > 0)
    insights.push({ tone: "bad", text: `${fmtMoney(payablesOverdue)} of payables are overdue.` });
  if (onTimePct != null)
    insights.push({
      tone: onTimePct >= 90 ? "good" : onTimePct >= 70 ? "warn" : "bad",
      text: `On-time delivery ${onTimePct}% across ${dated} dated receipt(s)${delayed > 0 ? ` · ${delayed} late` : ""}.`,
    });
  if (rejectionRate != null)
    insights.push({
      tone: rejectionRate <= 2 ? "good" : rejectionRate <= 10 ? "warn" : "bad",
      text: `Incoming rejection rate ${rejectionRate}% on QC.`,
    });
  if (topSuppliers[0] && topSuppliers[0].pct >= 50)
    insights.push({
      tone: "warn",
      text: `Concentration risk: ${topSuppliers[0].name} is ${topSuppliers[0].pct}% of total spend.`,
    });
  if (!insights.length)
    insights.push({ tone: "good", text: "No procurement issues flagged — approvals clear, deliveries on track." });

  return {
    kpis: {
      suppliersTotal: suppliers.length,
      suppliersApproved: sStat.APPROVED,
      pendingApprovals: sStat.DRAFT + posPending,
      monthPurchases,
      openPoCount,
      openPoValue: round2(openPoValue),
      payables: round2(payables),
      payablesOverdue: round2(payablesOverdue),
      avgPoValue,
      totalPos: pos.length,
    },
    supplierStatus: [
      { label: "Approved", value: sStat.APPROVED, tone: "good" },
      { label: "Draft", value: sStat.DRAFT, tone: "warn" },
      { label: "Suspended", value: sStat.SUSPENDED, tone: "warn" },
      { label: "Rejected", value: sStat.REJECTED, tone: "bad" },
    ],
    poStatus: [
      { label: "Open", value: poStat.toFulfill, tone: "info" },
      { label: "Pending", value: poStat.pending, tone: "warn" },
      { label: "Draft", value: poStat.draft },
      { label: "Completed", value: poStat.completed, tone: "good" },
    ],
    monthly: Array.from(buckets.values()).map((b) => ({ month: b.month, value: round2(b.value) })),
    topSuppliers,
    quality: { onTimePct, rejectionRate, avgDelayDays: delayed > 0 ? round2(delaySum / delayed) : 0 },
    insights,
  };
}

export type SellingAnalytics = {
  kpis: {
    customersTotal: number;
    customersApproved: number;
    pendingApprovals: number;
    monthSales: number;
    openSoCount: number;
    openSoValue: number;
    receivables: number;
    receivablesOverdue: number;
    avgOrderValue: number;
    totalSos: number;
  };
  customerStatus: Breakdown[];
  soStatus: Breakdown[];
  monthly: MonthPoint[];
  topCustomers: Bar[];
  credit: { overLimit: number; backorderUnits: number };
  insights: Insight[];
};

export async function getSellingAnalytics(): Promise<SellingAnalytics> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const trendStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [customers, sos, salesInvoices, backAgg] = await Promise.all([
    prisma.customer.findMany({
      select: { id: true, customerName: true, approvalStatus: true, creditLimit: true },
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
    prisma.salesInvoice.findMany({
      where: { status: "SUBMITTED", outstanding: { gt: 0 } },
      select: { customerId: true, outstanding: true, dueDate: true },
    }),
    prisma.salesOrderItem.aggregate({
      _sum: { backorderQty: true },
      where: { salesOrder: { status: "TO_FULFILL" } },
    }),
  ]);

  const cStat = { APPROVED: 0, DRAFT: 0, REJECTED: 0, SUSPENDED: 0 } as Record<string, number>;
  for (const c of customers) cStat[c.approvalStatus] = (cStat[c.approvalStatus] ?? 0) + 1;

  const rev = new Map<string, number>();
  const soStat = { draft: 0, pending: 0, toFulfill: 0, completed: 0 };
  let openSoCount = 0,
    openSoValue = 0,
    sosPending = 0,
    totalRev = 0;
  const buckets = new Map(months6().map((m) => [m.key, { month: m.month, value: 0 }]));
  for (const s of sos) {
    const v = Number(s.grandTotal);
    totalRev += v;
    rev.set(s.customerId, (rev.get(s.customerId) ?? 0) + v);
    if (s.status === "TO_FULFILL") {
      soStat.toFulfill += 1;
      openSoCount += 1;
      openSoValue += v;
    } else if (s.status === "COMPLETED") soStat.completed += 1;
    else if (s.approvalStatus === "PENDING") soStat.pending += 1;
    else soStat.draft += 1;
    if (s.approvalStatus === "PENDING") sosPending += 1;
    if (s.postingAt >= trendStart) {
      const b = buckets.get(mKey(s.postingAt));
      if (b) b.value += v;
    }
  }

  const nameOf = new Map(customers.map((c) => [c.id, c.customerName]));
  const topCustomers: Bar[] = Array.from(rev.entries())
    .map(([id, value]) => ({
      name: nameOf.get(id) ?? "—",
      value: round2(value),
      pct: totalRev > 0 ? Math.round((value / totalRev) * 100) : 0,
    }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  // receivables + overdue + per-customer exposure vs credit limit
  const outByCust = new Map<string, number>();
  let receivables = 0,
    receivablesOverdue = 0;
  for (const si of salesInvoices) {
    const o = Number(si.outstanding);
    receivables += o;
    outByCust.set(si.customerId, (outByCust.get(si.customerId) ?? 0) + o);
    if (si.dueDate && si.dueDate < now) receivablesOverdue += o;
  }
  let overLimit = 0;
  for (const c of customers) {
    const lim = c.creditLimit != null ? Number(c.creditLimit) : null;
    if (lim && lim > 0 && (outByCust.get(c.id) ?? 0) > lim) overLimit += 1;
  }

  const monthSales = round2(
    sos.filter((s) => s.postingAt >= monthStart).reduce((a, s) => a + Number(s.grandTotal), 0),
  );
  const avgOrderValue = sos.length ? round2(totalRev / sos.length) : 0;
  const backorderUnits = round2(Number(backAgg._sum.backorderQty ?? 0));

  const insights: Insight[] = [];
  if (sosPending + cStat.DRAFT > 0)
    insights.push({
      tone: "warn",
      text: `${sosPending} sales order(s) and ${cStat.DRAFT} customer(s) awaiting approval.`,
    });
  if (receivablesOverdue > 0)
    insights.push({ tone: "bad", text: `${fmtMoney(receivablesOverdue)} of receivables are overdue.` });
  if (overLimit > 0)
    insights.push({ tone: "bad", text: `${overLimit} customer(s) are over their credit limit.` });
  if (backorderUnits > 0)
    insights.push({ tone: "warn", text: `${backorderUnits} unit(s) on backorder across open sales orders.` });
  if (topCustomers[0] && topCustomers[0].pct >= 50)
    insights.push({
      tone: "warn",
      text: `Concentration risk: ${topCustomers[0].name} is ${topCustomers[0].pct}% of revenue.`,
    });
  if (!insights.length)
    insights.push({ tone: "good", text: "No sales issues flagged — approvals clear, no overdue or over-limit accounts." });

  return {
    kpis: {
      customersTotal: customers.length,
      customersApproved: cStat.APPROVED,
      pendingApprovals: cStat.DRAFT + sosPending,
      monthSales,
      openSoCount,
      openSoValue: round2(openSoValue),
      receivables: round2(receivables),
      receivablesOverdue: round2(receivablesOverdue),
      avgOrderValue,
      totalSos: sos.length,
    },
    customerStatus: [
      { label: "Approved", value: cStat.APPROVED, tone: "good" },
      { label: "Draft", value: cStat.DRAFT, tone: "warn" },
      { label: "Suspended", value: cStat.SUSPENDED, tone: "warn" },
      { label: "Rejected", value: cStat.REJECTED, tone: "bad" },
    ],
    soStatus: [
      { label: "Open", value: soStat.toFulfill, tone: "info" },
      { label: "Pending", value: soStat.pending, tone: "warn" },
      { label: "Draft", value: soStat.draft },
      { label: "Completed", value: soStat.completed, tone: "good" },
    ],
    monthly: Array.from(buckets.values()).map((b) => ({ month: b.month, value: round2(b.value) })),
    topCustomers,
    credit: { overLimit, backorderUnits },
    insights,
  };
}
