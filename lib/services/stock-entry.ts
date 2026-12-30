import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { postStockLedger } from "@/lib/stock-ledger";
import { notify } from "@/lib/services/notifications";
import {
  createApprovalRequest,
  resolveApprovalRequest,
} from "@/lib/services/approvals";
import { checkLowStock } from "@/lib/services/stock-notifications";
import { allocateFefo, postIssueFefo, ensureBatch } from "@/lib/batch-stock";
import { assertAvailable } from "@/lib/services/reservations";
import {
  parseSerials,
  receiveSerials,
  consumeSerials,
  restoreSerials,
  removeReceivedSerials,
} from "@/lib/serial-stock";
import { nextSerialNos } from "@/lib/services/serials";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import {
  purposeNeeds,
  type StockEntryDetail,
  type StockEntryFormValues,
  type StockEntryListItem,
  type StockEntryPurpose,
} from "@/features/stock-entry/schema";
import { nextStockEntryName } from "@/lib/stock-entry-name";

const VOUCHER_TYPE = "Stock Entry";
const SORTABLE = ["name", "postingAt", "status", "valueDifference", "createdAt"] as const;

type Filters = { status?: string; purpose?: string };

function validate(input: StockEntryFormValues) {
  if (!input.items?.length) throw new Error("Add at least one item");
  for (const it of input.items) {
    if (!it.itemId) throw new Error("Every row needs an item");
    if (!(Number(it.qty) > 0)) throw new Error("Quantity must be positive");
  }
  const needs = purposeNeeds(input.purpose);
  if (needs.from && !input.fromWarehouseId)
    throw new Error("Source warehouse is required");
  if (needs.to && !input.toWarehouseId)
    throw new Error("Target warehouse is required");
  if (
    input.purpose === "MATERIAL_TRANSFER" &&
    input.fromWarehouseId === input.toWarehouseId
  )
    throw new Error("Source and target must differ");
  if (needs.finished && !input.items.some((i) => i.isFinishedItem))
    throw new Error("Mark at least one row as the finished item");
}

function itemsCreate(input: StockEntryFormValues) {
  return input.items.map((it) => ({
    itemId: it.itemId,
    qty: Number(it.qty),
    basicRate: it.basicRate == null ? 0 : Number(it.basicRate),
    amount: it.basicRate ? Number(it.qty) * Number(it.basicRate) : 0,
    isFinishedItem: !!it.isFinishedItem,
    note: it.note?.trim() || null,
    batchNo: it.batchNo?.trim() || null,
    batchExpiry: it.batchExpiry ? new Date(it.batchExpiry) : null,
    serials: it.serials?.trim() || null,
  }));
}

