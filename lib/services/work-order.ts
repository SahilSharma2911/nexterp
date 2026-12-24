import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { postStockLedger } from "@/lib/stock-ledger";
import { createReservation, assertAvailable, availableQty } from "@/lib/services/reservations";
import { emitEvent } from "@/lib/services/outbox";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  WorkOrderDetail,
  WorkOrderFormValues,
  WorkOrderListItem,
  WorkOrderStatus,
} from "@/features/work-order/schema";
import { nextStockEntryName } from "@/lib/stock-entry-name";

const SORTABLE = ["name", "qty", "producedQty", "createdAt"] as const;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

type Filters = { status?: string };

export type WorkOrderStats = {
  total: number;
  notStarted: number;
  inProcess: number;
  completed: number;
  producedQty: number;
  rejectedQty: number;
};

// Headline production KPIs across all work orders (list is paginated, so this
// aggregates separately).
export async function workOrderStats(): Promise<WorkOrderStats> {
  const [grp, agg] = await Promise.all([
    prisma.workOrder.groupBy({ by: ["status"], _count: true }),
    prisma.workOrder.aggregate({
      _count: true,
      _sum: { producedQty: true, rejectedQty: true },
    }),
  ]);
  const by = (s: string) => grp.find((g) => g.status === s)?._count ?? 0;
  return {
    total: agg._count,
    notStarted: by("NOT_STARTED"),
    inProcess: by("IN_PROCESS"),
    completed: by("COMPLETED"),
    producedQty: agg._sum.producedQty ?? 0,
    rejectedQty: agg._sum.rejectedQty ?? 0,
  };
}

export async function listWorkOrders(
  p: ListParams,
  filters: Filters = {},
): Promise<ListResponse<WorkOrderListItem>> {
  const where: Prisma.WorkOrderWhereInput = {
    ...(p.search ? { name: { contains: p.search, mode: "insensitive" } } : {}),
    ...(filters.status ? { status: filters.status as never } : {}),
  };
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });

  const [rows, total] = await Promise.all([
    prisma.workOrder.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        productionItem: { select: { itemCode: true, itemName: true } },
        bom: { select: { name: true } },
      },
    }),
    prisma.workOrder.count({ where }),
  ]);

  return {
    rows: rows.map((w) => ({
      id: w.id,
      name: w.name,
      itemCode: w.productionItem.itemCode,
      itemName: w.productionItem.itemName,
      bomName: w.bom.name,
      qty: w.qty,
      producedQty: w.producedQty,
      status: w.status as WorkOrderStatus,
    })),
    total,
    page: p.page,
    limit: p.limit,
  };
}

