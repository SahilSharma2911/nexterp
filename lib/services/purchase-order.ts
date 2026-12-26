import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { adjustBinReservation } from "@/lib/bin";
import {
  assertDifferentApprover,
  assertItemsPurchasable,
  assertSupplierActive,
} from "@/lib/services/party-guards";
import { emitEvent } from "@/lib/services/outbox";
import { recordAudit } from "@/lib/services/audit-log";
import { notify } from "@/lib/services/notifications";
import {
  createApprovalRequest,
  resolveApprovalRequest,
} from "@/lib/services/approvals";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  PurchaseOrderDetail,
  PurchaseOrderFormValues,
  PurchaseOrderListItem,
} from "@/features/purchase-order/schema";

const SORTABLE = ["name", "totalQty", "totalAmount", "createdAt"] as const;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// POs at or above this grand total need Finance sign-off (surfaced as advisory;
// enforced by role in phase P7).
export const PO_FINANCE_THRESHOLD = 500_000;

type Filters = {
  status?: string;
  approvalStatus?: string;
  report?: string; // "outstanding" | "delayed"
};

function validate(input: PurchaseOrderFormValues) {
  if (!input.supplierId) throw new Error("Select a supplier");
  if (!input.warehouseId) throw new Error("Select a warehouse");
  if (!input.items?.length) throw new Error("Add at least one item");
  for (const it of input.items) {
    if (!it.itemId) throw new Error("Every row needs an item");
    if (!(Number(it.qty) > 0)) throw new Error("Quantity must be positive");
  }
}

function buildRows(input: PurchaseOrderFormValues) {
  let totalQty = 0;
  let net = 0;
  const rows = input.items.map((it) => {
    const qty = Number(it.qty);
    const rate = Number(it.rate) || 0;
    const amount = round2(qty * rate);
    totalQty += qty;
    net += amount;
    return { itemId: it.itemId, qty, rate, amount };
  });
  const totalAmount = round2(net);
  const taxPercent = input.taxPercent ?? null;
  const taxAmount = round2((totalAmount * (taxPercent ?? 0)) / 100);
  const grandTotal = round2(totalAmount + taxAmount);
  return { rows, totalQty, totalAmount, taxPercent, taxAmount, grandTotal };
}

function receiptStatusOf(
  status: string,
  items: { qty: number; receivedQty: number }[],
) {
  if (status === "CANCELLED") return "Cancelled";
  if (status === "COMPLETED") return "Fully Received";
  if (status === "TO_FULFILL")
    return items.some((i) => i.receivedQty > 1e-6) ? "Partially Received" : "Open";
  return "Draft";
}

export async function listPurchaseOrders(
  p: ListParams,
  filters: Filters = {},
): Promise<ListResponse<PurchaseOrderListItem>> {
  const now = new Date();
  const and: Prisma.PurchaseOrderWhereInput[] = [];
  if (p.search) and.push({ name: { contains: p.search, mode: "insensitive" } });
  if (filters.status) and.push({ status: filters.status as never });
  if (filters.approvalStatus)
    and.push({ approvalStatus: filters.approvalStatus as never });
  if (filters.report === "outstanding") and.push({ status: "TO_FULFILL" });
  if (filters.report === "delayed")
    and.push({ status: "TO_FULFILL", requiredBy: { lt: now } });
  const where: Prisma.PurchaseOrderWhereInput = and.length ? { AND: and } : {};
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });

  const [rows, total] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        supplier: { select: { supplierName: true } },
        items: { select: { qty: true, receivedQty: true } },
      },
    }),
    prisma.purchaseOrder.count({ where }),
  ]);

  return {
    rows: rows.map((r) => ({
      id: r.id,
      name: r.name,
      supplier: r.supplier.supplierName,
      status: r.status,
      approvalStatus: r.approvalStatus,
      receiptStatus: receiptStatusOf(r.status, r.items),
      grandTotal: Number(r.grandTotal),
      requiresFinanceApproval: Number(r.grandTotal) >= PO_FINANCE_THRESHOLD,
      totalQty: r.totalQty,
      totalAmount: Number(r.totalAmount),
      itemCount: r.items.length,
      requiredBy: r.requiredBy ? r.requiredBy.toISOString() : null,
      delayed:
        r.status === "TO_FULFILL" && !!r.requiredBy && r.requiredBy < now,
    })),
    total,
    page: p.page,
    limit: p.limit,
  };
}

