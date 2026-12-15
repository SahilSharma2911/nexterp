import { prisma } from "@/lib/prisma";
import { notify } from "@/lib/services/notifications";

// After a stock movement, flag any affected item that has dropped to/below its
// reorder level — once per spell (don't re-notify while an unread alert already
// exists for that item). Fire-and-forget; never throws into the caller.
export async function checkLowStock(itemIds: string[]): Promise<void> {
  try {
    const ids = Array.from(new Set(itemIds.filter(Boolean)));
    if (!ids.length) return;
    const items = await prisma.item.findMany({
      where: { id: { in: ids }, reorderLevel: { gt: 0 }, disabled: false },
      select: { id: true, itemCode: true, itemName: true, reorderLevel: true },
    });
    for (const it of items) {
      const agg = await prisma.bin.aggregate({
        where: { itemId: it.id },
        _sum: { actualQty: true },
      });
      const onHand = Number(agg._sum.actualQty ?? 0);
      const reorder = Number(it.reorderLevel);
      if (onHand >= reorder) continue;
      const existing = await prisma.notification.findFirst({
        where: { event: "LOW_STOCK", entityId: it.id, read: false },
      });
      if (existing) continue;
      await notify({
        area: "stock",
        event: "LOW_STOCK",
        title: "Low stock",
        message: `${it.itemCode} — ${it.itemName} is at ${onHand} (reorder level ${reorder})`,
        severity: "WARNING",
        entityType: "Item",
        entityId: it.id,
        href: `/stock/items/${it.id}`,
      });
    }
  } catch {
    // never break the business flow for a notification
  }
}