export async function getWorkOrder(id: string): Promise<WorkOrderDetail | null> {
  const w = await prisma.workOrder.findUnique({
    where: { id },
    include: {
      productionItem: { select: { itemCode: true, itemName: true, stockUom: true } },
      bom: { select: { name: true } },
      sourceWarehouse: { select: { warehouseName: true } },
      fgWarehouse: { select: { warehouseName: true } },
      items: {
        include: {
          item: { select: { itemCode: true, itemName: true } },
          warehouse: { select: { warehouseName: true } },
        },
      },
      stockEntries: {
        orderBy: { postingAt: "desc" },
        select: {
          id: true,
          name: true,
          status: true,
          purpose: true,
          postingAt: true,
          items: {
            select: {
              qty: true,
              isFinishedItem: true,
              item: { select: { itemCode: true, itemName: true } },
            },
          },
        },
      },
    },
  });
  if (!w) return null;

  // Current free stock of each component at its source warehouse, for the
  // shortage warning. available = on-hand − reserved − held.
  const binKeys = w.items
    .map((i) => ({
      itemId: i.itemId,
      warehouseId: i.warehouseId ?? w.sourceWarehouseId,
    }))
    .filter((k): k is { itemId: string; warehouseId: string } => !!k.warehouseId);
  const bins = binKeys.length
    ? await prisma.bin.findMany({
        where: {
          OR: binKeys.map((k) => ({
            itemId: k.itemId,
            warehouseId: k.warehouseId,
          })),
        },
        select: {
          itemId: true,
          warehouseId: true,
          actualQty: true,
          reservedQty: true,
          heldQty: true,
        },
      })
    : [];
  const availByKey = new Map(
    bins.map((b) => [
      `${b.itemId}:${b.warehouseId}`,
      Math.max(0, round6(b.actualQty - b.reservedQty - b.heldQty)),
    ]),
  );

  return {
    id: w.id,
    name: w.name,
    productionItemId: w.productionItemId,
    itemCode: w.productionItem.itemCode,
    itemName: w.productionItem.itemName,
    uom: w.productionItem.stockUom,
    bomId: w.bomId,
    bomName: w.bom.name,
    qty: w.qty,
    producedQty: w.producedQty,
    rejectedQty: w.rejectedQty,
    status: w.status as WorkOrderStatus,
    useMultiLevelBom: w.useMultiLevelBom,
    materialsReserved: w.materialsReserved,
    consumedValue: round2(w.consumedValue),
    receivedValue: round2(w.receivedValue),
    sourceWarehouseId: w.sourceWarehouseId,
    sourceWarehouse: w.sourceWarehouse?.warehouseName ?? null,
    fgWarehouseId: w.fgWarehouseId,
    fgWarehouse: w.fgWarehouse?.warehouseName ?? null,
    remarks: w.remarks,
    items: w.items.map((i) => ({
      id: i.id,
      itemId: i.itemId,
      itemCode: i.item.itemCode,
      itemName: i.item.itemName,
      requiredQty: i.requiredQty,
      issuedQty: i.issuedQty,
      consumedQty: i.consumedQty,
      returnedQty: i.returnedQty,
      scrapQty: i.scrapQty,
      // net installed minus planned (over/under consumption)
      variance: round6(i.consumedQty - i.requiredQty),
      reservedQty: i.reservedQty,
      rate: Number(i.rate),
      // Where this component is drawn from: its own BOM-line warehouse, else the
      // WO's fallback Source Warehouse.
      warehouseId: i.warehouseId ?? w.sourceWarehouseId,
      warehouse:
        i.warehouse?.warehouseName ?? w.sourceWarehouse?.warehouseName ?? null,
      // Free stock at its source warehouse (0 if the warehouse is unset).
      available:
        availByKey.get(
          `${i.itemId}:${i.warehouseId ?? w.sourceWarehouseId}`,
        ) ?? 0,
    })),
    stockEntries: w.stockEntries.map((se) => ({
      id: se.id,
      name: se.name,
      status: se.status,
      purpose: se.purpose as string,
      postingAt: se.postingAt.toISOString(),
      lines: se.items.map((it) => ({
        itemCode: it.item.itemCode,
        itemName: it.item.itemName,
        qty: it.qty,
        isFinished: it.isFinishedItem,
      })),
    })),
  };
}

export async function createWorkOrder(input: WorkOrderFormValues) {
  if (!input.bomId) throw new Error("Select a BOM");
  const qty = Number(input.qty);
  if (!(qty > 0)) throw new Error("Quantity to manufacture must be positive");

  const bom = await prisma.bom.findUnique({
    where: { id: input.bomId },
    include: { items: true, explosionItems: true },
  });
  if (!bom) throw new Error("BOM not found");
  if (bom.status !== "SUBMITTED" || !bom.isActive)
    throw new Error("Work Orders need an active, submitted BOM");

  const multiLevel = input.useMultiLevelBom ?? true;
  const source =
    multiLevel && bom.explosionItems.length ? bom.explosionItems : bom.items;
  // BoM component quantities are PER FINISHED UNIT, so producing `qty` units
  // needs component.qty × qty (the BoM's own `quantity` is just a display scale,
  // not the recipe base).
  const factor = qty;

  // A Work Order builds ONLY from its Production store (a WIP warehouse): every
  // component is consumed from there. Materials must first be granted to that
  // store (via an approved "For production" request) — the WO never pulls from
  // main inventory or the parts' own home warehouses.
  const productionStore = input.sourceWarehouseId || null;
  if (!productionStore)
    throw new Error("Select the production store this Work Order builds from");
  const required = source.map((i) => ({
    itemId: i.itemId,
    requiredQty: round6(i.qty * factor),
    rate: Number(i.rate),
    warehouseId: productionStore,
  }));

  const year = new Date().getFullYear();
  const count = await prisma.workOrder.count();
  const name = `WO-${year}-${String(count + 1).padStart(5, "0")}`;

  const wo = await prisma.workOrder.create({
    data: {
      name,
      productionItemId: bom.itemId,
      bomId: bom.id,
      qty,
      useMultiLevelBom: multiLevel,
      status: "NOT_STARTED",
      sourceWarehouseId: input.sourceWarehouseId || null,
      fgWarehouseId: input.fgWarehouseId || null,
      remarks: input.remarks?.trim() || null,
      items: { create: required },
    },
  });
  return { id: wo.id, name };
}

const EPS = 1e-6;