export type PoPrintData = {
  name: string;
  status: string;
  approvalStatus: string;
  postingAt: string;
  requiredBy: string | null;
  approvedBy: string | null;
  version: number;
  totalAmount: number;
  taxPercent: number | null;
  taxAmount: number;
  grandTotal: number;
  remarks: string | null;
  supplier: {
    name: string;
    code: string | null;
    address: string;
    phone: string | null;
    email: string | null;
    gstin: string | null;
    paymentTerms: string | null;
    deliveryTerms: string | null;
  };
  shipTo: { name: string; address: string; phone: string | null; email: string | null };
  items: {
    id: string;
    itemCode: string;
    itemName: string;
    description: string | null;
    qty: number;
    rate: number;
    amount: number;
  }[];
};

const joinAddr = (...p: (string | null | undefined)[]) =>
  p.map((x) => x?.trim()).filter(Boolean).join(", ");

// Enriched Purchase Order data for the printable PO document: full vendor &
// ship-to addresses, terms and line descriptions (not in the lean detail view).
export async function getPurchaseOrderForPrint(
  id: string,
): Promise<PoPrintData | null> {
  const r = await prisma.purchaseOrder.findUnique({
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
          paymentTerms: true,
          deliveryTerms: true,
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
          phone: true,
          email: true,
        },
      },
      items: {
        include: {
          item: { select: { itemCode: true, itemName: true, description: true } },
        },
      },
    },
  });
  if (!r) return null;
  const s = r.supplier;
  const w = r.warehouse;
  return {
    name: r.name,
    status: r.status,
    approvalStatus: r.approvalStatus,
    postingAt: r.postingAt.toISOString(),
    requiredBy: r.requiredBy ? r.requiredBy.toISOString() : null,
    approvedBy: r.approvedBy,
    version: r.version,
    totalAmount: Number(r.totalAmount),
    taxPercent: r.taxPercent != null ? Number(r.taxPercent) : null,
    taxAmount: Number(r.taxAmount),
    grandTotal: Number(r.grandTotal),
    remarks: r.remarks,
    supplier: {
      name: s.supplierName,
      code: s.code,
      address: joinAddr(s.addressLine1, s.addressLine2, s.city, s.state, s.country, s.postalCode),
      phone: s.phone,
      email: s.email,
      gstin: s.gstin,
      paymentTerms: s.paymentTerms,
      deliveryTerms: s.deliveryTerms,
    },
    shipTo: {
      name: w.warehouseName,
      address: joinAddr(w.addressLine1, w.addressLine2, w.city, w.state, w.postalCode),
      phone: w.phone,
      email: w.email,
    },
    items: r.items.map((it) => ({
      id: it.id,
      itemCode: it.item.itemCode,
      itemName: it.item.itemName,
      description: it.item.description,
      qty: it.qty,
      rate: Number(it.rate),
      amount: Number(it.amount),
    })),
  };
}

// Scan-to-track: match a scanned/typed value against the PO number (the barcode
// on the PO document encodes its number).
export async function purchaseOrderByBarcode(code: string) {
  const c = code.trim();
  if (!c) return null;
  return prisma.purchaseOrder.findFirst({
    where: { name: { equals: c, mode: "insensitive" } },
    select: { id: true, name: true, status: true },
  });
}

export type PurchaseOverview = {
  totalValue: number;
  totalCount: number;
  receivedValue: number;
  pendingValue: number;
  pendingApprovals: number;
  overdue: number;
  partiallyReceived: number;
  completed: number;
};

