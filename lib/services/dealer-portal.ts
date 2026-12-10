import { prisma } from "@/lib/prisma";
import { createItemRequest } from "@/lib/services/item-requests";
import type { ItemRequest } from "@/features/item-requests/schema";

// A dealer raising demand from the portal supplies only WHAT and HOW MUCH — the
// head office decides sourcing at approval. We fill the rest server-side:
// channel = DEALER, the dealer's own warehouse as target, and a sensible default
// source warehouse (prefer Finished Goods, else any non-dealer store).
export type DealerRequestInput = {
  lines: { itemId: string; qty: number }[];
  priority?: "URGENT" | "HIGH" | "NORMAL" | "LOW";
  requiredBy?: string | null;
  purpose?: string;
  remarks?: string;
};

export async function createDealerRequest(
  dealerId: string,
  input: DealerRequestInput,
  requestedBy?: string | null,
): Promise<ItemRequest> {
  const lines = (input.lines ?? []).filter((l) => l.itemId && l.qty > 0);
  if (lines.length === 0) throw new Error("Add at least one item with a quantity");

  const warehouses = await prisma.warehouse.findMany({
    where: { disabled: false },
    select: { id: true, warehouseName: true, dealerId: true },
  });
  const target = warehouses.find((w) => w.dealerId === dealerId) ?? null;
  const source =
    warehouses.find((w) => !w.dealerId && /finish/i.test(w.warehouseName)) ??
    warehouses.find((w) => !w.dealerId) ??
    null;
  if (!source) throw new Error("No supplying warehouse is configured — contact Seeka Motors.");

  return createItemRequest(
    {
      channel: "DEALER",
      priority: input.priority ?? "NORMAL",
      requiredBy: input.requiredBy ?? null,
      sourceWarehouseId: source.id,
      targetWarehouseId: target?.id ?? null,
      dealerId,
      customerId: null,
      referenceNo: undefined,
      purpose: input.purpose?.trim() || undefined,
      remarks: input.remarks?.trim() || undefined,
      lines,
    },
    requestedBy,
  );
}
