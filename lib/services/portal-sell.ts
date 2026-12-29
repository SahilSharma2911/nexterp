import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { postStockLedger } from "@/lib/stock-ledger";
import { postGL, getAccountId } from "@/lib/gl";
import { notify } from "@/lib/services/notifications";

const round2 = (n: number) => Math.round(n * 100) / 100;

// Prefer a dedicated sales income account, falling back to the generic "Sales".
async function incomeAccountId(
  tx: Prisma.TransactionClient,
  preferred: string,
): Promise<string> {
  const a =
    (await tx.account.findFirst({ where: { accountName: preferred } })) ??
    (await tx.account.findFirst({ where: { accountName: "Sales" } }));
  if (!a)
    throw new Error(`No "${preferred}" or "Sales" account — seed the chart of accounts first`);
  return a.id;
}

export type PartSaleInput = {
  customerId?: string | null;
  customerName: string;
  qty: number;
  unitPrice: number;
};

// Dealer-portal counter sale of a spare part / accessory to an end customer.
// Mirrors a vehicle delivery's stock + revenue posting, but for a quantity-based
// part: issues the qty out of the dealer's own warehouse(s) and books the sale.
// Finished goods (vehicles) are sold through the delivery flow, not here.
export async function portalSellPart(
  dealerId: string,
  itemId: string,
  input: PartSaleInput,
  by?: string | null,
): Promise<void> {
  const qty = Number(input.qty);
  const unitPrice = Number(input.unitPrice);
  const customerName = input.customerName.trim();
  if (!(qty > 0)) throw new Error("Enter a quantity greater than zero.");
  if (!(unitPrice >= 0)) throw new Error("Unit price can't be negative.");
  if (!customerName) throw new Error("Pick or add a customer.");

  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: { itemName: true, itemCode: true, operationalType: true, stockUom: true },
  });
  if (!item) throw new Error("Item not found.");
  if (item.operationalType === "FINISHED_GOOD")
    throw new Error("Vehicles are sold through the delivery flow, not here.");

  // The dealer's own warehouses, and what's actually sellable in each (physical
  // minus reserved / held — stock promised or in transit can't be sold).
  const whs = await prisma.warehouse.findMany({
    where: { dealerId },
    select: { id: true },
  });
  if (whs.length === 0) throw new Error("Your dealership has no warehouse set up.");
  const whIds = whs.map((w) => w.id);
  const bins = await prisma.bin.findMany({
    where: { warehouseId: { in: whIds }, itemId },
    select: { warehouseId: true, actualQty: true, reservedQty: true, heldQty: true },
  });
  const availByWh = bins
    .map((b) => ({
      warehouseId: b.warehouseId,
      available: Math.max(0, b.actualQty - b.reservedQty - b.heldQty),
    }))
    .filter((b) => b.available > 0)
    .sort((a, b) => b.available - a.available);
  const totalAvail = availByWh.reduce((s, b) => s + b.available, 0);
  if (totalAvail < qty)
    throw new Error(
      `You only have ${totalAvail} ${item.stockUom} of ${item.itemName} available — can't sell ${qty}.`,
    );

  const amount = round2(qty * unitPrice);
  const voucherNo = `${item.itemCode} · ${customerName}`;
  const postingAt = new Date();

  await prisma.$transaction(async (tx) => {
    // The sale record — source of truth for the dealer's account statement.
    await tx.dealerSale.create({
      data: {
        dealerId,
        itemId,
        customerId: input.customerId || null,
        customerName,
        qty,
        unitPrice,
        amount,
        soldBy: by ?? null,
        soldAt: postingAt,
      },
    });

    // Issue the sold qty out of the dealer's warehouses, largest holding first.
    let remaining = qty;
    for (const b of availByWh) {
      if (remaining <= 0) break;
      const take = Math.min(b.available, remaining);
      await postStockLedger(tx, {
        itemId,
        warehouseId: b.warehouseId,
        actualQty: -take,
        voucherType: "Counter Sale",
        voucherNo,
        postingAt,
      });
      remaining -= take;
    }

    // Book the revenue: Debtors Dr / Spare Part & Accessory Sales Cr. Internal
    // to Seeka's books — never surfaced to the dealer / distributor.
    if (amount > 0) {
      const debtors = await getAccountId(tx, "Debtors");
      await postGL(tx, {
        lines: [
          { accountId: debtors, debit: amount },
          { accountId: await incomeAccountId(tx, "Accessory Sales"), credit: amount },
        ],
        voucherType: "Counter Sale",
        voucherNo,
        postingAt,
        againstParty: customerName,
      });
    }
  });

  // Let the Seeka stock team know (area broadcast, like other dealer milestones).
  await notify({
    area: "stock",
    event: "DEALER_PART_SALE",
    title: "Part / accessory sold",
    message: `A dealer sold ${qty} × ${item.itemName} to ${customerName}.`,
    severity: "INFO",
    entityType: "Item",
    entityId: itemId,
    href: `/stock/items/${itemId}`,
  });
}