// Purchase Overview KPIs for the Purchase Orders page (the 8-card dashboard).
export async function getPurchaseOverview(): Promise<PurchaseOverview> {
  const now = new Date();
  const [pos, recvAgg] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where: { status: { not: "CANCELLED" } },
      select: {
        status: true,
        approvalStatus: true,
        grandTotal: true,
        requiredBy: true,
        items: { select: { qty: true, receivedQty: true } },
      },
    }),
    prisma.purchaseReceipt.aggregate({
      _sum: { totalAmount: true },
      where: { status: "SUBMITTED" },
    }),
  ]);

  let totalValue = 0,
    pendingApprovals = 0,
    overdue = 0,
    partiallyReceived = 0,
    completed = 0;
  for (const p of pos) {
    totalValue += Number(p.grandTotal);
    if (p.approvalStatus === "PENDING") pendingApprovals += 1;
    if (p.status === "COMPLETED") completed += 1;
    if (p.status === "TO_FULFILL" && p.requiredBy && p.requiredBy < now) overdue += 1;
    if (p.status === "TO_FULFILL" && p.items.some((i) => i.receivedQty > 1e-6))
      partiallyReceived += 1;
  }
  const receivedValue = round2(Number(recvAgg._sum.totalAmount ?? 0));

  return {
    totalValue: round2(totalValue),
    totalCount: pos.length,
    receivedValue,
    pendingValue: round2(Math.max(0, totalValue - receivedValue)),
    pendingApprovals,
    overdue,
    partiallyReceived,
    completed,
  };
}

export type SupplierBreakdownRow = {
  id: string;
  name: string;
  orders: number;
  open: number;
  totalValue: number;
  received: number;
  pending: number;
};
export type WarehouseBreakdownRow = {
  id: string;
  name: string;
  totalValue: number;
  pos: { id: string | null; name: string; value: number; qty: number }[];
};

// Owner drill-downs for the Purchase dashboard: value by supplier (links to each
// supplier's entities) and, per warehouse, which POs' goods were received there.
export async function getPurchaseBreakdowns(): Promise<{
  bySupplier: SupplierBreakdownRow[];
  byWarehouse: WarehouseBreakdownRow[];
}> {
  const [pos, receipts] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where: { status: { not: "CANCELLED" } },
      select: {
        supplierId: true,
        supplier: { select: { supplierName: true } },
        status: true,
        grandTotal: true,
      },
    }),
    prisma.purchaseReceipt.findMany({
      where: { status: "SUBMITTED" },
      select: {
        supplierId: true,
        warehouseId: true,
        warehouse: { select: { warehouseName: true } },
        totalAmount: true,
        purchaseOrderId: true,
        purchaseOrder: { select: { name: true } },
        items: { select: { qty: true } },
      },
    }),
  ]);

  // ---- by supplier ----
  const sup = new Map<
    string,
    { name: string; orders: number; open: number; totalValue: number; received: number }
  >();
  for (const p of pos) {
    const e =
      sup.get(p.supplierId) ??
      { name: p.supplier.supplierName, orders: 0, open: 0, totalValue: 0, received: 0 };
    e.orders += 1;
    if (p.status === "TO_FULFILL") e.open += 1;
    e.totalValue += Number(p.grandTotal);
    sup.set(p.supplierId, e);
  }
  for (const r of receipts) {
    const e = sup.get(r.supplierId);
    if (e) e.received += Number(r.totalAmount);
  }
  const bySupplier: SupplierBreakdownRow[] = Array.from(sup.entries())
    .map(([id, e]) => ({
      id,
      name: e.name,
      orders: e.orders,
      open: e.open,
      totalValue: round2(e.totalValue),
      received: round2(e.received),
      pending: round2(Math.max(0, e.totalValue - e.received)),
    }))
    .sort((a, b) => b.totalValue - a.totalValue);

  // ---- by warehouse (which PO's goods sit where) ----
  const wh = new Map<
    string,
    { name: string; pos: Map<string, { name: string; value: number; qty: number }> }
  >();
  for (const r of receipts) {
    const e = wh.get(r.warehouseId) ?? { name: r.warehouse.warehouseName, pos: new Map() };
    const key = r.purchaseOrderId ?? "standalone";
    const po = e.pos.get(key) ?? {
      name: r.purchaseOrder?.name ?? "Standalone receipt",
      value: 0,
      qty: 0,
    };
    po.value += Number(r.totalAmount);
    po.qty += r.items.reduce((s, i) => s + i.qty, 0);
    e.pos.set(key, po);
    wh.set(r.warehouseId, e);
  }
  const byWarehouse: WarehouseBreakdownRow[] = Array.from(wh.entries())
    .map(([id, e]) => {
      const poList = Array.from(e.pos.entries())
        .map(([poId, v]) => ({
          id: poId === "standalone" ? null : poId,
          name: v.name,
          value: round2(v.value),
          qty: round2(v.qty),
        }))
        .sort((a, b) => b.value - a.value);
      return {
        id,
        name: e.name,
        totalValue: round2(poList.reduce((s, p) => s + p.value, 0)),
        pos: poList,
      };
    })
    .sort((a, b) => b.totalValue - a.totalValue);

  return { bySupplier, byWarehouse };
}

