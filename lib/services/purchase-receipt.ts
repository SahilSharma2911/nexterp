import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { postStockLedger } from "@/lib/stock-ledger";
import { ensureBatch } from "@/lib/batch-stock";
import {
  parseSerials,
  receiveSerials,
  removeReceivedSerials,
} from "@/lib/serial-stock";
import { nextSerialNos } from "@/lib/services/serials";
import { notify } from "@/lib/services/notifications";
import { adjustBinReservation } from "@/lib/bin";
import { assertAvailable } from "@/lib/services/reservations";
import {
  assertItemsPurchasable,
  assertSupplierActive,
} from "@/lib/services/party-guards";
import { stockFactor } from "@/lib/services/uom";
import { emitEvent } from "@/lib/services/outbox";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  PurchaseReceiptDetail,
  PurchaseReceiptFormValues,
  PurchaseReceiptListItem,
} from "@/features/purchase-receipt/schema";

const VT = "Purchase Receipt";
const SORTABLE = ["name", "postingAt", "totalQty", "totalAmount", "createdAt"] as const;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

// ---- Goods Receiving & Inventory Control dashboard (PR page) ----

export type ReceiptOverview = {
  receivedValue: number;
  receiptCount: number;
  draftCount: number;
  acceptedQty: number;
  rejectedQty: number;
  quarantineQty: number;
  damagedQty: number;
  rejectionRate: number | null;
  traceabilityPct: number | null; // batch/serial captured on tracked items
};

export type ReceiptSupplierRow = {
  id: string;
  name: string;
  receipts: number;
  accepted: number;
  rejected: number;
  quarantine: number;
  rejectionRate: number | null;
  shortQty: number; // ordered − received on open POs (incomplete deliveries)
};

export type ReceiptWarehouseRow = {
  id: string;
  name: string;
  value: number;
  acceptedQty: number;
};

export async function getReceiptOverview(): Promise<ReceiptOverview> {
  const [submitted, draftCount] = await Promise.all([
    prisma.purchaseReceipt.findMany({
      where: { status: "SUBMITTED" },
      select: {
        totalAmount: true,
        items: {
          select: {
            qty: true,
            rejectedQty: true,
            quarantineQty: true,
            damagedQty: true,
            batchNo: true,
            serials: true,
            item: { select: { hasBatchNo: true, hasSerialNo: true } },
          },
        },
      },
    }),
    prisma.purchaseReceipt.count({ where: { status: "DRAFT" } }),
  ]);

  let receivedValue = 0,
    accepted = 0,
    rejected = 0,
    quarantine = 0,
    damaged = 0,
    tracked = 0,
    traceable = 0;
  for (const r of submitted) {
    receivedValue += Number(r.totalAmount);
    for (const it of r.items) {
      accepted += it.qty;
      rejected += it.rejectedQty;
      quarantine += it.quarantineQty;
      damaged += it.damagedQty;
      const b = it.item.hasBatchNo;
      const s = it.item.hasSerialNo;
      if (b || s) {
        tracked += 1;
        const ok = (!b || !!it.batchNo?.trim()) && (!s || !!it.serials?.trim());
        if (ok) traceable += 1;
      }
    }
  }
  const inspected = accepted + rejected;
  return {
    receivedValue: round2(receivedValue),
    receiptCount: submitted.length,
    draftCount,
    acceptedQty: round2(accepted),
    rejectedQty: round2(rejected),
    quarantineQty: round2(quarantine),
    damagedQty: round2(damaged),
    rejectionRate: inspected > 0 ? Math.round((rejected / inspected) * 100) : null,
    traceabilityPct: tracked > 0 ? Math.round((traceable / tracked) * 100) : null,
  };
}

