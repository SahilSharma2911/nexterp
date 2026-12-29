import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  availableQty,
  createReservation,
  releaseReservation,
} from "@/lib/services/reservations";
import { createStockEntry, submitStockEntry } from "@/lib/services/stock-entry";
import { postStockLedger } from "@/lib/stock-ledger";
import { notify } from "@/lib/services/notifications";
import { ALLOCATION_PURPOSE_LABELS } from "@/features/allocation-trade/schema";
import type { SessionUser } from "@/lib/session";
import { sessionCanApprove, sessionCanWrite } from "@/lib/permissions";
import { visibleStoreIds } from "@/lib/services/production-stores";
import {
  createDeliveryNote,
  submitDeliveryNote,
} from "@/lib/services/delivery-note";
import {
  createSalesInvoice,
  submitSalesInvoice,
} from "@/lib/services/sales-invoice";
import type {
  ItemRequest,
  ItemRequestAnalytics,
  ItemRequestDecision,
  ItemRequestFormValues,
  ItemRequestListItem,
  ItemRequestChannel,
} from "@/features/item-requests/schema";
import { pickItemPrice, audienceForChannel } from "@/features/items/schema";
import {
  CHANNEL_RESERVATION_TYPE,
  PRIORITY_RANK,
  planApproval,
} from "@/features/item-requests/logic";

// Central Item Request management: every demand on stock (manufacturing,
// dealers / distributors, independent customers) is raised here, checked
// against available stock, approved / partly approved / rejected, reserved,
// and finally fulfilled through a posted Stock Entry.

const include = {
  sourceWarehouse: { select: { warehouseName: true } },
  targetWarehouse: { select: { warehouseName: true } },
  dealer: { select: { name: true, code: true } },
  customer: { select: { customerName: true } },
  lines: {
    include: { item: { select: { itemCode: true, itemName: true, stockUom: true } } },
    orderBy: { id: "asc" as const },
  },
} satisfies Prisma.ItemRequestInclude;

type Row = Prisma.ItemRequestGetPayload<{ include: typeof include }>;

function partyOf(r: Row): string | null {
  if (r.dealer) return `${r.dealer.name} (${r.dealer.code})`;
  if (r.customer) return r.customer.customerName;
  return null;
}

async function toRequest(r: Row): Promise<ItemRequest> {
  // Live availability per line, so the approver sees what can be given now.
  const avail = await Promise.all(
    r.lines.map((l) => availableQty(l.itemId, r.sourceWarehouseId)),
  );
  return {
    id: r.id,
    name: r.name,
    channel: r.channel,
    status: r.status,
    priority: r.priority,
    requiredBy: r.requiredBy?.toISOString() ?? null,
    sourceWarehouseId: r.sourceWarehouseId,
    sourceWarehouse: r.sourceWarehouse.warehouseName,
    targetWarehouseId: r.targetWarehouseId,
    targetWarehouse: r.targetWarehouse?.warehouseName ?? null,
    dealerId: r.dealerId,
    customerId: r.customerId,
    party: partyOf(r),
    referenceNo: r.referenceNo,
    usage: (r.usage as ItemRequest["usage"]) ?? null,
    warrantyClaimId: r.warrantyClaimId,
    purpose: r.purpose,
    remarks: r.remarks,
    requestedBy: r.requestedBy,
    decidedBy: r.decidedBy,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    rejectionReason: r.rejectionReason,
    approvalNote: r.approvalNote,
    fulfilledAt: r.fulfilledAt?.toISOString() ?? null,
    fulfilmentEntryNo: r.fulfilmentEntryNo,
    receivedAt: r.receivedAt?.toISOString() ?? null,
    receiptNote: r.receiptNote,
    createdAt: r.createdAt.toISOString(),
    lines: r.lines.map((l, i) => ({
      id: l.id,
      itemId: l.itemId,
      itemCode: l.item.itemCode,
      itemName: l.item.itemName,
      uom: l.item.stockUom,
      requestedQty: l.requestedQty,
      approvedQty: l.approvedQty,
      fulfilledQty: l.fulfilledQty,
      available: Math.max(0, avail[i].available),
      reserved: !!l.reservationId,
    })),
  };
}