export async function getPurchaseOrder(
  id: string,
): Promise<PurchaseOrderDetail | null> {
  const r = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      supplier: { select: { supplierName: true } },
      warehouse: { select: { warehouseName: true } },
      requisition: { select: { id: true, name: true, bomName: true } },
      items: { include: { item: { select: { itemCode: true, itemName: true } } } },
      revisions: { orderBy: { version: "desc" } },
    },
  });
  if (!r) return null;
  const now = new Date();
  const grandTotal = Number(r.grandTotal);
  return {
    id: r.id,
    name: r.name,
    supplierId: r.supplierId,
    warehouseId: r.warehouseId,
    supplier: r.supplier.supplierName,
    warehouse: r.warehouse.warehouseName,
    status: r.status,
    approvalStatus: r.approvalStatus,
    receiptStatus: receiptStatusOf(r.status, r.items),
    requirementSource: r.requirementSource,
    requisitionId: r.requisition?.id ?? null,
    requisitionName: r.requisition?.name ?? null,
    requisitionBom: r.requisition?.bomName ?? null,
    requiredBy: r.requiredBy ? r.requiredBy.toISOString() : null,
    remarks: r.remarks,
    totalQty: r.totalQty,
    totalAmount: Number(r.totalAmount),
    taxPercent: r.taxPercent,
    taxAmount: Number(r.taxAmount),
    grandTotal,
    version: r.version,
    approvedBy: r.approvedBy,
    approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
    rejectedReason: r.rejectedReason,
    requiresFinanceApproval: grandTotal >= PO_FINANCE_THRESHOLD,
    financeThreshold: PO_FINANCE_THRESHOLD,
    delayed: r.status === "TO_FULFILL" && !!r.requiredBy && r.requiredBy < now,
    items: r.items.map((it) => ({
      id: it.id,
      itemId: it.itemId,
      itemCode: it.item.itemCode,
      itemName: it.item.itemName,
      qty: it.qty,
      rate: Number(it.rate),
      amount: Number(it.amount),
      receivedQty: it.receivedQty,
    })),
    revisions: r.revisions.map((v) => ({
      version: v.version,
      totalQty: v.totalQty,
      grandTotal: Number(v.grandTotal),
      note: v.note,
      createdBy: v.createdBy,
      createdAt: v.createdAt.toISOString(),
    })),
  };
}

// Remaining-qty prefill for creating a Purchase Receipt against this PO.
export async function purchaseOrderPrefill(id: string) {
  const r = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      items: {
        include: { item: { select: { itemCode: true, itemName: true } } },
      },
    },
  });
  if (!r || r.status !== "TO_FULFILL") return null;
  return {
    id: r.id,
    name: r.name,
    supplierId: r.supplierId,
    warehouseId: r.warehouseId,
    items: r.items
      .map((it) => ({
        itemId: it.itemId,
        itemCode: it.item.itemCode,
        itemName: it.item.itemName,
        remaining: Math.max(0, Math.round((it.qty - it.receivedQty) * 1e6) / 1e6),
        rate: Number(it.rate),
      }))
      .filter((x) => x.remaining > 0),
  };
}