export async function getReceiptBreakdowns(): Promise<{
  bySupplier: ReceiptSupplierRow[];
  byWarehouse: ReceiptWarehouseRow[];
}> {
  const [receipts, openPos] = await Promise.all([
    prisma.purchaseReceipt.findMany({
      where: { status: "SUBMITTED" },
      select: {
        supplierId: true,
        supplier: { select: { supplierName: true } },
        warehouseId: true,
        warehouse: { select: { warehouseName: true } },
        totalAmount: true,
        items: { select: { qty: true, rejectedQty: true, quarantineQty: true } },
      },
    }),
    prisma.purchaseOrder.findMany({
      where: { status: "TO_FULFILL" },
      select: { supplierId: true, items: { select: { qty: true, receivedQty: true } } },
    }),
  ]);

  // short (incomplete) deliveries per supplier, from open POs
  const shortBySup = new Map<string, number>();
  for (const p of openPos) {
    const short = p.items.reduce((s, i) => s + Math.max(0, i.qty - i.receivedQty), 0);
    if (short > 0)
      shortBySup.set(p.supplierId, (shortBySup.get(p.supplierId) ?? 0) + short);
  }

  const sup = new Map<
    string,
    {
      name: string;
      receipts: number;
      accepted: number;
      rejected: number;
      quarantine: number;
    }
  >();
  const wh = new Map<string, { name: string; value: number; acceptedQty: number }>();
  for (const r of receipts) {
    const e =
      sup.get(r.supplierId) ??
      { name: r.supplier.supplierName, receipts: 0, accepted: 0, rejected: 0, quarantine: 0 };
    e.receipts += 1;
    for (const it of r.items) {
      e.accepted += it.qty;
      e.rejected += it.rejectedQty;
      e.quarantine += it.quarantineQty;
    }
    sup.set(r.supplierId, e);

    const w =
      wh.get(r.warehouseId) ??
      { name: r.warehouse.warehouseName, value: 0, acceptedQty: 0 };
    w.value += Number(r.totalAmount);
    w.acceptedQty += r.items.reduce((s, i) => s + i.qty, 0);
    wh.set(r.warehouseId, w);
  }

  const bySupplier: ReceiptSupplierRow[] = Array.from(sup.entries())
    .map(([id, e]) => {
      const inspected = e.accepted + e.rejected;
      return {
        id,
        name: e.name,
        receipts: e.receipts,
        accepted: round2(e.accepted),
        rejected: round2(e.rejected),
        quarantine: round2(e.quarantine),
        rejectionRate: inspected > 0 ? Math.round((e.rejected / inspected) * 100) : null,
        shortQty: round2(shortBySup.get(id) ?? 0),
      };
    })
    .sort((a, b) => b.accepted - a.accepted);

  const byWarehouse: ReceiptWarehouseRow[] = Array.from(wh.entries())
    .map(([id, e]) => ({
      id,
      name: e.name,
      value: round2(e.value),
      acceptedQty: round2(e.acceptedQty),
    }))
    .sort((a, b) => b.value - a.value);

  return { bySupplier, byWarehouse };
}

// ---- Goods Receipt Note (GRN) printable document ----

export type GrnPrintData = {
  name: string;
  status: string;
  postingAt: string;
  poName: string | null;
  remarks: string | null;
  totalAmount: number;
  totalAccepted: number;
  totalRejected: number;
  totalQuarantine: number;
  totalDamaged: number;
  supplier: {
    name: string;
    code: string | null;
    address: string;
    phone: string | null;
    email: string | null;
    gstin: string | null;
  };
  receiveInto: { name: string; address: string };
  quarantineWarehouse: string | null;
  items: {
    id: string;
    itemCode: string;
    itemName: string;
    orderedQty: number | null;
    accepted: number;
    rejected: number;
    quarantine: number;
    damaged: number;
    uom: string;
    batchNo: string | null;
    serials: string | null;
    amount: number;
  }[];
};

const joinAddr = (...p: (string | null | undefined)[]) =>
  p.map((x) => x?.trim()).filter(Boolean).join(", ");

