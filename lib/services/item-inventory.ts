import { prisma } from "@/lib/prisma";
import {
  classifyMovement,
  isDealerCustomer,
  MOVEMENT_LABELS,
  totalMovements,
  type MovementCategory,
  type MovementTotals,
} from "@/lib/item-movement";
import { voucherHrefs } from "@/lib/voucher-links";
import { classifyWarehouse } from "@/features/warehouses/schema";

// The item's single source of quantity truth (client's "Item Quantity &
// Inventory Management" requirement): the Item master only defines the
// product; every quantity below is derived from posted business transactions
// (stock ledger) and live balances (bins), never typed in by hand.

export type ItemInventorySummary = {
  // live position
  physical: number; // grand total on hand, all warehouses (incl. dealers) — not shown
  reserved: number; // reserved within ordinary stock warehouses
  held: number; // held (QI / blocked) within ordinary stock warehouses
  available: number; // inStock − reserved − held: the stock team's sellable stock
  pendingPurchase: number; // ordered from suppliers, not yet received
  projected: number; // available + pending purchase
  atCentral: number; // total company on-hand (manufacturing + inStock)
  manufacturing: number; // in production departments' stores (WIP) — theirs to build with
  inStock: number; // in ordinary company stock warehouses (the sellable pool)
  atDealers: number; // physically in dealer warehouses (out of company stock)
  byDepartment: { name: string; qty: number }[]; // manufacturing split by team
  stockValue: number;
  warehouseCount: number;
  // purchasing
  totalOrdered: number; // on submitted purchase orders
  // lifetime flows from the ledger
  flows: MovementTotals;
  // active reservations by what they are held for
  reservedFor: { purpose: string; qty: number }[];
};

type LedgerLine = {
  id: string;
  postingAt: Date;
  voucherType: string;
  voucherNo: string;
  actualQty: number;
  qtyAfterTransaction: number;
  valuationRate: unknown;
  warehouseId: string;
  warehouse: { warehouseName: string; dealerId: string | null };
};

// Attach a business category to each ledger line (one query per voucher type).
async function categorise(lines: LedgerLine[]) {
  const seNames = new Set<string>();
  const dnNames = new Set<string>();
  for (const l of lines) {
    if (l.voucherType === "Stock Entry") seNames.add(l.voucherNo);
    else if (l.voucherType === "Delivery Note") dnNames.add(l.voucherNo);
  }
  const [ses, dns] = await Promise.all([
    seNames.size
      ? prisma.stockEntry.findMany({
          where: { name: { in: [...seNames] } },
          select: { name: true, purpose: true, workOrderId: true, receiptType: true },
        })
      : [],
    dnNames.size
      ? prisma.deliveryNote.findMany({
          where: { name: { in: [...dnNames] } },
          select: {
            name: true,
            customer: {
              select: { customerName: true, classification: true, dealerId: true },
            },
          },
        })
      : [],
  ]);
  const seBy = new Map(ses.map((s) => [s.name, s]));
  const dnBy = new Map(dns.map((d) => [d.name, d]));

  return lines.map((l) => {
    const se = l.voucherType === "Stock Entry" ? seBy.get(l.voucherNo) : undefined;
    const dn = l.voucherType === "Delivery Note" ? dnBy.get(l.voucherNo) : undefined;
    const category = classifyMovement({
      voucherType: l.voucherType,
      actualQty: l.actualQty,
      dealerWarehouse: !!l.warehouse.dealerId,
      stockEntryPurpose: se?.purpose ?? null,
      receiptType: se?.receiptType ?? null,
      workOrder: !!se?.workOrderId,
      dealerCustomer: dn ? isDealerCustomer(dn.customer) : false,
    });
    return { line: l, category, party: dn?.customer.customerName ?? null };
  });
}

