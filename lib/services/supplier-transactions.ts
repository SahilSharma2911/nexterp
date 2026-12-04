import { prisma } from "@/lib/prisma";

// Related-transaction feeds for a single supplier, shown on the supplier detail
// page so an admin can navigate the supplier's history and current activity.
// Payments are split out because they're gated to the finance role.

export type SupplierPoRow = {
  id: string;
  name: string;
  postingAt: string;
  status: string;
  approvalStatus: string;
  grandTotal: number;
  requiredBy: string | null;
};

export type SupplierReceiptRow = {
  id: string;
  name: string;
  postingAt: string;
  status: string;
  totalAmount: number;
  rejectedQty: number;
};

export type SupplierPaymentRow = {
  id: string;
  name: string;
  postingAt: string;
  status: string;
  amount: number;
  account: string;
  remarks: string | null;
};

export async function getSupplierTransactions(supplierId: string): Promise<{
  purchaseOrders: SupplierPoRow[];
  purchaseReceipts: SupplierReceiptRow[];
}> {
  const [pos, receipts] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where: { supplierId },
      orderBy: { postingAt: "desc" },
      take: 50,
      select: {
        id: true,
        name: true,
        postingAt: true,
        status: true,
        approvalStatus: true,
        grandTotal: true,
        requiredBy: true,
      },
    }),
    prisma.purchaseReceipt.findMany({
      where: { supplierId },
      orderBy: { postingAt: "desc" },
      take: 50,
      select: {
        id: true,
        name: true,
        postingAt: true,
        status: true,
        totalAmount: true,
        items: { select: { rejectedQty: true } },
      },
    }),
  ]);

  return {
    purchaseOrders: pos.map((p) => ({
      id: p.id,
      name: p.name,
      postingAt: p.postingAt.toISOString(),
      status: p.status,
      approvalStatus: p.approvalStatus,
      grandTotal: Number(p.grandTotal),
      requiredBy: p.requiredBy ? p.requiredBy.toISOString() : null,
    })),
    purchaseReceipts: receipts.map((r) => ({
      id: r.id,
      name: r.name,
      postingAt: r.postingAt.toISOString(),
      status: r.status,
      totalAmount: Number(r.totalAmount),
      rejectedQty: r.items.reduce((s, i) => s + i.rejectedQty, 0),
    })),
  };
}

export async function getSupplierPayments(
  supplierId: string,
): Promise<SupplierPaymentRow[]> {
  const rows = await prisma.paymentEntry.findMany({
    where: { supplierId },
    orderBy: { postingAt: "desc" },
    take: 50,
    select: {
      id: true,
      name: true,
      postingAt: true,
      status: true,
      amount: true,
      remarks: true,
      account: { select: { accountName: true } },
    },
  });
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    postingAt: p.postingAt.toISOString(),
    status: p.status,
    amount: Number(p.amount),
    account: p.account?.accountName ?? "—",
    remarks: p.remarks,
  }));
}