// Enriched Purchase Receipt data for the printable Goods Receipt Note: full
// supplier & receiving-warehouse addresses, QC breakdown and batch/serial
// identifiers (not in the lean detail view). This is the document the client
// stores/shares as the formal record of what physically arrived.
export async function getPurchaseReceiptForPrint(
  id: string,
): Promise<GrnPrintData | null> {
  const r = await prisma.purchaseReceipt.findUnique({
    where: { id },
    include: {
      supplier: {
        select: {
          supplierName: true,
          code: true,
          addressLine1: true,
          addressLine2: true,
          city: true,
          state: true,
          country: true,
          postalCode: true,
          phone: true,
          email: true,
          gstin: true,
        },
      },
      warehouse: {
        select: {
          warehouseName: true,
          addressLine1: true,
          addressLine2: true,
          city: true,
          state: true,
          postalCode: true,
        },
      },
      quarantineWarehouse: { select: { warehouseName: true } },
      purchaseOrder: { select: { name: true } },
      items: {
        include: { item: { select: { itemCode: true, itemName: true } } },
      },
    },
  });
  if (!r) return null;
  const s = r.supplier;
  const w = r.warehouse;
  let accepted = 0,
    rejected = 0,
    quarantine = 0,
    damaged = 0;
  const items = r.items.map((it) => {
    accepted += it.qty;
    rejected += it.rejectedQty;
    quarantine += it.quarantineQty;
    damaged += it.damagedQty;
    return {
      id: it.id,
      itemCode: it.item.itemCode,
      itemName: it.item.itemName,
      orderedQty: it.orderedQty,
      accepted: it.qty,
      rejected: it.rejectedQty,
      quarantine: it.quarantineQty,
      damaged: it.damagedQty,
      uom: it.uom,
      batchNo: it.batchNo,
      serials: it.serials,
      amount: Number(it.amount),
    };
  });
  return {
    name: r.name,
    status: r.status,
    postingAt: r.postingAt.toISOString(),
    poName: r.purchaseOrder?.name ?? null,
    remarks: r.remarks,
    totalAmount: Number(r.totalAmount),
    totalAccepted: round2(accepted),
    totalRejected: round2(rejected),
    totalQuarantine: round2(quarantine),
    totalDamaged: round2(damaged),
    supplier: {
      name: s.supplierName,
      code: s.code,
      address: joinAddr(
        s.addressLine1,
        s.addressLine2,
        s.city,
        s.state,
        s.country,
        s.postalCode,
      ),
      phone: s.phone,
      email: s.email,
      gstin: s.gstin,
    },
    receiveInto: {
      name: w.warehouseName,
      address: joinAddr(w.addressLine1, w.addressLine2, w.city, w.state, w.postalCode),
    },
    quarantineWarehouse: r.quarantineWarehouse?.warehouseName ?? null,
    items,
  };
}

// Fraction of the ordered qty a receipt may exceed the open PO qty by. 0 = no
// over-receipt. Make this a per-item/warehouse policy in a later phase.
const OVER_RECEIPT_TOLERANCE = 0;

type Filters = { status?: string };

function validate(input: PurchaseReceiptFormValues) {
  if (!input.supplierId) throw new Error("Select a supplier");
  if (!input.warehouseId) throw new Error("Select a warehouse to receive into");
  if (!input.items?.length) throw new Error("Add at least one item");
  for (const it of input.items) {
    if (!it.itemId) throw new Error("Every row needs an item");
    if (!(Number(it.qty) > 0)) throw new Error("Quantity must be positive");
  }
}