export async function getItemInventorySummary(
  itemId: string,
): Promise<ItemInventorySummary> {
  const [bins, ledger, poLines, reservations] = await Promise.all([
    prisma.bin.findMany({
      where: { itemId },
      include: {
        warehouse: {
          select: {
            dealerId: true,
            warehouseType: true,
            warehouseName: true,
            departments: { select: { name: true }, take: 1 },
          },
        },
      },
    }),
    prisma.stockLedgerEntry.findMany({
      where: { itemId, isCancelled: false },
      select: {
        id: true,
        postingAt: true,
        voucherType: true,
        voucherNo: true,
        actualQty: true,
        qtyAfterTransaction: true,
        valuationRate: true,
        warehouseId: true,
        warehouse: { select: { warehouseName: true, dealerId: true } },
      },
    }),
    prisma.purchaseOrderItem.aggregate({
      where: {
        itemId,
        purchaseOrder: { status: { in: ["TO_FULFILL", "COMPLETED"] } },
      },
      _sum: { qty: true },
    }),
    prisma.stockReservation.groupBy({
      by: ["referenceType"],
      where: { itemId, status: "ACTIVE" },
      _sum: { qty: true },
    }),
  ]);

  // Everything shown as a headline figure is COMPANY stock — dealer-held stock
  // (allocated out) is tracked apart as atDealers, never in the on-hand /
  // available / reserved totals. So "available" can never exceed "in stock".
  let physical = 0, // grand total across all warehouses (incl. dealers)
    reserved = 0,
    held = 0,
    pendingPurchase = 0,
    atDealers = 0,
    manufacturing = 0,
    inStock = 0,
    stockValue = 0;
  // Manufacturing on-hand split by the production department that holds it.
  const byDept = new Map<string, number>();
  for (const b of bins) {
    physical += b.actualQty;
    pendingPurchase += b.orderedQty; // incoming lands in company stock
    const cls = classifyWarehouse(b.warehouse.warehouseType, b.warehouse.dealerId);
    if (cls === "dealer") {
      atDealers += b.actualQty;
      continue; // out with the dealer — not part of any company figure
    }
    stockValue += Number(b.stockValue);
    if (cls === "manufacturing") {
      // In a production team's store — it's theirs to build with, not the
      // stock team's to sell. Counts as on-hand, but NOT as available.
      manufacturing += b.actualQty;
      const name = b.warehouse.departments[0]?.name ?? b.warehouse.warehouseName;
      if (b.actualQty !== 0) byDept.set(name, (byDept.get(name) ?? 0) + b.actualQty);
    } else {
      // Ordinary stock the stock team manages — only this is sellable.
      inStock += b.actualQty;
      reserved += b.reservedQty;
      held += b.heldQty;
    }
  }
  const atCentral = manufacturing + inStock; // total company on-hand
  // Available = only the stock team's sellable stock, minus what's reserved /
  // held there. Stock sitting in manufacturing stores (or out at dealers) is
  // deliberately excluded — it's no longer the stock team's to allocate.
  const available = Math.max(0, inStock - reserved - held);
  const categorised = await categorise(ledger);

  return {
    physical,
    reserved,
    held,
    available,
    pendingPurchase,
    projected: available + pendingPurchase,
    atCentral,
    manufacturing,
    inStock,
    atDealers,
    byDepartment: [...byDept.entries()]
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty),
    stockValue,
    warehouseCount: bins.filter((b) => b.actualQty !== 0).length,
    totalOrdered: poLines._sum.qty ?? 0,
    flows: totalMovements(
      categorised.map((c) => ({ category: c.category, actualQty: c.line.actualQty })),
    ),
    reservedFor: reservations
      .map((r) => ({
        purpose: r.referenceType?.trim() || "Manual",
        qty: r._sum.qty ?? 0,
      }))
      .filter((r) => r.qty > 0)
      .sort((a, b) => b.qty - a.qty),
  };
}

export type ItemMovementRow = {
  id: string;
  postingAt: string;
  category: MovementCategory;
  categoryLabel: string;
  voucherType: string;
  voucherNo: string;
  voucherHref: string | null;
  party: string | null;
  warehouseId: string;
  warehouse: string;
  qty: number; // signed: + in, − out
  balanceAfter: number; // in that warehouse
  valuationRate: number;
};

// Every posted movement of one item, newest first — the item's stock history.
export async function getItemMovements(
  itemId: string,
  page = 1,
  limit = 25,
): Promise<{ rows: ItemMovementRow[]; total: number; page: number; limit: number }> {
  const where = { itemId, isCancelled: false };
  const [lines, total] = await Promise.all([
    prisma.stockLedgerEntry.findMany({
      where,
      orderBy: [{ postingAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        postingAt: true,
        voucherType: true,
        voucherNo: true,
        actualQty: true,
        qtyAfterTransaction: true,
        valuationRate: true,
        warehouseId: true,
        warehouse: { select: { warehouseName: true, dealerId: true } },
      },
    }),
    prisma.stockLedgerEntry.count({ where }),
  ]);
  const [categorised, hrefs] = await Promise.all([
    categorise(lines),
    voucherHrefs(lines),
  ]);
  return {
    rows: categorised.map(({ line: l, category, party }) => ({
      id: l.id,
      postingAt: l.postingAt.toISOString(),
      category,
      categoryLabel: MOVEMENT_LABELS[category],
      voucherType: l.voucherType,
      voucherNo: l.voucherNo,
      voucherHref: hrefs.get(`${l.voucherType}|${l.voucherNo}`) ?? null,
      party,
      warehouseId: l.warehouseId,
      warehouse: l.warehouse.warehouseName,
      qty: l.actualQty,
      balanceAfter: l.qtyAfterTransaction,
      valuationRate: Number(l.valuationRate),
    })),
    total,
    page,
    limit,
  };
}