// Free up to `qty` of this WO's ACTIVE component reservations (oldest first) at
// the source warehouse, lowering Bin.reservedQty and WorkOrderItem.reservedQty
// by exactly what was released. Runs inside the caller's transaction so issue +
// release are atomic. Returns the amount actually released.
async function releaseWoReservation(
  tx: Prisma.TransactionClient,
  woName: string,
  woItemId: string,
  itemId: string,
  warehouseId: string,
  qty: number,
): Promise<number> {
  if (qty <= EPS) return 0;
  const holds = await tx.stockReservation.findMany({
    where: {
      itemId,
      warehouseId,
      status: "ACTIVE",
      referenceType: "Work Order",
      referenceNo: woName,
    },
    orderBy: { createdAt: "asc" },
  });
  let need = qty;
  let released = 0;
  for (const h of holds) {
    if (need <= EPS) break;
    const take = Math.min(h.qty, need);
    if (take >= h.qty - EPS) {
      await tx.stockReservation.update({
        where: { id: h.id },
        data: { status: "FULFILLED" },
      });
    } else {
      await tx.stockReservation.update({
        where: { id: h.id },
        data: { qty: round6(h.qty - take) },
      });
    }
    released = round6(released + take);
    need = round6(need - take);
  }
  if (released > EPS) {
    const bin = await tx.bin.findUnique({
      where: { itemId_warehouseId: { itemId, warehouseId } },
    });
    if (bin) {
      const newReserved = Math.max(0, round6(bin.reservedQty - released));
      await tx.bin.update({
        where: { id: bin.id },
        data: {
          reservedQty: newReserved,
          projectedQty: round6(
            bin.actualQty + bin.orderedQty + bin.plannedQty - newReserved,
          ),
        },
      });
    }
    await tx.workOrderItem.update({
      where: { id: woItemId },
      data: { reservedQty: { decrement: released } },
    });
  }
  return released;
}

// Phase B5 — RELEASE: soft-hold every component's outstanding requirement at the
// source warehouse so it can't be allocated elsewhere. Best-effort per line:
// reserves what's available and reports any shortfall rather than blocking.
export async function releaseWorkOrder(
  id: string,
): Promise<{
  reserved: number;
  shortages: { itemCode: string; needed: number; reserved: number }[];
}> {
  const wo = await prisma.workOrder.findUnique({
    where: { id },
    include: { items: { include: { item: { select: { itemCode: true } } } } },
  });
  if (!wo) throw new Error("Work Order not found");
  if (wo.status === "COMPLETED") throw new Error("Work Order is already completed");
  if (wo.status === "CANCELLED") throw new Error("Work Order is cancelled");
  let reservedCount = 0;
  const shortages: { itemCode: string; needed: number; reserved: number }[] = [];

  for (const it of wo.items) {
    const outstanding = round6(it.requiredQty - it.issuedQty - it.reservedQty);
    if (outstanding <= EPS) continue;
    const source = it.warehouseId ?? wo.sourceWarehouseId;
    if (!source)
      throw new Error(
        `No source warehouse for ${it.item.itemCode}. Set 'Issue from' on the BOM line, or a Default Warehouse on the item.`,
      );
    const { available } = await availableQty(it.itemId, source);
    const toReserve = round6(Math.min(outstanding, Math.max(0, available)));
    if (toReserve > EPS) {
      await createReservation({
        itemId: it.itemId,
        warehouseId: source,
        qty: toReserve,
        referenceType: "Work Order",
        referenceNo: wo.name,
        remarks: `Components for ${wo.name}`,
      });
      await prisma.workOrderItem.update({
        where: { id: it.id },
        data: { reservedQty: { increment: toReserve } },
      });
      reservedCount++;
    }
    if (toReserve < outstanding - EPS) {
      shortages.push({
        itemCode: it.item.itemCode,
        needed: outstanding,
        reserved: toReserve,
      });
    }
  }

  await prisma.workOrder.update({
    where: { id },
    data: {
      materialsReserved: true,
      status: wo.status === "NOT_STARTED" ? "IN_PROCESS" : wo.status,
    },
  });
  return { reserved: reservedCount, shortages };
}