function buildRows(input: PurchaseReceiptFormValues) {
  let totalQty = 0;
  let totalAmount = 0;
  const rows = input.items.map((it) => {
    const qty = Number(it.qty);
    const rate = Number(it.rate) || 0;
    const amount = round2(qty * rate);
    totalQty += qty;
    totalAmount += amount;
    return {
      itemId: it.itemId,
      uom: it.uom?.trim() || "Nos",
      qty,
      orderedQty: it.orderedQty ?? null,
      rejectedQty: Number(it.rejectedQty) || 0,
      quarantineQty: Number(it.quarantineQty) || 0,
      damagedQty: Number(it.damagedQty) || 0,
      storageBinId: it.storageBinId?.trim() || null,
      rate,
      amount,
      batchNo: it.batchNo?.trim() || null,
      batchExpiry: it.batchExpiry ? new Date(it.batchExpiry) : null,
      serials: it.serials?.trim() || null,
    };
  });
  return { rows, totalQty, totalAmount: round2(totalAmount) };
}

export async function listPurchaseReceipts(
  p: ListParams,
  filters: Filters = {},
): Promise<ListResponse<PurchaseReceiptListItem>> {
  const where: Prisma.PurchaseReceiptWhereInput = {
    ...(p.search ? { name: { contains: p.search, mode: "insensitive" } } : {}),
    ...(filters.status ? { status: filters.status as never } : {}),
  };
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });

  const [rows, total] = await Promise.all([
    prisma.purchaseReceipt.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        supplier: { select: { supplierName: true } },
        warehouse: { select: { warehouseName: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.purchaseReceipt.count({ where }),
  ]);

  return {
    rows: rows.map((r) => ({
      id: r.id,
      name: r.name,
      supplier: r.supplier.supplierName,
      warehouse: r.warehouse.warehouseName,
      status: r.status,
      totalQty: r.totalQty,
      totalAmount: Number(r.totalAmount),
      itemCount: r._count.items,
      postingAt: r.postingAt.toISOString(),
    })),
    total,
    page: p.page,
    limit: p.limit,
  };
}

export async function getPurchaseReceipt(
  id: string,
): Promise<PurchaseReceiptDetail | null> {
  const r = await prisma.purchaseReceipt.findUnique({
    where: { id },
    include: {
      supplier: { select: { supplierName: true } },
      warehouse: { select: { warehouseName: true } },
      quarantineWarehouse: { select: { warehouseName: true } },
      items: {
        include: {
          item: { select: { itemCode: true, itemName: true, stockUom: true } },
          storageBin: { select: { code: true } },
        },
      },
    },
  });
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    supplierId: r.supplierId,
    warehouseId: r.warehouseId,
    supplier: r.supplier.supplierName,
    warehouse: r.warehouse.warehouseName,
    quarantineWarehouseId: r.quarantineWarehouseId,
    quarantineWarehouse: r.quarantineWarehouse?.warehouseName ?? null,
    purchaseOrderId: r.purchaseOrderId,
    status: r.status,
    postingAt: r.postingAt.toISOString(),
    remarks: r.remarks,
    totalQty: r.totalQty,
    totalAmount: Number(r.totalAmount),
    totalRejected: round2(r.items.reduce((s, it) => s + it.rejectedQty, 0)),
    totalQuarantine: round2(r.items.reduce((s, it) => s + it.quarantineQty, 0)),
    items: r.items.map((it) => ({
      id: it.id,
      itemId: it.itemId,
      itemCode: it.item.itemCode,
      itemName: it.item.itemName,
      uom: it.uom,
      qty: it.qty,
      orderedQty: it.orderedQty,
      rejectedQty: it.rejectedQty,
      quarantineQty: it.quarantineQty,
      damagedQty: it.damagedQty,
      returnedQty: it.returnedQty,
      storageBinId: it.storageBinId,
      storageBin: it.storageBin?.code ?? null,
      rate: Number(it.rate),
      amount: Number(it.amount),
      batchNo: it.batchNo,
      batchExpiry: it.batchExpiry ? it.batchExpiry.toISOString() : null,
      serials: it.serials,
    })),
  };
}