export async function listStockEntries(
  p: ListParams,
  filters: Filters = {},
): Promise<ListResponse<StockEntryListItem>> {
  const where: Prisma.StockEntryWhereInput = {
    ...(p.search ? { name: { contains: p.search, mode: "insensitive" } } : {}),
    ...(filters.status ? { status: filters.status as never } : {}),
    ...(filters.purpose ? { purpose: filters.purpose as never } : {}),
  };
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });

  const [rows, total] = await Promise.all([
    prisma.stockEntry.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        fromWarehouse: { select: { warehouseName: true } },
        toWarehouse: { select: { warehouseName: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.stockEntry.count({ where }),
  ]);

  return {
    rows: rows.map((r) => ({
      id: r.id,
      name: r.name,
      purpose: r.purpose as StockEntryPurpose,
      status: r.status,
      postingAt: r.postingAt.toISOString(),
      fromWarehouse: r.fromWarehouse?.warehouseName ?? null,
      toWarehouse: r.toWarehouse?.warehouseName ?? null,
      itemCount: r._count.items,
      valueDifference: Number(r.valueDifference),
      receiptType: r.receiptType,
      approvalStatus: r.approvalStatus,
    })),
    total,
    page: p.page,
    limit: p.limit,
  };
}

export async function getStockEntry(
  id: string,
): Promise<StockEntryDetail | null> {
  const r = await prisma.stockEntry.findUnique({
    where: { id },
    include: {
      fromWarehouse: { select: { warehouseName: true } },
      toWarehouse: { select: { warehouseName: true } },
      supplier: { select: { supplierName: true } },
      items: {
        include: {
          item: { select: { itemCode: true, itemName: true, stockUom: true } },
        },
      },
    },
  });
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    purpose: r.purpose as StockEntryPurpose,
    status: r.status,
    postingAt: r.postingAt.toISOString(),
    fromWarehouseId: r.fromWarehouseId,
    toWarehouseId: r.toWarehouseId,
    fromWarehouse: r.fromWarehouse?.warehouseName ?? null,
    toWarehouse: r.toWarehouse?.warehouseName ?? null,
    remarks: r.remarks,
    receiptType: r.receiptType,
    supplierName: r.supplier?.supplierName ?? r.supplierName,
    supplierId: r.supplierId,
    taxTreatment: r.taxTreatment,
    taxRate: r.taxRate,
    referenceNo: r.referenceNo,
    attachmentUrl: r.attachmentUrl,
    approvalStatus: r.approvalStatus,
    approvedBy: r.approvedBy,
    approvedAt: r.approvedAt?.toISOString() ?? null,
    rejectionReason: r.rejectionReason,
    createdBy: r.createdBy,
    totalIncomingValue: Number(r.totalIncomingValue),
    totalOutgoingValue: Number(r.totalOutgoingValue),
    valueDifference: Number(r.valueDifference),
    items: r.items.map((it) => ({
      id: it.id,
      itemId: it.itemId,
      itemCode: it.item.itemCode,
      itemName: it.item.itemName,
      qty: it.qty,
      uom: it.uom,
      basicRate: Number(it.basicRate),
      valuationRate: Number(it.valuationRate),
      amount: Number(it.amount),
      isFinishedItem: it.isFinishedItem,
      note: it.note,
      batchNo: it.batchNo,
      batchExpiry: it.batchExpiry ? it.batchExpiry.toISOString() : null,
      serials: it.serials,
    })),
  };
}

// Receipt-only details (source of the stock, supplier, bill, attachment).
function receiptFields(input: StockEntryFormValues) {
  const receipt = input.purpose === "MATERIAL_RECEIPT";
  return {
    receiptType: receipt ? input.receiptType || "OTHER" : null,
    supplierId:
      receipt && input.receiptType === "DIRECT_PURCHASE"
        ? input.supplierId?.trim() || null
        : null,
    taxTreatment:
      receipt && input.receiptType === "DIRECT_PURCHASE"
        ? input.taxTreatment || null
        : null,
    taxRate:
      receipt &&
      input.receiptType === "DIRECT_PURCHASE" &&
      input.taxTreatment === "TAXABLE"
        ? (input.taxRate ?? null)
        : null,
    referenceNo: input.referenceNo?.trim() || null,
    attachmentUrl: input.attachmentUrl || null,
  };
}

export async function createStockEntry(
  input: StockEntryFormValues,
  createdBy?: string | null,
) {
  validate(input);
  // Retry on the rare race where two entries grab the same number.
  for (let attempt = 0; ; attempt++) {
    const name = await nextStockEntryName(prisma);
    try {
      const row = await prisma.stockEntry.create({
        data: {
          name,
          purpose: input.purpose,
          status: "DRAFT",
          fromWarehouseId: input.fromWarehouseId || null,
          toWarehouseId: input.toWarehouseId || null,
          remarks: input.remarks?.trim() || null,
          ...receiptFields(input),
          createdBy: createdBy ?? null,
          items: { create: itemsCreate(input) },
        },
      });
      return { id: row.id, name };
    } catch (e) {
      const dup = (e as { code?: string }).code === "P2002";
      if (!dup || attempt >= 4) throw e;
    }
  }
}