// Phase B5 — ISSUE (Material Consumption): post a formal Material Issue voucher
// that frees the matching reservation, consumes component stock at moving-avg
// valuation, and accrues the consumed value as WIP on the Work Order. Without
// `lines`, issues every component's full outstanding requirement.
export async function issueWorkOrderMaterials(
  id: string,
  lines?: { itemId: string; qty: number }[],
) {
  const wo = await prisma.workOrder.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!wo) throw new Error("Work Order not found");
  if (wo.status === "COMPLETED") throw new Error("Work Order is already completed");
  if (wo.status === "CANCELLED") throw new Error("Work Order is cancelled");
  const byItem = new Map(wo.items.map((i) => [i.itemId, i]));
  const plan: { woItem: (typeof wo.items)[number]; qty: number }[] = [];
  if (lines && lines.length) {
    for (const l of lines) {
      const woItem = byItem.get(l.itemId);
      if (!woItem) throw new Error("Item is not a component of this Work Order");
      const qty = round6(Number(l.qty));
      if (qty <= 0) continue;
      const outstanding = round6(woItem.requiredQty - woItem.issuedQty);
      if (qty > outstanding + EPS)
        throw new Error(
          `Can't issue ${qty} of ${l.itemId}: only ${outstanding} outstanding`,
        );
      plan.push({ woItem, qty });
    }
  } else {
    for (const woItem of wo.items) {
      const qty = round6(woItem.requiredQty - woItem.issuedQty);
      if (qty > EPS) plan.push({ woItem, qty });
    }
  }
  if (!plan.length) throw new Error("Nothing left to issue");

  const postingAt = new Date();

  await prisma.$transaction(async (tx) => {
    const seName = await nextStockEntryName(tx, postingAt);
    const se = await tx.stockEntry.create({
      data: {
        name: seName,
        purpose: "MATERIAL_ISSUE",
        status: "SUBMITTED",
        submittedAt: postingAt,
        workOrderId: wo.id,
        fromWarehouseId: wo.sourceWarehouseId, // header default; lines carry the real source
      },
    });

    let issuedValue = 0;
    for (const { woItem, qty } of plan) {
      const source = woItem.warehouseId ?? wo.sourceWarehouseId;
      if (!source)
        throw new Error(
          `No source warehouse for this component. Set 'Issue from' on the BOM line, or a Default Warehouse on the item.`,
        );
      // Free our own hold first so the stock is available to issue.
      await releaseWoReservation(tx, wo.name, woItem.id, woItem.itemId, source, qty);
      await assertAvailable(tx, woItem.itemId, source, qty, "issue");
      const res = await postStockLedger(tx, {
        itemId: woItem.itemId,
        warehouseId: source,
        actualQty: -qty,
        voucherType: "Stock Entry",
        voucherNo: seName,
        postingAt,
      });
      const amt = Math.abs(res.stockValueDifference);
      issuedValue += amt;
      await tx.stockEntryDetail.create({
        data: {
          stockEntryId: se.id,
          itemId: woItem.itemId,
          sWarehouseId: source,
          qty,
          valuationRate: res.valuationRate,
          amount: round2(amt),
        },
      });
      await tx.workOrderItem.update({
        where: { id: woItem.id },
        data: { issuedQty: { increment: qty } },
      });
    }

    await tx.stockEntry.update({
      where: { id: se.id },
      data: {
        totalOutgoingValue: round2(issuedValue),
        totalIncomingValue: 0,
        valueDifference: round2(-issuedValue),
      },
    });
    await tx.workOrder.update({
      where: { id: wo.id },
      data: {
        consumedValue: { increment: round2(issuedValue) },
        status: wo.status === "NOT_STARTED" ? "IN_PROCESS" : wo.status,
      },
    });
  });
}