export async function createPurchaseReceipt(input: PurchaseReceiptFormValues) {
  validate(input);
  await assertSupplierActive(input.supplierId);
  await assertItemsPurchasable(input.items.map((i) => i.itemId));
  const year = new Date().getFullYear();
  const count = await prisma.purchaseReceipt.count();
  const name = `PR-${year}-${String(count + 1).padStart(5, "0")}`;
  const { rows, totalQty, totalAmount } = buildRows(input);
  const row = await prisma.purchaseReceipt.create({
    data: {
      name,
      supplierId: input.supplierId,
      warehouseId: input.warehouseId,
      quarantineWarehouseId: input.quarantineWarehouseId || null,
      purchaseOrderId: input.purchaseOrderId || null,
      remarks: input.remarks?.trim() || null,
      totalQty,
      totalAmount,
      items: { create: rows },
    },
  });
  return { id: row.id, name };
}

export async function updatePurchaseReceipt(
  id: string,
  input: PurchaseReceiptFormValues,
) {
  validate(input);
  const pr = await prisma.purchaseReceipt.findUnique({ where: { id } });
  if (!pr) throw new Error("Purchase Receipt not found");
  if (pr.status !== "DRAFT") throw new Error("Only draft receipts can be edited");
  const { rows, totalQty, totalAmount } = buildRows(input);
  await prisma.$transaction([
    prisma.purchaseReceiptItem.deleteMany({ where: { purchaseReceiptId: id } }),
    prisma.purchaseReceipt.update({
      where: { id },
      data: {
        supplierId: input.supplierId,
        warehouseId: input.warehouseId,
        quarantineWarehouseId: input.quarantineWarehouseId || null,
        purchaseOrderId: input.purchaseOrderId || null,
        remarks: input.remarks?.trim() || null,
        totalQty,
        totalAmount,
        items: { create: rows },
      },
    }),
  ]);
  return { id, name: pr.name };
}

export async function deletePurchaseReceipt(id: string) {
  const pr = await prisma.purchaseReceipt.findUnique({ where: { id } });
  if (!pr) throw new Error("Purchase Receipt not found");
  if (pr.status !== "DRAFT") throw new Error("Only draft receipts can be deleted");
  await prisma.purchaseReceipt.delete({ where: { id } });
}