async function nextName(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `IR-${year}-`;
  const last = await prisma.itemRequest.findFirst({
    where: { name: { startsWith: prefix } },
    orderBy: { name: "desc" },
    select: { name: true },
  });
  const n = last ? Number(last.name.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n).padStart(5, "0")}`;
}

// Notify a dealer's/distributor's own portal users. Dealers don't see area or
// role broadcasts, so stock movements to them must be addressed to each of their
// users personally (recipientUserId). No-op for non-dealer requests.
async function notifyDealerUsers(
  dealerId: string | null | undefined,
  n: { title: string; message: string; entityId: string; href?: string },
): Promise<void> {
  if (!dealerId) return;
  const users = await prisma.user.findMany({
    where: { dealerId, disabled: false },
    select: { id: true },
  });
  for (const u of users) {
    await notify({
      area: "system", // dealers see system + personally-addressed notices
      event: "DEALER_STOCK_UPDATE",
      title: n.title,
      message: n.message,
      severity: "INFO",
      entityType: "ItemRequest",
      entityId: n.entityId,
      href: n.href ?? "/portal/requests",
      recipientUserId: u.id,
    });
  }
}

export async function createItemRequest(
  v: ItemRequestFormValues,
  requestedBy?: string | null,
): Promise<ItemRequest> {
  const isDealer = v.channel === "DEALER" || v.channel === "DISTRIBUTOR";
  if (isDealer && !v.dealerId)
    throw new Error("Select the dealer / distributor raising this request");
  const ids = v.lines.map((l) => l.itemId);
  if (new Set(ids).size !== ids.length)
    throw new Error("Each item can appear only once on a request");
  const name = await nextName();
  const r = await prisma.itemRequest.create({
    data: {
      name,
      channel: v.channel,
      priority: v.priority,
      requiredBy: v.requiredBy ? new Date(v.requiredBy) : null,
      sourceWarehouseId: v.sourceWarehouseId,
      // A dealer transfer delivers into the dealer warehouse; a "For production"
      // grant transfers into a production (WIP) store. Both carry a target.
      targetWarehouseId:
        isDealer || v.channel === "MANUFACTURING" ? v.targetWarehouseId || null : null,
      dealerId: isDealer ? v.dealerId || null : null,
      customerId: v.channel === "INDEPENDENT_CUSTOMER" ? v.customerId || null : null,
      referenceNo: v.referenceNo?.trim() || null,
      usage: v.usage || null,
      warrantyClaimId: v.usage === "WARRANTY_SERVICE" ? v.warrantyClaimId || null : null,
      purpose: v.purpose?.trim() || null,
      remarks: v.remarks?.trim() || null,
      requestedBy: requestedBy ?? null,
      lines: {
        create: v.lines.map((l) => ({ itemId: l.itemId, requestedQty: l.qty })),
      },
    },
    include,
  });
  await notify({
    area: "stock",
    event: "ITEM_REQUEST_RAISED",
    title: "New item request",
    message: `${name} was raised${isDealer ? " by a dealer/distributor" : ""} (${v.lines.length} item${v.lines.length === 1 ? "" : "s"})`,
    severity: "ACTION",
    entityType: "ItemRequest",
    entityId: r.id,
    href: `/stock/item-requests/${r.id}`,
  });

  // Hybrid model: a dealer under a distributor can be supplied by that
  // distributor — so also tell the distributor (personal portal notice) that
  // its dealer needs stock, with a link to fulfil it.
  if (isDealer && v.dealerId) {
    const dealer = await prisma.dealer.findUnique({
      where: { id: v.dealerId },
      select: { name: true, parentDistributorId: true },
    });
    if (dealer?.parentDistributorId) {
      const distUsers = await prisma.user.findMany({
        where: { dealerId: dealer.parentDistributorId, disabled: false },
        select: { id: true },
      });
      for (const u of distUsers) {
        await notify({
          area: "system",
          event: "DEALER_REQUEST_RAISED",
          title: "Your dealer needs stock",
          message: `${dealer.name} raised ${name} (${v.lines.length} item${v.lines.length === 1 ? "" : "s"}) — you can fulfil it from your stock.`,
          severity: "ACTION",
          entityType: "ItemRequest",
          entityId: r.id,
          href: "/portal/network",
          recipientUserId: u.id,
        });
      }
    }
  }
  return toRequest(r);
}

// Set / change the customer (independent sale) or the dealer delivery warehouse
// on a still-open request — so you can supply the party at fulfilment time even
// if it wasn't picked when the request was raised.
export async function setItemRequestParty(
  id: string,
  values: { customerId?: string | null; targetWarehouseId?: string | null },
): Promise<ItemRequest> {
  const r = await prisma.itemRequest.findUnique({ where: { id } });
  if (!r) throw new Error("Item request not found");
  if (r.status === "FULFILLED" || r.status === "CANCELLED")
    throw new Error("This request is closed — its customer / warehouse can't be changed");
  const data: Prisma.ItemRequestUncheckedUpdateInput = {};
  if (values.customerId !== undefined) data.customerId = values.customerId || null;
  if (values.targetWarehouseId !== undefined)
    data.targetWarehouseId = values.targetWarehouseId || null;
  const updated = await prisma.itemRequest.update({ where: { id }, data, include });
  return toRequest(updated);
}

export async function getItemRequest(id: string): Promise<ItemRequest | null> {
  const r = await prisma.itemRequest.findUnique({ where: { id }, include });
  return r ? toRequest(r) : null;
}

export async function listItemRequests(
  filter: {
    status?: string;
    channel?: string;
    dealerId?: string;
    q?: string;
  },
  session: SessionUser | null = null,
): Promise<ItemRequestListItem[]> {
  const where: Prisma.ItemRequestWhereInput = {};
  if (filter.status === "OPEN") where.status = { in: ["PENDING", "APPROVED", "PARTIALLY_APPROVED"] };
  else if (filter.status) where.status = filter.status as ItemRequest["status"];
  if (filter.channel) where.channel = filter.channel as ItemRequestChannel;
  if (filter.dealerId) where.dealerId = filter.dealerId;
  // Staff-initiated allocations/sales (raised from the allocation form) live on
  // the Allocations tab, not the Requests inbox — keep them out of here.
  else where.purpose = { notIn: ALLOCATION_PURPOSE_LABELS };
  if (filter.q)
    where.OR = [
      { name: { contains: filter.q, mode: "insensitive" } },
      { referenceNo: { contains: filter.q, mode: "insensitive" } },
      { dealer: { name: { contains: filter.q, mode: "insensitive" } } },
      { customer: { customerName: { contains: filter.q, mode: "insensitive" } } },
    ];
  // Visibility: whoever approves or fulfils requests (Admin / an approver / a
  // Stock writer) sees the whole inbox. Everyone else — e.g. a production team —
  // sees only requests into their own store(s), or ones they raised themselves.
  if (session) {
    const seesAll =
      session.role === "ADMIN" ||
      sessionCanApprove(session, "stock") ||
      sessionCanWrite(session, "stock");
    if (!seesAll) {
      const storeIds = await visibleStoreIds(session);
      const mine: Prisma.ItemRequestWhereInput[] = [];
      if (storeIds && storeIds.length)
        mine.push({ targetWarehouseId: { in: storeIds } });
      if (session.name) mine.push({ requestedBy: session.name });
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
        { OR: mine.length ? mine : [{ id: "00000000-0000-0000-0000-000000000000" }] },
      ];
    }
  }
  const rows = await prisma.itemRequest.findMany({ where, include, take: 500 });
  // Priority queue: urgent first, then earliest required-by, then oldest.
  rows.sort((a, b) => {
    const p = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    if (p) return p;
    const da = a.requiredBy?.getTime() ?? Infinity;
    const db = b.requiredBy?.getTime() ?? Infinity;
    if (da !== db) return da - db;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    channel: r.channel,
    status: r.status,
    priority: r.priority,
    usage: (r.usage as ItemRequestListItem["usage"]) ?? null,
    requiredBy: r.requiredBy?.toISOString() ?? null,
    party: partyOf(r),
    sourceWarehouse: r.sourceWarehouse.warehouseName,
    lineCount: r.lines.length,
    requestedQty: r.lines.reduce((s, l) => s + l.requestedQty, 0),
    approvedQty: r.lines.reduce((s, l) => s + l.approvedQty, 0),
    purpose: r.purpose ?? null,
    receivedAt: r.receivedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

// Dealer confirms they received a fulfilled allocation (goods-received). Scoped:
// only that dealer, only their own fulfilled-but-unreceived request.
export async function confirmDealerReceipt(
  requestId: string,
  dealerId: string,
  note?: string | null,
): Promise<void> {
  const r = await prisma.itemRequest.findUnique({
    where: { id: requestId },
    select: { dealerId: true, status: true, receivedAt: true, name: true },
  });
  if (!r || r.dealerId !== dealerId)
    throw new Error("That request isn't yours.");
  if (r.status !== "FULFILLED")
    throw new Error("Only a dispatched allocation can be confirmed as received.");
  if (r.receivedAt) return; // already confirmed — idempotent

  const n = note?.trim() || null;
  await prisma.itemRequest.update({
    where: { id: requestId },
    data: { receivedAt: new Date(), receiptNote: n },
  });
  // Let the stock team know the dealer has it.
  await notify({
    area: "stock",
    event: "DEALER_RECEIPT_CONFIRMED",
    title: `${r.name} received`,
    message: `The dealer confirmed receipt of ${r.name}.${n ? ` Note: ${n}` : ""}`,
    severity: "INFO",
    entityType: "ItemRequest",
    entityId: requestId,
    href: `/stock/item-requests/${requestId}`,
  });
}

// Approve (fully / partly) and reserve the approved qty from the source
// warehouse. `decision.lines` gives the qty to approve per line; omitted lines
// default to as much as is available, capped at the requested qty.
export async function approveItemRequest(
  id: string,
  decision: ItemRequestDecision,
  decidedBy?: string | null,
): Promise<ItemRequest> {
  const r = await prisma.itemRequest.findUnique({ where: { id }, include });
  if (!r) throw new Error("Item request not found");
  if (r.status !== "PENDING") throw new Error("Only pending requests can be approved");

  // Claim it so two approvers clicking at once can't both reserve stock.
  const claim = await prisma.itemRequest.updateMany({
    where: { id, status: "PENDING" },
    data: { status: "APPROVED" },
  });
  if (claim.count === 0) throw new Error("This request was just decided by someone else");
  const unclaim = () =>
    prisma.itemRequest.update({ where: { id }, data: { status: "PENDING" } });

  const avail = await Promise.all(
    r.lines.map((l) => availableQty(l.itemId, r.sourceWarehouseId)),
  );
  const plan = planApproval(
    r.lines.map((l, i) => ({
      id: l.id,
      requestedQty: l.requestedQty,
      available: Math.max(0, avail[i].available),
      approveQty: decision.lines?.find((d) => d.lineId === l.id)?.qty,
    })),
  );
  if (plan.totalApproved <= 0) {
    await unclaim();
    throw new Error("Nothing can be approved — no stock available. Reject it or raise a purchase.");
  }

  const made: string[] = [];
  try {
    for (const p of plan.lines) {
      if (p.approvedQty <= 0) continue;
      const line = r.lines.find((l) => l.id === p.id)!;
      const res = await createReservation({
        itemId: line.itemId,
        warehouseId: r.sourceWarehouseId,
        qty: p.approvedQty,
        referenceType: CHANNEL_RESERVATION_TYPE[r.channel],
        referenceNo: r.name,
        remarks: `Item request ${r.name}`,
      });
      made.push(res.id);
      await prisma.itemRequestLine.update({
        where: { id: p.id },
        data: { approvedQty: p.approvedQty, reservationId: res.id },
      });
    }
  } catch (e) {
    // Undo any holds already placed so the request stays cleanly pending.
    for (const rid of made) await releaseReservation(rid).catch(() => {});
    await prisma.itemRequestLine.updateMany({
      where: { requestId: id },
      data: { approvedQty: 0, reservationId: null },
    });
    await unclaim();
    throw e;
  }

  const note = decision.note?.trim() || null;
  const updated = await prisma.itemRequest.update({
    where: { id },
    data: {
      status: plan.full ? "APPROVED" : "PARTIALLY_APPROVED",
      decidedBy: decidedBy ?? null,
      decidedAt: new Date(),
      approvalNote: note,
    },
    include,
  });
  // Tell the dealer their allocation/request was approved.
  if (r.channel === "DEALER" || r.channel === "DISTRIBUTOR") {
    await notifyDealerUsers(r.dealerId, {
      title: `${r.name} approved`,
      message: `Your allocation ${r.name} was ${plan.full ? "approved" : "partly approved"} — stock will be dispatched shortly.${note ? ` Note: ${note}` : ""}`,
      entityId: id,
      href: `/portal/requests/${id}`,
    });
  }
  return toRequest(updated);
}

export async function rejectItemRequest(
  id: string,
  reason: string,
  decidedBy?: string | null,
): Promise<ItemRequest> {
  const r = await prisma.itemRequest.findUnique({ where: { id } });
  if (!r) throw new Error("Item request not found");
  if (r.status !== "PENDING") throw new Error("Only pending requests can be rejected");
  if (!reason.trim()) throw new Error("Give a reason for rejecting");
  const updated = await prisma.itemRequest.update({
    where: { id },
    data: {
      status: "REJECTED",
      rejectionReason: reason.trim(),
      decidedBy: decidedBy ?? null,
      decidedAt: new Date(),
    },
    include,
  });
  return toRequest(updated);
}

// Cancel a request; any reserved stock is released back to available.
export async function cancelItemRequest(id: string): Promise<ItemRequest> {
  const r = await prisma.itemRequest.findUnique({ where: { id }, include: { lines: true } });
  if (!r) throw new Error("Item request not found");
  if (r.status === "FULFILLED" || r.status === "CANCELLED")
    throw new Error("This request is already closed");
  for (const l of r.lines)
    if (l.reservationId) await releaseReservation(l.reservationId).catch(() => {});
  const updated = await prisma.itemRequest.update({
    where: { id },
    data: { status: "CANCELLED" },
    include,
  });
  return toRequest(updated);
}

// A REJECT request pulls defective stock to be scrapped — write each line off
// the ledger (valued write-off), not deliver it anywhere. One transaction so a
// mid-list failure rolls everything back and the holds can be restored.
async function writeOffRequestLines(
  r: { name: string; sourceWarehouseId: string },
  lines: { itemId: string; approvedQty: number }[],
): Promise<string> {
  const voucherNo = `WO-${r.name}`;
  await prisma.$transaction(async (tx) => {
    for (const l of lines) {
      await postStockLedger(tx, {
        itemId: l.itemId,
        warehouseId: r.sourceWarehouseId,
        actualQty: -l.approvedQty,
        voucherType: "Stock Write-Off",
        voucherNo,
        postingAt: new Date(),
      });
    }
  });
  return voucherNo;
}

// Move the approved stock, picking the deduction document by channel AND the
// request's usage (MoM #11 bifurcation) so each case is booked correctly:
//   • Reject            → Stock Write-Off  (scrapped off the ledger)
//   • Warranty service  → Material Issue   (consumed free — never a sale)
//   • For sale / —      → by channel:
//       – Dealer / Distributor    → Stock Transfer (consignment)
//       – Independent Customer    → Delivery Note  (commercial sale)
//       – Manufacturing / Internal→ Material Issue (consumed)
export async function fulfilItemRequest(
  id: string,
  dispatchNote?: string | null,
): Promise<ItemRequest> {
  const r = await prisma.itemRequest.findUnique({ where: { id }, include });
  if (!r) throw new Error("Item request not found");
  if (r.status !== "APPROVED" && r.status !== "PARTIALLY_APPROVED")
    throw new Error("Only approved requests can be fulfilled");
  const lines = r.lines.filter((l) => l.approvedQty > 0);
  const isDealer = r.channel === "DEALER" || r.channel === "DISTRIBUTOR";
  const isSale = r.channel === "INDEPENDENT_CUSTOMER";
  // Usage overrides the channel's default booking. Warranty/reject never
  // transfer to a dealer or book a sale.
  const isReject = r.usage === "REJECT";
  const isWarranty = r.usage === "WARRANTY_SERVICE";
  // A "For production" request GRANTS materials into a Production store (a WIP
  // warehouse) rather than consuming them — the Work Order later builds from
  // that store. So a MANUFACTURING request with a target store is a transfer,
  // not an issue.
  const isProductionGrant =
    r.channel === "MANUFACTURING" && !!r.targetWarehouseId && !isWarranty && !isReject;
  const isTransfer = (isDealer || isProductionGrant) && !isWarranty && !isReject;
  const bookAsSale = isSale && !isWarranty && !isReject;
  if (isTransfer && !r.targetWarehouseId)
    throw new Error("Set the warehouse to transfer into before fulfilling");
  if (bookAsSale && !r.customerId)
    throw new Error("Set the customer before fulfilling an independent-customer sale");

  // Selling price per item for the Delivery Note lines (commercial sale only).
  // Picks the tier that matches the buyer — an independent-customer sale uses
  // the Customer Price (falling back to Basic). See pickItemPrice().
  const rateByItem = new Map<string, number>();
  if (bookAsSale) {
    const audience = audienceForChannel(r.channel);
    const priced = await prisma.item.findMany({
      where: { id: { in: lines.map((l) => l.itemId) } },
      select: {
        id: true,
        salesRate: true,
        dealerPrice: true,
        customerPrice: true,
        valuationRate: true,
      },
    });
    for (const it of priced)
      rateByItem.set(
        it.id,
        pickItemPrice(
          {
            salesRate: Number(it.salesRate),
            dealerPrice: Number(it.dealerPrice),
            customerPrice: Number(it.customerPrice),
            valuationRate: Number(it.valuationRate),
          },
          audience,
        ),
      );
  }

  // Claim it so a double click can't post the stock twice.
  const claim = await prisma.itemRequest.updateMany({
    where: { id, status: r.status },
    data: { status: "FULFILLED" },
  });
  if (claim.count === 0) throw new Error("This request is already being fulfilled");

  // Release the holds so the posting can take the reserved units. A hold that
  // is already closed (e.g. settled by another issue) is simply skipped.
  const released: string[] = [];
  for (const l of lines) {
    if (!l.reservationId) continue;
    try {
      await releaseReservation(l.reservationId);
      released.push(l.id);
    } catch {
      /* already closed — nothing to release */
    }
  }
  let entryName: string;
  let draftId: string | null = null;
  let draftKind: "stockEntry" | "deliveryNote" = "stockEntry";
  try {
    if (isReject) {
      // Defective stock being pulled → scrapped off the ledger, not delivered.
      entryName = await writeOffRequestLines(r, lines);
    } else if (bookAsSale) {
      // Commercial sale to an independent customer → Delivery Note, which
      // deducts stock as a sale (voucherType "Delivery Note") — deliberately a
      // different transaction type from manufacturing's Material Issue.
      const dn = await createDeliveryNote({
        customerId: r.customerId!,
        warehouseId: r.sourceWarehouseId,
        salesOrderId: null,
        remarks: `Item request ${r.name}`,
        items: lines.map((l) => ({
          itemId: l.itemId,
          qty: l.approvedQty,
          rate: rateByItem.get(l.itemId) ?? 0,
        })),
      });
      draftId = dn.id;
      draftKind = "deliveryNote";
      await submitDeliveryNote(dn.id);
      entryName = dn.name;
      // Out-of-warranty sale → raise the customer's invoice alongside the
      // delivery ("customer pays" flow). Best-effort: the stock has already
      // moved, so a billing hiccup must not roll it back — bill manually if so.
      try {
        const inv = await createSalesInvoice({
          customerId: r.customerId!,
          dueDate: null,
          remarks: `Item request ${r.name} · delivery ${dn.name}`,
          items: lines.map((l) => ({
            itemId: l.itemId,
            qty: l.approvedQty,
            rate: rateByItem.get(l.itemId) ?? 0,
          })),
        });
        // Post it so it's a live receivable ready for payment, not a draft.
        await submitSalesInvoice(inv.id);
        entryName = `${dn.name} · ${inv.name}`;
      } catch {
        /* delivery stands; invoice can be raised manually from Selling */
      }
    } else {
      // Material Issue (consumed free — manufacturing / internal / warranty
      // service) or a Stock Transfer into a dealer warehouse (for-sale dealer).
      const entry = await createStockEntry({
        purpose: isTransfer ? "MATERIAL_TRANSFER" : "MATERIAL_ISSUE",
        fromWarehouseId: r.sourceWarehouseId,
        toWarehouseId: isTransfer ? r.targetWarehouseId : null,
        remarks: `Item request ${r.name}${partyOf(r) ? ` — ${partyOf(r)}` : ""}${isWarranty ? " (warranty service)" : ""}`,
        items: lines.map((l) => ({
          itemId: l.itemId,
          qty: l.approvedQty,
          basicRate: 0,
          isFinishedItem: false,
          note: r.name,
          batchNo: "",
          batchExpiry: "",
          serials: "",
        })),
      });
      draftId = entry.id;
      // Tag a manufacturing issue so it's booked as production consumption,
      // not a generic "other issue" (keeps the production / sale split right).
      if (r.channel === "MANUFACTURING" && !isTransfer) {
        await prisma.stockEntry.update({
          where: { id: entry.id },
          data: { receiptType: "MANUFACTURING" },
        });
      }
      await submitStockEntry(entry.id);
      entryName = entry.name;
      // Warranty issue tied to a claim → record the parts on that claim so the
      // warranty module tracks what was consumed under warranty.
      if (isWarranty && r.warrantyClaimId) {
        const named = await prisma.item.findMany({
          where: { id: { in: lines.map((l) => l.itemId) } },
          select: { id: true, itemCode: true, itemName: true },
        });
        const byId = new Map(named.map((i) => [i.id, i]));
        await prisma.claimPart.createMany({
          data: lines.map((l) => ({
            claimId: r.warrantyClaimId!,
            itemId: l.itemId,
            partNumber: byId.get(l.itemId)?.itemCode ?? null,
            partName: byId.get(l.itemId)?.itemName ?? "Part",
            qty: l.approvedQty,
          })),
        });
      }
    }
  } catch (e) {
    // Don't leave a stray draft behind.
    if (draftId) {
      if (draftKind === "deliveryNote")
        await prisma.deliveryNote.delete({ where: { id: draftId } }).catch(() => {});
      else await prisma.stockEntry.delete({ where: { id: draftId } }).catch(() => {});
    }
    // Put the holds back. If the stock has gone meanwhile, the line can no
    // longer be held — reset it so the request is re-approved, not silently
    // shown as reserved.
    let lost = false;
    for (const l of lines.filter((x) => released.includes(x.id))) {
      const res = await createReservation({
        itemId: l.itemId,
        warehouseId: r.sourceWarehouseId,
        qty: l.approvedQty,
        referenceType: CHANNEL_RESERVATION_TYPE[r.channel],
        referenceNo: r.name,
        remarks: `Item request ${r.name}`,
      }).catch(() => null);
      if (!res) lost = true;
      await prisma.itemRequestLine.update({
        where: { id: l.id },
        data: res ? { reservationId: res.id } : { reservationId: null, approvedQty: 0 },
      });
    }
    await prisma.itemRequest.update({
      where: { id },
      data: { status: lost ? "PENDING" : r.status },
    });
    if (lost)
      throw new Error(
        `${(e as Error).message} — the reserved stock was taken meanwhile, so this request is back to pending approval.`,
      );
    throw e;
  }

  // The released holds were consumed by this posting — record them as fulfilled.
  for (const l of lines)
    if (l.reservationId)
      await prisma.stockReservation.update({
        where: { id: l.reservationId },
        data: { status: "FULFILLED" },
      });
  for (const l of lines)
    await prisma.itemRequestLine.update({
      where: { id: l.id },
      data: { fulfilledQty: l.approvedQty },
    });
  const updated = await prisma.itemRequest.update({
    where: { id },
    data: { status: "FULFILLED", fulfilledAt: new Date(), fulfilmentEntryNo: entryName },
    include,
  });
  // Tell the dealer the stock has shipped to their warehouse.
  if (r.channel === "DEALER" || r.channel === "DISTRIBUTOR")
    await notifyDealerUsers(r.dealerId, {
      title: `Stock dispatched · ${r.name}`,
      message: `${r.name} has been dispatched and is in transit — confirm receipt once it reaches your warehouse.${dispatchNote?.trim() ? ` Note: ${dispatchNote.trim()}` : ""}`,
      entityId: id,
      href: `/portal/requests/${id}`,
    });
  return toRequest(updated);
}

// Who is asking for what, and how much of it has been allotted.
export async function itemRequestAnalytics(): Promise<ItemRequestAnalytics> {
  const [byChannelStatus, lines, pendingCount, urgent] = await Promise.all([
    prisma.itemRequest.groupBy({ by: ["channel", "status"], _count: true }),
    prisma.itemRequestLine.findMany({
      where: { request: { status: { notIn: ["CANCELLED"] } } },
      select: {
        requestedQty: true,
        approvedQty: true,
        fulfilledQty: true,
        request: { select: { channel: true, status: true } },
      },
    }),
    prisma.itemRequest.count({ where: { status: "PENDING" } }),
    prisma.itemRequest.count({
      where: { status: "PENDING", priority: { in: ["HIGH", "URGENT"] } },
    }),
  ]);
  const channels = new Map<
    ItemRequestChannel,
    { requests: number; requested: number; allotted: number; fulfilled: number }
  >();
  const get = (c: ItemRequestChannel) => {
    if (!channels.has(c)) channels.set(c, { requests: 0, requested: 0, allotted: 0, fulfilled: 0 });
    return channels.get(c)!;
  };
  for (const g of byChannelStatus) if (g.status !== "CANCELLED") get(g.channel).requests += g._count;
  let shortage = 0;
  for (const l of lines) {
    const c = get(l.request.channel);
    c.requested += l.requestedQty;
    c.allotted += l.approvedQty;
    c.fulfilled += l.fulfilledQty;
    if (l.request.status === "APPROVED" || l.request.status === "PARTIALLY_APPROVED")
      shortage += Math.max(0, l.requestedQty - l.approvedQty);
  }
  return {
    pending: pendingCount,
    urgentPending: urgent,
    awaitingFulfilment: byChannelStatus
      .filter((g) => g.status === "APPROVED" || g.status === "PARTIALLY_APPROVED")
      .reduce((s, g) => s + g._count, 0),
    shortageQty: shortage,
    byChannel: [...channels].map(([channel, v]) => ({ channel, ...v })),
  };
}