// Phase B5 — RECEIVE (FG Receipt): post a formal manufacture voucher that
// receives finished goods, valuing them from accrued WIP (consumedValue −
// receivedValue). The final receipt absorbs any residual WIP and releases any
// leftover component holds.
export async function receiveWorkOrderFG(
  id: string,
  receiveQty?: number,
  rejectedQty?: number,
) {
  const wo = await prisma.workOrder.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!wo) throw new Error("Work Order not found");
  if (wo.status === "COMPLETED") throw new Error("Work Order is already completed");
  if (wo.status === "CANCELLED") throw new Error("Work Order is cancelled");
  if (!wo.fgWarehouseId)
    throw new Error("Set the finished-goods warehouse on the Work Order first");

  const remaining = round6(wo.qty - wo.producedQty);
  // Quality inspection: `qty` passed QC (stocked as finished goods); `rejected`
  // failed and is scrapped — recorded for rejection analysis, never stocked.
  const qty = receiveQty != null ? round6(Number(receiveQty)) : remaining;
  const rejected = rejectedQty != null ? round6(Math.max(0, Number(rejectedQty))) : 0;
  if (qty < 0) throw new Error("Accepted qty can't be negative");
  if (qty <= EPS && rejected <= EPS) throw new Error("Nothing to receive or reject");
  if (qty > remaining + EPS) throw new Error(`Only ${remaining} left to receive`);

  const isFinal = qty > EPS && qty >= remaining - EPS;
  const wipValue = round2(wo.consumedValue - wo.receivedValue);
  // Standard material cost per FG unit — fallback when nothing is issued yet.
  const expectedUnit =
    wo.qty > 0
      ? round6(
          wo.items.reduce((s, i) => s + i.requiredQty * Number(i.rate), 0) /
            wo.qty,
        )
      : 0;

  let fgValue: number;
  if (isFinal) {
    // Absorb all remaining WIP; fall back to standard cost if nothing issued.
    fgValue = wipValue > EPS ? wipValue : round2(expectedUnit * qty);
  } else {
    // Standard costing: value at the BOM unit cost, capped by WIP on hand so we
    // never move out more value than has been issued. The final receipt trues up
    // any residual variance.
    fgValue = round2(Math.min(expectedUnit * qty, Math.max(0, wipValue)));
  }
  const fgRate = qty > 0 ? round6(fgValue / qty) : 0;
  const postingAt = new Date();

  await prisma.$transaction(async (tx) => {
   if (qty > EPS) {
    const seName = await nextStockEntryName(tx, postingAt);
    const se = await tx.stockEntry.create({
      data: {
        name: seName,
        purpose: "MANUFACTURE",
        status: "SUBMITTED",
        submittedAt: postingAt,
        workOrderId: wo.id,
        toWarehouseId: wo.fgWarehouseId,
      },
    });
    await postStockLedger(tx, {
      itemId: wo.productionItemId,
      warehouseId: wo.fgWarehouseId!,
      actualQty: qty,
      incomingRate: fgRate,
      voucherType: "Stock Entry",
      voucherNo: seName,
      postingAt,
    });
    await tx.stockEntryDetail.create({
      data: {
        stockEntryId: se.id,
        itemId: wo.productionItemId,
        tWarehouseId: wo.fgWarehouseId,
        qty,
        basicRate: fgRate,
        valuationRate: fgRate,
        amount: round2(fgValue),
        isFinishedItem: true,
      },
    });
    await tx.stockEntry.update({
      where: { id: se.id },
      data: {
        totalOutgoingValue: 0,
        totalIncomingValue: round2(fgValue),
        valueDifference: round2(fgValue),
      },
    });

    const newProduced = round6(wo.producedQty + qty);
    await tx.workOrder.update({
      where: { id: wo.id },
      data: {
        producedQty: newProduced,
        receivedValue: { increment: round2(fgValue) },
        status: isFinal ? "COMPLETED" : "IN_PROCESS",
        ...(isFinal ? { materialsReserved: false } : {}),
        ...(rejected > EPS ? { rejectedQty: { increment: rejected } } : {}),
      },
    });
    await emitEvent(tx, "FinishedGoodsReceived", {
      workOrderId: wo.id,
      name: wo.name,
      itemId: wo.productionItemId,
      qty,
      warehouseId: wo.fgWarehouseId,
      completed: isFinal,
    });

    // Consume the material that went into THIS batch of finished goods,
    // proportional to the BOM — so "unused" is correct even on a partial build
    // (MoM #7: plan 3, make 2 → only 2 batteries' worth is consumed, the 3rd
    // stays unused to return). Capped at what's actually issued-but-unused.
    for (const it of wo.items) {
      const perUnit = wo.qty > 0 ? it.requiredQty / wo.qty : 0;
      const available = Math.max(
        0,
        round6(it.issuedQty - it.consumedQty - it.returnedQty - it.scrapQty),
      );
      const toConsume = Math.min(round6(perUnit * qty), available);
      if (toConsume > EPS) {
        await tx.workOrderItem.update({
          where: { id: it.id },
          data: { consumedQty: { increment: toConsume } },
        });
      }
      // On completion, drop leftover component holds. Any still-unused material
      // is the user's to return/scrap — we no longer auto-consume it.
      const relWh = it.warehouseId ?? wo.sourceWarehouseId;
      if (isFinal && it.reservedQty > EPS && relWh) {
        await releaseWoReservation(
          tx,
          wo.name,
          it.id,
          it.itemId,
          relWh,
          it.reservedQty,
        );
      }
    }
   } else if (rejected > EPS) {
     // Inspection with no accepted units — just record the rejects.
     await tx.workOrder.update({
       where: { id: wo.id },
       data: { rejectedQty: { increment: rejected } },
     });
   }

    // Quality inspection failed units — scrapped, not stocked (rejection analysis).
    if (rejected > EPS) {
      await emitEvent(tx, "FinishedGoodsRejected", {
        workOrderId: wo.id,
        name: wo.name,
        itemId: wo.productionItemId,
        qty: rejected,
        warehouseId: wo.fgWarehouseId,
      });
    }
  });
}

