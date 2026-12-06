import { prisma } from "@/lib/prisma";

// Per-module analytics shown inline on the Suppliers (buying) and Customers
// (selling) pages — the owner wanted the numbers inside each module, not on a
// separate dashboard. Read-only; values are order grand totals (net + tax).

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type BuyingAnalytics = {
  suppliersTotal: number;
  suppliersApproved: number;
  pendingApprovals: number; // suppliers awaiting approval + POs pending
  monthPurchases: number;
  openPoCount: number;
  openPoValue: number;
  payables: number;
  topSuppliers: { name: string; value: number }[];
};

export type SellingAnalytics = {
  customersTotal: number;
  customersApproved: number;
  pendingApprovals: number;
  monthSales: number;
  openSoCount: number;
  openSoValue: number;
  receivables: number;
  topCustomers: { name: string; value: number }[];
};

export async function getBuyingAnalytics(): Promise<BuyingAnalytics> {
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [suppliers, pos, payAgg, monthAgg] = await Promise.all([
    prisma.supplier.findMany({
      select: { id: true, supplierName: true, approvalStatus: true },
    }),
    prisma.purchaseOrder.findMany({
      where: { status: { not: "CANCELLED" } },
      select: { supplierId: true, status: true, approvalStatus: true, grandTotal: true },
    }),
    prisma.purchaseInvoice.aggregate({
      _sum: { outstanding: true },
      where: { status: "SUBMITTED" },
    }),
    prisma.purchaseOrder.aggregate({
      _sum: { grandTotal: true },
      where: { status: { not: "CANCELLED" }, postingAt: { gte: monthStart } },
    }),
  ]);

  const spend = new Map<string, number>();
  let openPoCount = 0;
  let openPoValue = 0;
  let posPending = 0;
  for (const p of pos) {
    spend.set(p.supplierId, (spend.get(p.supplierId) ?? 0) + Number(p.grandTotal));
    if (p.status === "TO_FULFILL") {
      openPoCount += 1;
      openPoValue += Number(p.grandTotal);
    }
    if (p.approvalStatus === "PENDING") posPending += 1;
  }
  const nameOf = new Map(suppliers.map((s) => [s.id, s.supplierName]));
  const topSuppliers = Array.from(spend.entries())
    .map(([id, value]) => ({ name: nameOf.get(id) ?? "—", value: round2(value) }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  return {
    suppliersTotal: suppliers.length,
    suppliersApproved: suppliers.filter((s) => s.approvalStatus === "APPROVED").length,
    pendingApprovals:
      suppliers.filter((s) => s.approvalStatus === "DRAFT").length + posPending,
    monthPurchases: round2(Number(monthAgg._sum.grandTotal ?? 0)),
    openPoCount,
    openPoValue: round2(openPoValue),
    payables: round2(Number(payAgg._sum.outstanding ?? 0)),
    topSuppliers,
  };
}

export async function getSellingAnalytics(): Promise<SellingAnalytics> {
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [customers, sos, recvAgg, monthAgg] = await Promise.all([
    prisma.customer.findMany({
      select: { id: true, customerName: true, approvalStatus: true },
    }),
    prisma.salesOrder.findMany({
      where: { status: { not: "CANCELLED" } },
      select: { customerId: true, status: true, approvalStatus: true, grandTotal: true },
    }),
    prisma.salesInvoice.aggregate({
      _sum: { outstanding: true },
      where: { status: "SUBMITTED" },
    }),
    prisma.salesOrder.aggregate({
      _sum: { grandTotal: true },
      where: { status: { not: "CANCELLED" }, postingAt: { gte: monthStart } },
    }),
  ]);

  const rev = new Map<string, number>();
  let openSoCount = 0;
  let openSoValue = 0;
  let sosPending = 0;
  for (const s of sos) {
    rev.set(s.customerId, (rev.get(s.customerId) ?? 0) + Number(s.grandTotal));
    if (s.status === "TO_FULFILL") {
      openSoCount += 1;
      openSoValue += Number(s.grandTotal);
    }
    if (s.approvalStatus === "PENDING") sosPending += 1;
  }
  const nameOf = new Map(customers.map((c) => [c.id, c.customerName]));
  const topCustomers = Array.from(rev.entries())
    .map(([id, value]) => ({ name: nameOf.get(id) ?? "—", value: round2(value) }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  return {
    customersTotal: customers.length,
    customersApproved: customers.filter((c) => c.approvalStatus === "APPROVED").length,
    pendingApprovals:
      customers.filter((c) => c.approvalStatus === "DRAFT").length + sosPending,
    monthSales: round2(Number(monthAgg._sum.grandTotal ?? 0)),
    openSoCount,
    openSoValue: round2(openSoValue),
    receivables: round2(Number(recvAgg._sum.outstanding ?? 0)),
    topCustomers,
  };
}