export async function submitPurchaseReceipt(id: string) {
  const pr = await prisma.purchaseReceipt.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!pr) throw new Error("Purchase Receipt not found");
  if (pr.status !== "DRAFT") throw new Error("Only draft receipts can be submitted");
  const needsQuarantine = pr.items.some((i) => i.quarantineQty > 1e-9);
  if (needsQuarantine && !pr.quarantineWarehouseId)
    throw new Error(
      "Set a quarantine warehouse — this receipt holds QC-quarantined stock",
    );
  const flags = await prisma.item.findMany({
    where: { id: { in: pr.items.map((i) => i.itemId) } },
    select: { id: true, hasBatchNo: true, hasSerialNo: true, isStockItem: true },
  });
  const batchTracked = new Set(
    flags.filter((i) => i.hasBatchNo).map((i) => i.id),
  );
  const serialTracked = new Set(
    flags.filter((i) => i.hasSerialNo).map((i) => i.id),
  );
  // Every countable stock item gets a barcoded unit per unit (same as a direct
  // Stock Entry receipt) — serials keep their own numbers, batches stay grouped.
  const unitTracked = new Set(
    flags.filter((i) => i.isStockItem && !i.hasBatchNo).map((i) => i.id),
  );

  // Guard: a batch/serial-tracked item must carry its identifiers before posting
  // (previously these were silently skipped when left blank).
  for (const it of pr.items) {
    if (it.qty <= 1e-9) continue;
    if (batchTracked.has(it.itemId) && !it.batchNo?.trim())
      throw new Error(
        "A batch-tracked item has no batch number — capture it before posting",
      );
    if (serialTracked.has(it.itemId) && !it.serials?.trim())
      throw new Error(
        "A serial-tracked item has no serial numbers — capture them before posting",
      );
  }

  // Guard: never post against a cancelled PO, and never over-receive beyond the
  // open PO quantity (within the configured tolerance).
  if (pr.purchaseOrderId) {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: pr.purchaseOrderId },
      include: { items: true },
    });
    if (po) {
      if (po.status === "CANCELLED")
        throw new Error("Can't post a receipt against a cancelled purchase order");
      const recv = new Map<string, number>();
      for (const it of pr.items)
        recv.set(it.itemId, (recv.get(it.itemId) ?? 0) + it.qty);
      for (const [itemId, q] of Array.from(recv.entries())) {
        const poItem = po.items.find((p) => p.itemId === itemId);
        if (!poItem) continue; // ad-hoc line not on the PO — not capped
        const open = poItem.qty - poItem.receivedQty;
        const allowed = open + Math.abs(poItem.qty) * OVER_RECEIPT_TOLERANCE;
        if (q > allowed + 1e-6)
          throw new Error(
            `Over-receipt: receiving ${round2(q)} exceeds the ${round2(open)} still open on the purchase order`,
          );
      }
    }
  }

  // UOM conversion: a line entered in a purchase UOM is normalised to stock units
  // on posting (serial-tracked items are always 1:1). factor = stock units per 1
  // of the receipt line's UOM.
  const factorOf = new Map<string, number>();
  for (const it of pr.items) {
    factorOf.set(
      it.id,
      serialTracked.has(it.itemId) ? 1 : await stockFactor(it.itemId, it.uom),
    );
  }

  await prisma.$transaction(async (tx) => {
    // Atomically claim the receipt: a concurrent or retried submit finds it is
    // no longer DRAFT and aborts without double-posting.
    const claim = await tx.purchaseReceipt.updateMany({
      where: { id: pr.id, status: "DRAFT" },
      data: { status: "SUBMITTED", submittedAt: new Date() },
    });
    if (claim.count === 0)
      throw new Error("This receipt was already submitted");
    for (const it of pr.items) {
      let batchId: string | undefined;
      if (batchTracked.has(it.itemId) && it.batchNo) {
        batchId = await ensureBatch(tx, {
          itemId: it.itemId,
          batchNo: it.batchNo,
          warehouseId: pr.warehouseId,
          expiryDate: it.batchExpiry ?? null,
        });
      }
      const f = factorOf.get(it.id) ?? 1;
      const stockUnits = round6(it.qty * f);
      if (serialTracked.has(it.itemId) || unitTracked.has(it.itemId)) {
        let serials = parseSerials(it.serials);
        // No serials captured for a plain countable item → auto-mint one per unit.
        if (serials.length === 0 && Number.isInteger(stockUnits)) {
          serials = await nextSerialNos(it.itemId, stockUnits);
        }
        if (serials.length) {
          await receiveSerials(tx, {
            itemId: it.itemId,
            warehouseId: pr.warehouseId,
            qty: stockUnits,
            serials,
            supplierId: pr.supplierId,
            inVoucherType: "Purchase Receipt",
            inVoucherNo: pr.name,
            unitCost: f !== 1 ? Number(it.rate) / f : Number(it.rate),
          });
          // Persist the generated serials to the line so cancel/labels can find them.
          if (!it.serials?.trim()) {
            await tx.purchaseReceiptItem.update({
              where: { id: it.id },
              data: { serials: serials.join("\n") },
            });
          }
        }
      }
      // qty → stock units; rate (per receipt-UOM) → per stock unit, so the posted
      // value (stockQty × stockRate) equals the line amount (qty × rate).
      const stockRate = f !== 1 ? Number(it.rate) / f : Number(it.rate);
      await postStockLedger(tx, {
        itemId: it.itemId,
        warehouseId: pr.warehouseId,
        actualQty: round6(it.qty * f),
        incomingRate: stockRate,
        voucherType: VT,
        voucherNo: pr.name,
        voucherDetailId: it.id,
        postingAt: pr.postingAt,
        batchId,
      });
      // QC-quarantined qty goes into the quarantine warehouse — stocked (so it's
      // tracked/valued) but kept out of the usable warehouse until released.
      if (it.quarantineQty > 1e-9 && pr.quarantineWarehouseId) {
        await postStockLedger(tx, {
          itemId: it.itemId,
          warehouseId: pr.quarantineWarehouseId,
          actualQty: round6(it.quarantineQty * f),
          incomingRate: stockRate,
          voucherType: VT,
          voucherNo: pr.name,
          voucherDetailId: it.id,
          postingAt: pr.postingAt,
        });
      }
    }
    if (pr.purchaseOrderId) {
      const po = await tx.purchaseOrder.findUnique({
        where: { id: pr.purchaseOrderId },
        include: { items: true },
      });
      if (po) {
        const recv = new Map<string, number>();
        for (const it of pr.items)
          recv.set(it.itemId, (recv.get(it.itemId) ?? 0) + it.qty);
        for (const [itemId, q] of Array.from(recv.entries())) {
          const poItem = po.items.find((p) => p.itemId === itemId);
          if (!poItem) continue;
          await tx.purchaseOrderItem.update({
            where: { id: poItem.id },
            data: { receivedQty: { increment: q } },
          });
          await adjustBinReservation(tx, {
            itemId,
            warehouseId: po.warehouseId,
            orderedDelta: -q,
          });
        }
        const fresh = await tx.purchaseOrderItem.findMany({
          where: { purchaseOrderId: po.id },
        });
        const done = fresh.every((i) => i.receivedQty >= i.qty - 1e-6);
        await tx.purchaseOrder.update({
          where: { id: po.id },
          data: { status: done ? "COMPLETED" : "TO_FULFILL" },
        });
      }
    }
    await emitEvent(tx, "PurchaseReceiptPosted", {
      receiptId: pr.id,
      name: pr.name,
      supplierId: pr.supplierId,
      warehouseId: pr.warehouseId,
      purchaseOrderId: pr.purchaseOrderId,
    });
    // status already claimed atomically at the top of this transaction
  });
  await notify({
    area: "buying",
    event: "PURCHASE_RECEIPT_POSTED",
    title: "Goods received",
    message: `${pr.name} was posted to stock (${pr.items.length} line${pr.items.length === 1 ? "" : "s"})`,
    severity: "SUCCESS",
    entityType: "PurchaseReceipt",
    entityId: id,
    href: `/buying/purchase-receipt/${id}`,
  });
}