export async function finishWorkOrder(
  id: string,
  finishQty?: number,
  rejectedQty?: number,
) {
  const wo = await prisma.workOrder.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!wo) throw new Error("Work Order not found");
  if (wo.status === "COMPLETED") throw new Error("Work Order is already completed");
  if (wo.status === "CANCELLED") throw new Error("Work Order is cancelled");
  if (!wo.fgWarehouseId)
    throw new Error("Set the finished-goods warehouse on the Work Order first");
  // Every component must resolve a source: its own BOM-line warehouse, else the
  // WO's fallback Source Warehouse.
  for (const it of wo.items) {
    if (!(it.warehouseId ?? wo.sourceWarehouseId))
      throw new Error(
        "A component has no source warehouse. Set 'Issue from' on the BOM line, or a Default Warehouse on the item.",
      );
  }

  // A unit is "attempted" whether it comes out good or scrapped, so both count
  // toward the order's completion — scrap the last unit and the WO is done.
  const remaining = round6(wo.qty - wo.producedQty - wo.rejectedQty);
  const produceQty = finishQty != null ? Number(finishQty) : remaining;
  // Damaged units made in this batch — recorded for the reject rate, not stocked.
  const rejected = rejectedQty != null ? round6(Math.max(0, Number(rejectedQty))) : 0;

  // Scrap-only: no good units, just log the damaged count. No materials are
  // consumed and nothing is stocked — it only moves the reject rate and counts
  // toward completion (so scrapping the final unit completes the work order).
  if (produceQty <= 1e-6) {
    if (rejected <= 1e-6) throw new Error("Enter how many were made or damaged");
    if (rejected > remaining + 1e-6)
      throw new Error(`Only ${remaining} left on this work order`);
    const isFinal = round6(wo.producedQty + wo.rejectedQty + rejected) >= wo.qty - 1e-6;
    await prisma.$transaction(async (tx) => {
      await tx.workOrder.update({
        where: { id: wo.id },
        data: {
          rejectedQty: { increment: rejected },
          status: isFinal ? "COMPLETED" : "IN_PROCESS",
          ...(isFinal ? { materialsReserved: false } : {}),
        },
      });
      // On completion, free any components still reserved for the un-made units.
      if (isFinal) {
        for (const it of wo.items) {
          const relWh = it.warehouseId ?? wo.sourceWarehouseId;
          if (it.reservedQty > 1e-6 && relWh)
            await releaseWoReservation(tx, wo.name, it.id, it.itemId, relWh, it.reservedQty);
        }
      }
    });
    return;
  }

  if (produceQty > remaining + 1e-6)
    throw new Error(`Only ${remaining} left to produce`);

  const ratio = produceQty / wo.qty;
  const postingAt = new Date();

  await prisma.$transaction(async (tx) => {
    const seName = await nextStockEntryName(tx, postingAt);
    const se = await tx.stockEntry.create({
      data: {
        name: seName,
        purpose: "MANUFACTURE",
        status: "SUBMITTED",
        submittedAt: postingAt,
        workOrderId: wo.id,
        fromWarehouseId: wo.sourceWarehouseId, // header default; lines carry the real source
        toWarehouseId: wo.fgWarehouseId,
      },
    });

    let consumedValue = 0;
    for (const it of wo.items) {
      // Cap at what's still outstanding so this can't double-consume what a
      // prior Material Issue already booked.
      const consume = round6(
        Math.min(it.requiredQty * ratio, it.requiredQty - it.issuedQty),
      );
      if (consume <= 0) continue;
      const source = it.warehouseId ?? wo.sourceWarehouseId!;
      // Free our own hold first so the stock is available to consume.
      await releaseWoReservation(
        tx,
        wo.name,
        it.id,
        it.itemId,
        source,
        consume,
      );
      const res = await postStockLedger(tx, {
        itemId: it.itemId,
        warehouseId: source,
        actualQty: -consume,
        voucherType: "Stock Entry",
        voucherNo: seName,
        postingAt,
      });
      consumedValue += Math.abs(res.stockValueDifference);
      await tx.stockEntryDetail.create({
        data: {
          stockEntryId: se.id,
          itemId: it.itemId,
          sWarehouseId: source,
          qty: consume,
          valuationRate: res.valuationRate,
          amount: round2(Math.abs(res.stockValueDifference)),
        },
      });
      // backflush moves stock from stores (issue) and uses it (consume) at once
      await tx.workOrderItem.update({
        where: { id: it.id },
        data: {
          issuedQty: { increment: consume },
          consumedQty: { increment: consume },
        },
      });
    }

    const newProduced = round6(wo.producedQty + produceQty);
    // Good + rejected both count toward the order qty.
    const isFinal =
      round6(newProduced + wo.rejectedQty + rejected) >= wo.qty - 1e-6;
    // FG absorbs the WIP available (this batch + any previously-issued, unabsorbed
    // value). Pure backflush → wipAvail == consumedValue (unchanged behaviour).
    const wipAvail = round2(
      wo.consumedValue + consumedValue - wo.receivedValue,
    );
    const fgValue =
      isFinal && wipAvail > EPS
        ? wipAvail
        : consumedValue > EPS
          ? round2(consumedValue)
          : wipAvail;
    const fgRate = produceQty > 0 ? round6(fgValue / produceQty) : 0;
    await postStockLedger(tx, {
      itemId: wo.productionItemId,
      warehouseId: wo.fgWarehouseId!,
      actualQty: produceQty,
      incomingRate: fgRate,
      voucherType: "Stock Entry",
      voucherNo: seName,
      postingAt,
    });
    await tx.stockEntryDetail.create({
      data: {
        stockEntryId: se.id,
        itemId: wo.productionItemId,
        tWarehouseId: wo.fgWarehouseId,
        qty: produceQty,
        basicRate: fgRate,
        valuationRate: fgRate,
        amount: round2(fgValue),
        isFinishedItem: true,
      },
    });
    await tx.stockEntry.update({
      where: { id: se.id },
      data: {
        totalOutgoingValue: round2(consumedValue),
        totalIncomingValue: round2(fgValue),
        valueDifference: round2(fgValue - consumedValue),
      },
    });

    await tx.workOrder.update({
      where: { id: wo.id },
      data: {
        producedQty: newProduced,
        consumedValue: { increment: round2(consumedValue) },
        receivedValue: { increment: round2(fgValue) },
        status: isFinal ? "COMPLETED" : "IN_PROCESS",
        ...(isFinal ? { materialsReserved: false } : {}),
        ...(rejected > EPS ? { rejectedQty: { increment: rejected } } : {}),
      },
    });

    if (isFinal) {
      for (const it of wo.items) {
        const relWh = it.warehouseId ?? wo.sourceWarehouseId;
        if (it.reservedQty > EPS && relWh) {
          await releaseWoReservation(
            tx,
            wo.name,
            it.id,
            it.itemId,
            relWh,
            it.reservedQty,
          );
        }
      }
    }
  });
}