export async function updateStockEntry(
  id: string,
  input: StockEntryFormValues,
) {
  validate(input);
  const entry = await prisma.stockEntry.findUnique({ where: { id } });
  if (!entry) throw new Error("Stock Entry not found");
  if (entry.status !== "DRAFT")
    throw new Error("Only draft entries can be edited");

  await prisma.$transaction(async (tx) => {
    await tx.stockEntryDetail.deleteMany({ where: { stockEntryId: id } });
    await tx.stockEntry.update({
      where: { id },
      data: {
        purpose: input.purpose,
        fromWarehouseId: input.fromWarehouseId || null,
        toWarehouseId: input.toWarehouseId || null,
        remarks: input.remarks?.trim() || null,
        ...receiptFields(input),
        // Any edit to an entry under approval (approved or rejected) sends it
        // back for approval, so what gets posted is what was approved.
        ...(entry.approvalStatus
          ? {
              approvalStatus: "PENDING",
              rejectionReason: null,
              approvedBy: null,
              approvedAt: null,
            }
          : {}),
        items: { create: itemsCreate(input) },
      },
    });
  });
  return { id, name: entry.name };
}

export async function deleteStockEntry(id: string) {
  const entry = await prisma.stockEntry.findUnique({ where: { id } });
  if (!entry) throw new Error("Stock Entry not found");
  if (entry.status !== "DRAFT")
    throw new Error("Only draft entries can be deleted");
  await prisma.stockEntry.delete({ where: { id } });
}

