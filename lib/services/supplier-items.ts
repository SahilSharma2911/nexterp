import { prisma } from "@/lib/prisma";
import type {
  SupplierItemFormValues,
  SupplierItemRow,
  SupplierPerformance,
} from "@/features/suppliers/schema";

const DAY = 86_400_000;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export async function listSupplierItems(
  supplierId: string,
): Promise<SupplierItemRow[]> {
  const rows = await prisma.supplierItem.findMany({
    where: { supplierId },
    include: { item: { select: { itemCode: true, itemName: true } } },
    orderBy: [{ preferred: "desc" }, { item: { itemCode: "asc" } }],
  });
  return rows.map((r) => ({
    id: r.id,
    itemId: r.itemId,
    itemCode: r.item.itemCode,
    itemName: r.item.itemName,
    supplierSku: r.supplierSku,
    leadTimeDays: r.leadTimeDays,
    minOrderQty: r.minOrderQty,
    purchasePrice: r.purchasePrice != null ? Number(r.purchasePrice) : null,
    preferred: r.preferred,
  }));
}

export async function addSupplierItem(
  supplierId: string,
  v: SupplierItemFormValues,
) {
  const supplier = await prisma.supplier.findUnique({
    where: { id: supplierId },
  });
  if (!supplier) throw new Error("Supplier not found");
  const dupe = await prisma.supplierItem.findUnique({
    where: { supplierId_itemId: { supplierId, itemId: v.itemId } },
  });
  if (dupe) throw new Error("That item is already mapped to this supplier");
  await prisma.supplierItem.create({
    data: {
      supplierId,
      itemId: v.itemId,
      supplierSku: v.supplierSku?.trim() || null,
      leadTimeDays: v.leadTimeDays ?? null,
      minOrderQty: v.minOrderQty ?? null,
      purchasePrice: v.purchasePrice ?? null,
      preferred: v.preferred ?? false,
    },
  });
}

export async function updateSupplierItem(
  mapId: string,
  v: SupplierItemFormValues,
) {
  await prisma.supplierItem.update({
    where: { id: mapId },
    data: {
      supplierSku: v.supplierSku?.trim() || null,
      leadTimeDays: v.leadTimeDays ?? null,
      minOrderQty: v.minOrderQty ?? null,
      purchasePrice: v.purchasePrice ?? null,
      preferred: v.preferred ?? false,
    },
  });
}

export async function removeSupplierItem(mapId: string) {
  await prisma.supplierItem.delete({ where: { id: mapId } });
}

// Purchase history + delivery performance from POs & receipts. Rejection rate is
// deferred to P4 (QC on receipts) — reported as null until then.
export async function getSupplierPerformance(
  supplierId: string,
): Promise<SupplierPerformance> {
  const [orders, receipts] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where: { supplierId, status: { not: "CANCELLED" } },
      select: { status: true, totalAmount: true, postingAt: true },
    }),
    prisma.purchaseReceipt.findMany({
      where: { supplierId, status: "SUBMITTED" },
      select: {
        postingAt: true,
        purchaseOrder: { select: { requiredBy: true } },
        items: { select: { qty: true, rejectedQty: true } },
      },
    }),
  ]);

  // Rejection rate = rejected / (accepted + rejected) across all receipt lines.
  let accepted = 0;
  let rejected = 0;
  for (const r of receipts)
    for (const it of r.items) {
      accepted += it.qty;
      rejected += it.rejectedQty;
    }
  const inspected = accepted + rejected;

  const purchaseValue = round2(
    orders.reduce((s, o) => s + Number(o.totalAmount), 0),
  );
  const openOrders = orders.filter((o) => o.status === "TO_FULFILL").length;
  const lastOrderAt =
    orders.length > 0
      ? orders
          .map((o) => o.postingAt.getTime())
          .reduce((a, b) => Math.max(a, b), 0)
      : null;

  let onTime = 0;
  let delayed = 0;
  let delaySum = 0;
  for (const r of receipts) {
    const due = r.purchaseOrder?.requiredBy;
    if (!due) continue;
    const delayDays = Math.floor((r.postingAt.getTime() - due.getTime()) / DAY);
    if (delayDays > 0) {
      delayed++;
      delaySum += delayDays;
    } else {
      onTime++;
    }
  }
  const dated = onTime + delayed;

  return {
    totalOrders: orders.length,
    openOrders,
    purchaseValue,
    receiptCount: receipts.length,
    onTime,
    delayed,
    onTimePct: dated > 0 ? Math.round((onTime / dated) * 100) : null,
    avgDelayDays: delayed > 0 ? round2(delaySum / delayed) : 0,
    lastOrderAt: lastOrderAt ? new Date(lastOrderAt).toISOString() : null,
    rejectionRate: inspected > 0 ? Math.round((rejected / inspected) * 100) : null,
  };
}