export async function cancelWorkOrder(id: string) {
  const wo = await prisma.workOrder.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!wo) throw new Error("Work Order not found");
  if (wo.producedQty > 0)
    throw new Error(
      "Can't cancel — units already produced. Reverse the stock entries first.",
    );
  if (wo.status === "CANCELLED") throw new Error("Already cancelled");
  await prisma.$transaction(async (tx) => {
    // Free any component holds before cancelling (at each line's own warehouse).
    for (const it of wo.items) {
      const relWh = it.warehouseId ?? wo.sourceWarehouseId;
      if (it.reservedQty > EPS && relWh) {
        await releaseWoReservation(
          tx,
          wo.name,
          it.id,
          it.itemId,
          relWh,
          it.reservedQty,
        );
      }
    }
    await tx.workOrder.update({
      where: { id },
      data: { status: "CANCELLED", materialsReserved: false },
    });
  });
}

type MatLine = { itemId: string; qty: number };

async function loadActiveWo(id: string) {
  const wo = await prisma.workOrder.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!wo) throw new Error("Work Order not found");
  if (wo.status === "CANCELLED") throw new Error("Work Order is cancelled");
  return wo;
}

// Confirm actual consumption of material already issued to WIP. No stock moves
// (the stock left stores at issue); this just records what was really used.
export async function consumeWorkOrderMaterials(id: string, lines: MatLine[]) {
  const wo = await loadActiveWo(id);
  const byItem = new Map(wo.items.map((i) => [i.itemId, i]));
  const plan: { it: (typeof wo.items)[number]; qty: number }[] = [];
  for (const l of lines) {
    const it = byItem.get(l.itemId);
    if (!it) throw new Error("Item is not a component of this Work Order");
    const qty = round6(Number(l.qty));
    if (qty <= 0) continue;
    const usable = round6(
      it.issuedQty - it.consumedQty - it.returnedQty - it.scrapQty,
    );
    if (qty > usable + EPS)
      throw new Error(
        `Can't consume ${qty}: only ${usable} issued-but-unused for this item`,
      );
    plan.push({ it, qty });
  }
  if (!plan.length) throw new Error("Nothing to consume");
  await prisma.$transaction(async (tx) => {
    for (const { it, qty } of plan)
      await tx.workOrderItem.update({
        where: { id: it.id },
        data: { consumedQty: { increment: qty } },
      });
  });
  return { ok: true };
}