export async function submitStockEntry(id: string) {
  const entry = await prisma.stockEntry.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!entry) throw new Error("Stock Entry not found");
  if (entry.status !== "DRAFT")
    throw new Error("Only draft entries can be submitted");
  if (entry.approvalStatus === "PENDING")
    throw new Error("This entry is awaiting approval — approve it before posting");
  if (entry.approvalStatus === "REJECTED")
    throw new Error("This entry was rejected — edit it (it goes back for approval) or delete it");
  const purpose = entry.purpose as StockEntryPurpose;
  const postingAt = entry.postingAt;
  const from = entry.fromWarehouseId;
  const to = entry.toWarehouseId;

  // Which of the entry's items are batch-tracked (drives FEFO on issue).
  const itemFlags = await prisma.item.findMany({
    where: { id: { in: entry.items.map((i) => i.itemId) } },
    select: { id: true, hasBatchNo: true, hasSerialNo: true, isStockItem: true },
  });
  const batchTracked = new Set(
    itemFlags.filter((i) => i.hasBatchNo).map((i) => i.id),
  );
  const serialTracked = new Set(
    itemFlags.filter((i) => i.hasSerialNo).map((i) => i.id),
  );
  // Every countable stock item gets a barcoded unit record per unit (client
  // wants each unit individually labelled). Batch items keep their lot grouping.
  const unitTracked = new Set(
    itemFlags
      .filter((i) => i.isStockItem && !i.hasBatchNo)
      .map((i) => i.id),
  );

  await prisma.$transaction(async (tx) => {
    // Atomically claim the entry so a concurrent/retried submit can't double-post.
    const claim = await tx.stockEntry.updateMany({
      where: { id: entry.id, status: "DRAFT" },
      data: { status: "SUBMITTED", submittedAt: new Date() },
    });
    if (claim.count === 0)
      throw new Error("This stock entry was already submitted");
    let incoming = 0;
    let outgoing = 0;

    const receive = async (
      itemId: string,
      warehouseId: string,
      qty: number,
      rate: number,
      detailId: string,
      batchId?: string,
    ) => {
      const res = await postStockLedger(tx, {
        itemId,
        warehouseId,
        actualQty: qty,
        incomingRate: rate,
        voucherType: VOUCHER_TYPE,
        voucherNo: entry.name,
        voucherDetailId: detailId,
        postingAt,
        batchId,
      });
      incoming += Math.abs(res.stockValueDifference);
      await tx.stockEntryDetail.update({
        where: { id: detailId },
        data: {
          valuationRate: res.valuationRate,
          amount: Math.abs(res.stockValueDifference),
        },
      });
    };
    const issue = async (
      itemId: string,
      warehouseId: string,
      qty: number,
      detailId: string,
    ) => {
      const res = await postIssueFefo(
        tx,
        {
          itemId,
          warehouseId,
          qty,
          voucherType: VOUCHER_TYPE,
          voucherNo: entry.name,
          voucherDetailId: detailId,
          postingAt,
        },
        batchTracked.has(itemId),
      );
      outgoing += Math.abs(res.valueDiff);
      await tx.stockEntryDetail.update({
        where: { id: detailId },
        data: {
          valuationRate: res.valuationRate,
          amount: Math.abs(res.valueDiff),
        },
      });
    };

    if (purpose === "MATERIAL_RECEIPT") {
      for (const r of entry.items) {
        let batchId: string | undefined;
        if (batchTracked.has(r.itemId) && r.batchNo) {
          batchId = await ensureBatch(tx, {
            itemId: r.itemId,
            batchNo: r.batchNo,
            warehouseId: to!,
            expiryDate: r.batchExpiry ?? null,
          });
        }
        await receive(r.itemId, to!, r.qty, Number(r.basicRate), r.id, batchId);
        // Serial item → use/typed-or-auto serials. Any other countable stock
        // item → auto-mint one barcoded unit per unit (whole quantities only).
        if (serialTracked.has(r.itemId) || unitTracked.has(r.itemId)) {
          let serials = parseSerials(r.serials);
          if (serials.length === 0 && Number.isInteger(r.qty)) {
            serials = await nextSerialNos(r.itemId, r.qty);
          }
          if (serials.length) {
            await receiveSerials(tx, {
              itemId: r.itemId,
              warehouseId: to!,
              qty: r.qty,
              serials,
              supplierId: entry.supplierId,
              inVoucherType: "Stock Entry",
              inVoucherNo: entry.name,
              unitCost: Number(r.basicRate),
            });
            // Persist auto-minted serials to the line so cancel/labels find them.
            if (!r.serials?.trim()) {
              await tx.stockEntryDetail.update({
                where: { id: r.id },
                data: { serials: serials.join("\n") },
              });
            }
          }
        }
      }
    } else if (purpose === "MATERIAL_ISSUE") {
      for (const r of entry.items) {
        await assertAvailable(tx, r.itemId, from!, r.qty, "issue");
        await issue(r.itemId, from!, r.qty, r.id);
        // Consume barcoded units FIFO (forgiving — no-op if none exist).
        if (serialTracked.has(r.itemId) || unitTracked.has(r.itemId)) {
          await consumeSerials(tx, {
            itemId: r.itemId,
            warehouseId: from!,
            qty: r.qty,
            voucherType: VOUCHER_TYPE,
            voucherNo: entry.name,
          });
        }
      }
    } else if (purpose === "MATERIAL_TRANSFER") {
      for (const r of entry.items) {
        await assertAvailable(tx, r.itemId, from!, r.qty, "transfer");
        const srcBin = await tx.bin.findUnique({
          where: {
            itemId_warehouseId: { itemId: r.itemId, warehouseId: from! },
          },
        });
        const srcRate = srcBin
          ? Number(srcBin.valuationRate)
          : Number(r.basicRate);

        if (batchTracked.has(r.itemId)) {
          // FEFO out of the source and move each lot intact into the
          // destination (same batchId on both legs, so the lot travels).
          const { alloc, shortfall } = await allocateFefo(
            tx,
            r.itemId,
            from!,
            r.qty,
          );
          const legs: { qty: number; batchId: string | null }[] = [
            ...alloc.map((a) => ({ qty: a.qty, batchId: a.batchId })),
            ...(shortfall > 1e-9 ? [{ qty: shortfall, batchId: null }] : []),
          ];
          for (const leg of legs) {
            await postStockLedger(tx, {
              itemId: r.itemId,
              warehouseId: from!,
              actualQty: -leg.qty,
              voucherType: VOUCHER_TYPE,
              voucherNo: entry.name,
              voucherDetailId: r.id,
              postingAt,
              batchId: leg.batchId,
            });
            await postStockLedger(tx, {
              itemId: r.itemId,
              warehouseId: to!,
              actualQty: leg.qty,
              incomingRate: srcRate,
              voucherType: VOUCHER_TYPE,
              voucherNo: entry.name,
              voucherDetailId: r.id,
              postingAt,
              batchId: leg.batchId,
            });
          }
          const amt = Math.round(srcRate * r.qty * 100) / 100;
          outgoing += amt;
          incoming += amt; // same stock arrives at the destination: net 0
          await tx.stockEntryDetail.update({
            where: { id: r.id },
            data: { valuationRate: srcRate, amount: amt },
          });
        } else {
          await issue(r.itemId, from!, r.qty, r.id);
          await postStockLedger(tx, {
            itemId: r.itemId,
            warehouseId: to!,
            actualQty: r.qty,
            incomingRate: srcRate,
            voucherType: VOUCHER_TYPE,
            voucherNo: entry.name,
            voucherDetailId: r.id,
            postingAt,
          });
          incoming += Math.round(srcRate * r.qty * 100) / 100;
        }
      }
    } else {
      // MANUFACTURE / REPACK: consume raw, produce finished.
      let consumed = 0;
      for (const r of entry.items.filter((i) => !i.isFinishedItem)) {
        const res = await postIssueFefo(
          tx,
          {
            itemId: r.itemId,
            warehouseId: from!,
            qty: r.qty,
            voucherType: VOUCHER_TYPE,
            voucherNo: entry.name,
            voucherDetailId: r.id,
            postingAt,
          },
          batchTracked.has(r.itemId),
        );
        consumed += Math.abs(res.valueDiff);
        outgoing += Math.abs(res.valueDiff);
        await tx.stockEntryDetail.update({
          where: { id: r.id },
          data: {
            valuationRate: res.valuationRate,
            amount: Math.abs(res.valueDiff),
          },
        });
      }
      const finished = entry.items.filter((i) => i.isFinishedItem);
      const finishedQty = finished.reduce((s, r) => s + r.qty, 0) || 1;
      for (const r of finished) {
        const rate =
          Number(r.basicRate) > 0 ? Number(r.basicRate) : consumed / finishedQty;
        await receive(r.itemId, to!, r.qty, rate, r.id);
      }
    }

    await tx.stockEntry.update({
      where: { id: entry.id },
      data: {
        // status already claimed atomically at the top of this transaction
        totalIncomingValue: incoming,
        totalOutgoingValue: outgoing,
        valueDifference: incoming - outgoing,
      },
    });
  });
  // Flag any item that dropped to/below its reorder level after this movement.
  await checkLowStock(entry.items.map((i) => i.itemId));
}