export async function createPurchaseOrder(
  input: PurchaseOrderFormValues,
  by?: string | null,
) {
  validate(input);
  await assertSupplierActive(input.supplierId);
  await assertItemsPurchasable(input.items.map((i) => i.itemId));
  const year = new Date().getFullYear();
  const count = await prisma.purchaseOrder.count();
  const name = `PO-${year}-${String(count + 1).padStart(5, "0")}`;
  const built = buildRows(input);
  const row = await prisma.purchaseOrder.create({
    data: {
      name,
      createdBy: by ?? null,
      supplierId: input.supplierId,
      warehouseId: input.warehouseId,
      requiredBy: input.requiredBy ? new Date(input.requiredBy) : null,
      requirementSource: input.requirementSource?.trim() || "Manual",
      remarks: input.remarks?.trim() || null,
      totalQty: built.totalQty,
      totalAmount: built.totalAmount,
      taxPercent: built.taxPercent,
      taxAmount: built.taxAmount,
      grandTotal: built.grandTotal,
      items: { create: built.rows },
    },
  });
  return { id: row.id, name };
}

export async function updatePurchaseOrder(
  id: string,
  input: PurchaseOrderFormValues,
) {
  validate(input);
  const po = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!po) throw new Error("Purchase Order not found");
  if (po.status !== "DRAFT" || po.approvalStatus === "PENDING")
    throw new Error("Only a draft (not pending) order can be edited");
  const built = buildRows(input);
  await prisma.$transaction([
    prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } }),
    prisma.purchaseOrder.update({
      where: { id },
      data: {
        supplierId: input.supplierId,
        warehouseId: input.warehouseId,
        requiredBy: input.requiredBy ? new Date(input.requiredBy) : null,
        requirementSource: input.requirementSource?.trim() || "Manual",
        remarks: input.remarks?.trim() || null,
        totalQty: built.totalQty,
        totalAmount: built.totalAmount,
        taxPercent: built.taxPercent,
        taxAmount: built.taxAmount,
        grandTotal: built.grandTotal,
        items: { create: built.rows },
      },
    }),
  ]);
  return { id, name: po.name };
}

export async function deletePurchaseOrder(id: string) {
  const po = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!po) throw new Error("Purchase Order not found");
  if (po.status !== "DRAFT") throw new Error("Only draft orders can be deleted");
  await prisma.purchaseOrder.delete({ where: { id } });
}

// DRAFT / REJECTED → PENDING (send for approval).
export async function submitPurchaseOrder(
  id: string,
  opts?: {
    assigneeUserId?: string | null;
    requestedById?: string | null;
    requestedByName?: string | null;
  },
) {
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: { supplier: { select: { supplierName: true } } },
  });
  if (!po) throw new Error("Purchase Order not found");
  if (po.status !== "DRAFT" || po.approvalStatus === "APPROVED")
    throw new Error("This order can't be submitted for approval");
  await prisma.purchaseOrder.update({
    where: { id },
    data: { approvalStatus: "PENDING", rejectedReason: null },
  });
  await notify({
    area: "buying",
    event: "PO_PENDING_APPROVAL",
    title: "Purchase order awaiting approval",
    message: `${po.name} is pending approval`,
    severity: "ACTION",
    entityType: "PurchaseOrder",
    entityId: id,
    href: `/buying/purchase-order/${id}`,
  });
  await createApprovalRequest({
    docType: "PurchaseOrder",
    docId: id,
    docLabel: po.name,
    title: po.supplier?.supplierName ?? "Purchase Order",
    area: "buying",
    href: `/buying/purchase-order/${id}`,
    requestedById: opts?.requestedById ?? null,
    requestedByName: opts?.requestedByName ?? null,
    assigneeUserId: opts?.assigneeUserId ?? null,
  });
}