// Return unused issued material to the source warehouse (posts it back into
// stores and takes its value out of WIP).
export async function returnWorkOrderMaterials(id: string, lines: MatLine[]) {
  const wo = await loadActiveWo(id);
  const byItem = new Map(wo.items.map((i) => [i.itemId, i]));
  const plan: { it: (typeof wo.items)[number]; qty: number }[] = [];
  for (const l of lines) {
    const it = byItem.get(l.itemId);
    if (!it) throw new Error("Item is not a component of this Work Order");
    const qty = round6(Number(l.qty));
    if (qty <= 0) continue;
    if (!(it.warehouseId ?? wo.sourceWarehouseId))
      throw new Error("No source warehouse for this component to return to");
    const returnable = round6(
      it.issuedQty - it.consumedQty - it.returnedQty - it.scrapQty,
    );
    if (qty > returnable + EPS)
      throw new Error(
        `Can't return ${qty}: only ${returnable} unused issued material for this item`,
      );
    plan.push({ it, qty });
  }
  if (!plan.length) throw new Error("Nothing to return");

  // Value the return at the component's rate; if the BOM rate is 0/missing,
  // fall back to the item's current cost so stock value isn't wiped out (Bug 2).
  const valById = new Map(
    (
      await prisma.item.findMany({
        where: { id: { in: plan.map((p) => p.it.itemId) } },
        select: { id: true, valuationRate: true },
      })
    ).map((i) => [i.id, Number(i.valuationRate)]),
  );

  const postingAt = new Date();
  await prisma.$transaction(async (tx) => {
    const seName = await nextStockEntryName(tx, postingAt);
    const se = await tx.stockEntry.create({
      data: {
        name: seName,
        purpose: "MATERIAL_RECEIPT",
        status: "SUBMITTED",
        submittedAt: postingAt,
        workOrderId: wo.id,
        toWarehouseId: wo.sourceWarehouseId, // header default; lines carry the real destination
      },
    });
    let returnedValue = 0;
    for (const { it, qty } of plan) {
      const source = it.warehouseId ?? wo.sourceWarehouseId!;
      const rate = Number(it.rate) || valById.get(it.itemId) || 0;
      const res = await postStockLedger(tx, {
        itemId: it.itemId,
        warehouseId: source,
        actualQty: qty,
        incomingRate: rate,
        voucherType: "Stock Entry",
        voucherNo: seName,
        postingAt,
      });
      const amt = Math.abs(res.stockValueDifference);
      returnedValue += amt;
      await tx.stockEntryDetail.create({
        data: {
          stockEntryId: se.id,
          itemId: it.itemId,
          tWarehouseId: source,
          qty,
          valuationRate: res.valuationRate,
          amount: round2(amt),
        },
      });
      await tx.workOrderItem.update({
        where: { id: it.id },
        data: { returnedQty: { increment: qty } },
      });
    }
    await tx.stockEntry.update({
      where: { id: se.id },
      data: {
        totalIncomingValue: round2(returnedValue),
        valueDifference: round2(returnedValue),
      },
    });
    // take the returned material's value back out of WIP
    await tx.workOrder.update({
      where: { id: wo.id },
      data: { consumedValue: { decrement: round2(returnedValue) } },
    });
  });
  return { ok: true };
}

// Record issued material scrapped/lost (quantity + optional reason). The value
// stays absorbed by the finished-goods cost / variance.
export async function scrapWorkOrderMaterials(id: string, lines: MatLine[]) {
  const wo = await loadActiveWo(id);
  const byItem = new Map(wo.items.map((i) => [i.itemId, i]));
  const plan: { it: (typeof wo.items)[number]; qty: number }[] = [];
  for (const l of lines) {
    const it = byItem.get(l.itemId);
    if (!it) throw new Error("Item is not a component of this Work Order");
    const qty = round6(Number(l.qty));
    if (qty <= 0) continue;
    const scrappable = round6(
      it.issuedQty - it.consumedQty - it.returnedQty - it.scrapQty,
    );
    if (qty > scrappable + EPS)
      throw new Error(
        `Can't scrap ${qty}: only ${scrappable} unused issued material for this item`,
      );
    plan.push({ it, qty });
  }
  if (!plan.length) throw new Error("Nothing to scrap");
  await prisma.$transaction(async (tx) => {
    for (const { it, qty } of plan)
      await tx.workOrderItem.update({
        where: { id: it.id },
        data: { scrapQty: { increment: qty } },
      });
  });
  return { ok: true };
}