export async function cancelStockEntry(id: string) {
  const entry = await prisma.stockEntry.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!entry) throw new Error("Stock Entry not found");
  if (entry.status !== "SUBMITTED")
    throw new Error("Only submitted entries can be cancelled");

  await prisma.$transaction(async (tx) => {
    const sles = await tx.stockLedgerEntry.findMany({
      where: {
        voucherType: VOUCHER_TYPE,
        voucherNo: entry.name,
        isCancelled: false,
      },
    });
    for (const s of sles) {
      await postStockLedger(tx, {
        itemId: s.itemId,
        warehouseId: s.warehouseId,
        actualQty: -s.actualQty,
        incomingRate: Number(s.valuationRate),
        voucherType: VOUCHER_TYPE,
        voucherNo: entry.name,
        voucherDetailId: s.voucherDetailId,
        postingAt: new Date(),
        batchId: s.batchId,
      });
    }
    await tx.stockLedgerEntry.updateMany({
      where: {
        voucherType: VOUCHER_TYPE,
        voucherNo: entry.name,
        isCancelled: false,
      },
      data: { isCancelled: true },
    });
    // Serials: return any this entry issued, and remove any it received.
    await restoreSerials(tx, {
      voucherType: VOUCHER_TYPE,
      voucherNo: entry.name,
    });
    for (const it of entry.items) {
      if (it.serials)
        await removeReceivedSerials(tx, {
          itemId: it.itemId,
          serials: parseSerials(it.serials),
        });
    }
    await tx.stockEntry.update({
      where: { id: entry.id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
  });
}

// ---- optional approval before posting ----

export async function requestStockEntryApproval(
  id: string,
  opts?: {
    assigneeUserId?: string | null;
    requestedById?: string | null;
    requestedByName?: string | null;
  },
) {
  const entry = await prisma.stockEntry.findUnique({ where: { id } });
  if (!entry) throw new Error("Stock Entry not found");
  if (entry.status !== "DRAFT") throw new Error("Only drafts can be sent for approval");
  if (entry.approvalStatus === "PENDING") throw new Error("Already awaiting approval");
  await prisma.stockEntry.update({
    where: { id },
    data: { approvalStatus: "PENDING", rejectionReason: null, approvedBy: null, approvedAt: null },
  });
  await notify({
    area: "stock",
    event: "STOCK_ENTRY_PENDING_APPROVAL",
    title: "Stock entry awaiting approval",
    message: `${entry.name} is pending approval`,
    severity: "ACTION",
    entityType: "StockEntry",
    entityId: id,
    href: `/stock/stock-entry/${id}`,
  });
  await createApprovalRequest({
    docType: "StockEntry",
    docId: id,
    docLabel: entry.name,
    title: entry.purpose.replace(/_/g, " ").toLowerCase(),
    area: "stock",
    href: `/stock/stock-entry/${id}`,
    requestedById: opts?.requestedById ?? null,
    requestedByName: opts?.requestedByName ?? null,
    assigneeUserId: opts?.assigneeUserId ?? null,
  });
}

export async function decideStockEntry(
  id: string,
  decision: { approve: boolean; reason?: string },
  by?: string | null,
  actor?: { id?: string | null; name?: string | null },
) {
  const entry = await prisma.stockEntry.findUnique({ where: { id } });
  if (!entry) throw new Error("Stock Entry not found");
  if (entry.status !== "DRAFT" || entry.approvalStatus !== "PENDING")
    throw new Error("Only entries awaiting approval can be approved or rejected");
  if (!decision.approve && !decision.reason?.trim())
    throw new Error("Give a reason for rejecting");
  if (decision.approve && by && entry.createdBy && by === entry.createdBy)
    throw new Error("You created this entry — someone else must approve it");
  await prisma.stockEntry.update({
    where: { id },
    data: decision.approve
      ? { approvalStatus: "APPROVED", approvedBy: by ?? null, approvedAt: new Date() }
      : {
          approvalStatus: "REJECTED",
          rejectionReason: decision.reason!.trim(),
          approvedBy: by ?? null,
          approvedAt: new Date(),
        },
  });
  await notify({
    area: "stock",
    event: decision.approve ? "STOCK_ENTRY_APPROVED" : "STOCK_ENTRY_REJECTED",
    title: decision.approve ? "Stock entry approved" : "Stock entry rejected",
    message: decision.approve
      ? `${entry.name} was approved`
      : `${entry.name} was rejected — ${decision.reason!.trim()}`,
    severity: decision.approve ? "SUCCESS" : "WARNING",
    entityType: "StockEntry",
    entityId: id,
    href: `/stock/stock-entry/${id}`,
  });
  await resolveApprovalRequest({
    docType: "StockEntry",
    docId: id,
    status: decision.approve ? "APPROVED" : "REJECTED",
    decidedById: actor?.id ?? null,
    decidedByName: actor?.name ?? by ?? null,
    note: decision.reason?.trim() || null,
  });
}