// PENDING → APPROVED, and open the order (reserve ordered qty, status TO_FULFILL).
export async function approvePurchaseOrder(
  id: string,
  approver?: string,
  approverRole?: string,
  actor?: { id?: string | null; name?: string | null },
  // Dynamic approve rights from the Role Access matrix (computed at the route).
  // When omitted, falls back to the legacy role-based gate for back-compat.
  perms?: { canApprove: boolean; canApproveFinance: boolean },
) {
  const pre = await prisma.purchaseOrder.findUnique({
    where: { id },
    select: {
      createdBy: true,
      supplierId: true,
      approvalStatus: true,
      name: true,
      grandTotal: true,
    },
  });
  if (!pre) throw new Error("Purchase Order not found");
  if (pre.approvalStatus !== "PENDING")
    throw new Error("Only a pending order can be approved");
  // Maker-checker (MoM / Stock-Trade PRD): the Director approves a PO; a
  // high-value PO (≥ the finance threshold) needs Finance (Accounts) sign-off.
  // Admin can always approve. Roles outside this set are rejected.
  const needsFinance = Number(pre.grandTotal) >= PO_FINANCE_THRESHOLD;
  const r = approverRole ?? "";
  // Dynamic: base approve on Buying rights; a high-value PO additionally needs
  // Finance (Accounts) approve rights. Falls back to the legacy role gate when
  // perms aren't supplied (seeds/scripts).
  const allowed = perms
    ? (needsFinance ? perms.canApproveFinance : perms.canApprove)
    : r === "ADMIN" ||
      (needsFinance ? r === "ACCOUNTS" : r === "DIRECTOR" || r === "ACCOUNTS");
  if (!allowed)
    throw new Error(
      needsFinance
        ? `This PO is ₹${Number(pre.grandTotal).toLocaleString("en-IN")} — at or above ₹${PO_FINANCE_THRESHOLD.toLocaleString("en-IN")} it needs Finance (Accounts) or Admin approval.`
        : "Only the Director, Finance or Admin can approve a purchase order.",
    );
  assertDifferentApprover(pre.createdBy, approver, approverRole);
  await assertSupplierActive(pre.supplierId);

  await prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!po) throw new Error("Purchase Order not found");
    if (po.approvalStatus !== "PENDING")
      throw new Error("Only a pending order can be approved");
    for (const it of po.items)
      await adjustBinReservation(tx, {
        itemId: it.itemId,
        warehouseId: po.warehouseId,
        orderedDelta: it.qty,
      });
    await tx.purchaseOrder.update({
      where: { id },
      data: {
        approvalStatus: "APPROVED",
        approvedBy: approver ?? null,
        approvedAt: new Date(),
        status: "TO_FULFILL",
        submittedAt: new Date(),
      },
    });
    await emitEvent(
      tx,
      "PurchaseOrderApproved",
      { purchaseOrderId: po.id, name: po.name, supplierId: po.supplierId },
      approver,
    );
    await recordAudit(tx, {
      entity: "PurchaseOrder",
      entityId: po.id,
      entityLabel: po.name,
      action: "APPROVED",
      actor: approver,
    });
  });
  await notify({
    area: "buying",
    event: "PO_APPROVED",
    title: "Purchase order approved",
    message: `${pre.name} was approved and opened for fulfilment`,
    severity: "SUCCESS",
    entityType: "PurchaseOrder",
    entityId: id,
    href: `/buying/purchase-order/${id}`,
  });
  await resolveApprovalRequest({
    docType: "PurchaseOrder",
    docId: id,
    status: "APPROVED",
    decidedById: actor?.id ?? null,
    decidedByName: actor?.name ?? approver ?? null,
  });
}