export async function cancelPurchaseReceipt(id: string) {
  const pr = await prisma.purchaseReceipt.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!pr) throw new Error("Purchase Receipt not found");
  if (pr.status !== "SUBMITTED")
    throw new Error("Only submitted receipts can be cancelled");
  await prisma.$transaction(async (tx) => {
    const sles = await tx.stockLedgerEntry.findMany({
      where: { voucherType: VT, voucherNo: pr.name, isCancelled: false },
    });
    for (const s of sles) {
      await postStockLedger(tx, {
        itemId: s.itemId,
        warehouseId: s.warehouseId,
        actualQty: -s.actualQty,
        incomingRate: Number(s.valuationRate),
        voucherType: VT,
        voucherNo: pr.name,
        voucherDetailId: s.voucherDetailId,
        postingAt: new Date(),
        batchId: s.batchId,
      });
    }
    await tx.stockLedgerEntry.updateMany({
      where: { voucherType: VT, voucherNo: pr.name, isCancelled: false },
      data: { isCancelled: true },
    });
    // Remove any serials this receipt created (still in stock).
    for (const it of pr.items) {
      if (it.serials)
        await removeReceivedSerials(tx, {
          itemId: it.itemId,
          serials: parseSerials(it.serials),
        });
    }
    if (pr.purchaseOrderId) {
      const po = await tx.purchaseOrder.findUnique({
        where: { id: pr.purchaseOrderId },
        include: { items: true },
      });
      if (po && po.status !== "CANCELLED") {
        const recv = new Map<string, number>();
        for (const it of pr.items)
          recv.set(it.itemId, (recv.get(it.itemId) ?? 0) + it.qty);
        for (const [itemId, q] of Array.from(recv.entries())) {
          const poItem = po.items.find((p) => p.itemId === itemId);
          if (!poItem) continue;
          await tx.purchaseOrderItem.update({
            where: { id: poItem.id },
            data: { receivedQty: { decrement: q } },
          });
          await adjustBinReservation(tx, {
            itemId,
            warehouseId: po.warehouseId,
            orderedDelta: q,
          });
        }
        await tx.purchaseOrder.update({
          where: { id: po.id },
          data: { status: "TO_FULFILL" },
        });
      }
    }
    await tx.purchaseReceipt.update({
      where: { id: pr.id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
  });
}

const RVT = "Purchase Return";

// Return accepted goods to the supplier against a submitted receipt: issues the
// qty out of the receiving warehouse and (if linked) re-opens the PO line.
export async function returnPurchaseReceiptItems(
  id: string,
  lines: { itemId: string; qty: number }[],
) {
  const pr = await prisma.purchaseReceipt.findUnique({
    where: { id },
    include: { items: { include: { item: { select: { hasSerialNo: true } } } } },
  });
  if (!pr) throw new Error("Purchase Receipt not found");
  if (pr.status !== "SUBMITTED")
    throw new Error("Only a submitted receipt can be returned");

  // Resolve + validate each return line against the accepted (not-yet-returned) qty.
  const plan = lines
    .map((l) => {
      const row = pr.items.find((i) => i.itemId === l.itemId);
      if (!row) throw new Error("Item is not on this receipt");
      if (row.item.hasSerialNo)
        throw new Error(
          "Serial-tracked items must be returned via a stock entry, not here",
        );
      const qty = round2(Number(l.qty));
      const returnable = round2(row.qty - row.returnedQty);
      if (qty <= 0) return null;
      if (qty > returnable + 1e-9)
        throw new Error(`Only ${returnable} returnable for an item on this receipt`);
      return { row, qty };
    })
    .filter(Boolean) as { row: (typeof pr.items)[number]; qty: number }[];
  if (!plan.length) throw new Error("Nothing to return");

  const postingAt = new Date();
  await prisma.$transaction(async (tx) => {
    for (const { row, qty } of plan) {
      await assertAvailable(tx, row.itemId, pr.warehouseId, qty, "return");
      await postStockLedger(tx, {
        itemId: row.itemId,
        warehouseId: pr.warehouseId,
        actualQty: -qty,
        voucherType: RVT,
        voucherNo: `${pr.name}-RET`,
        postingAt,
      });
      await tx.purchaseReceiptItem.update({
        where: { id: row.id },
        data: { returnedQty: { increment: qty } },
      });
    }
    // Re-open the linked PO lines for the returned quantity.
    if (pr.purchaseOrderId) {
      const po = await tx.purchaseOrder.findUnique({
        where: { id: pr.purchaseOrderId },
        include: { items: true },
      });
      if (po && po.status !== "CANCELLED") {
        for (const { row, qty } of plan) {
          const poItem = po.items.find((p) => p.itemId === row.itemId);
          if (!poItem) continue;
          await tx.purchaseOrderItem.update({
            where: { id: poItem.id },
            data: { receivedQty: { decrement: qty } },
          });
          await adjustBinReservation(tx, {
            itemId: row.itemId,
            warehouseId: po.warehouseId,
            orderedDelta: qty,
          });
        }
        await tx.purchaseOrder.update({
          where: { id: po.id },
          data: { status: "TO_FULFILL" },
        });
      }
    }
  });
}
