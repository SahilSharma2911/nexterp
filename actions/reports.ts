"use server";

import { prisma } from "@/lib/prisma";
import { getStockAgeing } from "@/lib/services/stock-reports";
import { voucherHrefs } from "@/lib/voucher-links";
import { classifyWarehouse } from "@/features/warehouses/schema";

export async function getStockLedger(filter?: { itemId?: string; warehouseId?: string }) {
  const rows = await prisma.stockLedgerEntry.findMany({
    where: {
      itemId: filter?.itemId || undefined,
      warehouseId: filter?.warehouseId || undefined,
    },
    include: {
      item: { select: { itemCode: true, itemName: true } },
      warehouse: { select: { warehouseName: true } },
    },
    orderBy: [{ postingAt: "desc" }, { createdAt: "desc" }],
    take: 500,
  });

  const href = await voucherHrefs(rows);

  return rows.map((r) => ({
    id: r.id,
    postingAt: r.postingAt.toISOString(),
    itemId: r.itemId,
    itemCode: r.item.itemCode,
    itemName: r.item.itemName,
    warehouseId: r.warehouseId,
    warehouse: r.warehouse.warehouseName,
    voucherType: r.voucherType,
    voucherNo: r.voucherNo,
    voucherHref: href.get(`${r.voucherType}|${r.voucherNo}`) ?? null,
    actualQty: r.actualQty,
    qtyAfterTransaction: r.qtyAfterTransaction,
    valuationRate: Number(r.valuationRate),
    stockValue: Number(r.stockValue),
    isCancelled: r.isCancelled,
  }));
}

export async function getStockBalance() {
  // Balance = on-hand qty/value per Bin, plus FIFO ageing folded in (so this is
  // the single "what do I have / what's it worth / how old is it" report).
  const [rows, ageing] = await Promise.all([
    prisma.bin.findMany({
      include: {
        item: { select: { itemCode: true, itemName: true, stockUom: true } },
        warehouse: {
          select: {
            warehouseName: true,
            warehouseType: true,
            dealerId: true,
            departments: { select: { name: true }, take: 1 },
          },
        },
      },
      orderBy: [
        { item: { itemCode: "asc" } },
        { warehouse: { warehouseName: "asc" } },
      ],
    }),
    getStockAgeing(),
  ]);

  const ageByPair = new Map(
    ageing.map((a) => [`${a.itemId}:${a.warehouseId}`, a]),
  );

  return rows.map((r) => {
    const age = ageByPair.get(`${r.itemId}:${r.warehouseId}`);
    return {
      id: r.id,
      itemId: r.itemId,
      itemCode: r.item.itemCode,
      itemName: r.item.itemName,
      uom: r.item.stockUom,
      warehouseId: r.warehouseId,
      warehouse: r.warehouse.warehouseName,
      warehouseClass: classifyWarehouse(r.warehouse.warehouseType, r.warehouse.dealerId),
      departmentName: r.warehouse.departments[0]?.name ?? null,
      actualQty: r.actualQty,
      reservedQty: r.reservedQty,
      heldQty: r.heldQty,
      // Available excludes BOTH reserved (committed to orders/production) and
      // held (QI / blocked / damaged / scrap) — matches item-stock, the
      // inventory panel and the reservation engine so figures agree everywhere.
      availableQty: r.actualQty - r.reservedQty - r.heldQty,
      orderedQty: r.orderedQty,
      projectedQty: r.projectedQty,
      valuationRate: Number(r.valuationRate),
      stockValue: Number(r.stockValue),
      // null for bins with no on-hand stock (nothing to age).
      ageDays: age?.ageDays ?? null,
      bucket: age?.bucket ?? null,
      lastReceiptAt: age?.lastReceiptAt ?? null,
    };
  });
}