export async function rejectPurchaseOrder(
  id: string,
  reason?: string,
  by?: string,
  actor?: { id?: string | null; name?: string | null },
) {
  const po = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!po) throw new Error("Purchase Order not found");
  if (po.approvalStatus !== "PENDING")
    throw new Error("Only a pending order can be rejected");
  await prisma.$transaction(async (tx) => {
    await tx.purchaseOrder.update({
      where: { id },
      data: {
        approvalStatus: "REJECTED",
        rejectedReason: reason?.trim() || null,
      },
    });
    await recordAudit(tx, {
      entity: "PurchaseOrder",
      entityId: id,
      entityLabel: po.name,
      action: "REJECTED",
      actor: by,
      reason,
    });
  });
  await notify({
    area: "buying",
    event: "PO_REJECTED",
    title: "Purchase order rejected",
    message: `${po.name} was rejected${reason?.trim() ? ` — ${reason.trim()}` : ""}`,
    severity: "WARNING",
    entityType: "PurchaseOrder",
    entityId: id,
    href: `/buying/purchase-order/${id}`,
  });
  await resolveApprovalRequest({
    docType: "PurchaseOrder",
    docId: id,
    status: "REJECTED",
    decidedById: actor?.id ?? null,
    decidedByName: actor?.name ?? by ?? null,
    note: reason?.trim() || null,
  });
}

// Amend an open PO (qty/price/date). Snapshots the current version, re-reserves
// ordered qty, and bumps the version. Blocked once any goods are received.
export async function revisePurchaseOrder(
  id: string,
  input: PurchaseOrderFormValues,
  note?: string,
  by?: string,
) {
  validate(input);
  await prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!po) throw new Error("Purchase Order not found");
    if (po.status !== "TO_FULFILL")
      throw new Error("Only an open (approved) order can be revised");
    if (po.items.some((i) => i.receivedQty > 1e-6))
      throw new Error(
        "Goods already received — raise a new PO instead of revising",
      );

    await tx.purchaseOrderRevision.create({
      data: {
        purchaseOrderId: po.id,
        version: po.version,
        totalQty: po.totalQty,
        grandTotal: po.grandTotal,
        note: note?.trim() || null,
        createdBy: by ?? null,
      },
    });

    // reverse the old ordered reservation (nothing received yet)
    for (const it of po.items)
      await adjustBinReservation(tx, {
        itemId: it.itemId,
        warehouseId: po.warehouseId,
        orderedDelta: -it.qty,
      });

    const built = buildRows(input);
    await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
    await tx.purchaseOrder.update({
      where: { id },
      data: {
        requiredBy: input.requiredBy ? new Date(input.requiredBy) : null,
        remarks: input.remarks?.trim() || null,
        totalQty: built.totalQty,
        totalAmount: built.totalAmount,
        taxPercent: built.taxPercent,
        taxAmount: built.taxAmount,
        grandTotal: built.grandTotal,
        version: po.version + 1,
        items: { create: built.rows },
      },
    });

    // re-reserve on the (unchanged) warehouse
    const fresh = await tx.purchaseOrderItem.findMany({
      where: { purchaseOrderId: id },
    });
    for (const it of fresh)
      await adjustBinReservation(tx, {
        itemId: it.itemId,
        warehouseId: po.warehouseId,
        orderedDelta: it.qty,
      });
  });
}

// Close an open order early (stop expecting the remaining qty).
export async function closePurchaseOrder(id: string) {
  await prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!po) throw new Error("Purchase Order not found");
    if (po.status !== "TO_FULFILL")
      throw new Error("Only an open order can be closed");
    for (const it of po.items) {
      const remaining = round2(it.qty - it.receivedQty);
      if (remaining > 0)
        await adjustBinReservation(tx, {
          itemId: it.itemId,
          warehouseId: po.warehouseId,
          orderedDelta: -remaining,
        });
    }
    await tx.purchaseOrder.update({
      where: { id },
      data: { status: "COMPLETED" },
    });
  });
}

export async function cancelPurchaseOrder(id: string) {
  await prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!po) throw new Error("Purchase Order not found");
    if (po.status === "DRAFT") {
      await tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
      return;
    }
    if (po.status !== "TO_FULFILL") throw new Error("This order can't be cancelled");
    if (po.items.some((i) => i.receivedQty > 0))
      throw new Error("Goods already received against this order — cancel the receipts first");
    for (const it of po.items)
      await adjustBinReservation(tx, {
        itemId: it.itemId,
        warehouseId: po.warehouseId,
        orderedDelta: -(it.qty - it.receivedQty),
      });
    await tx.purchaseOrder.update({
      where: { id: po.id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
  });
}
