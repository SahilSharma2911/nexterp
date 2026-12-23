import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { adjustBinReservation } from "@/lib/bin";
import { recordAudit } from "@/lib/services/audit-log";
import {
  createApprovalRequest,
  resolveApprovalRequest,
} from "@/lib/services/approvals";
import {
  assertCustomerActive,
  assertDifferentApprover,
  assertItemsSellable,
} from "@/lib/services/party-guards";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  SalesOrderDetail,
  SalesOrderFormValues,
  SalesOrderListItem,
} from "@/features/sales-order/schema";

const SORTABLE = ["name", "totalQty", "totalAmount", "createdAt"] as const;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

type Filters = { status?: string; approvalStatus?: string; report?: string };

function validate(input: SalesOrderFormValues) {
  if (!input.customerId) throw new Error("Select a customer");
  if (!input.warehouseId) throw new Error("Select a warehouse");
  if (!input.items?.length) throw new Error("Add at least one item");
  for (const it of input.items) {
    if (!it.itemId) throw new Error("Every row needs an item");
    if (!(Number(it.qty) > 0)) throw new Error("Quantity must be positive");
  }
}

function buildRows(input: SalesOrderFormValues) {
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
  const discountPct = input.discountPct ?? null;
  const discountAmount = round2((totalAmount * (discountPct ?? 0)) / 100);
  const taxable = round2(totalAmount - discountAmount);
  const taxPercent = input.taxPercent ?? null;
  const taxAmount = round2((taxable * (taxPercent ?? 0)) / 100);
  const grandTotal = round2(taxable + taxAmount);
  return {
    rows,
    totalQty,
    totalAmount,
    discountPct,
    discountAmount,
    taxPercent,
    taxAmount,
    grandTotal,
  };
}

// Customer credit exposure: unpaid invoices + value of other open (approved,
// undelivered) sales orders.
async function creditSnapshot(customerId: string, excludeSoId?: string) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { creditLimit: true },
  });
  const [invoices, openOrders] = await Promise.all([
    prisma.salesInvoice.aggregate({
      where: { customerId, status: "SUBMITTED" },
      _sum: { outstanding: true },
    }),
    prisma.salesOrder.aggregate({
      where: {
        customerId,
        status: "TO_FULFILL",
        ...(excludeSoId ? { id: { not: excludeSoId } } : {}),
      },
      _sum: { grandTotal: true },
    }),
  ]);
  const creditLimit = customer?.creditLimit != null ? Number(customer.creditLimit) : null;
  const outstanding = round2(
    Number(invoices._sum.outstanding ?? 0) + Number(openOrders._sum.grandTotal ?? 0),
  );
  return { creditLimit, outstanding };
}

export type SalesOverview = {
  totalValue: number;
  totalCount: number;
  deliveredValue: number;
  pendingValue: number;
  pendingApprovals: number;
  overdue: number;
  partiallyDelivered: number;
  completed: number;
};

// Sales Overview KPIs for the Sales Orders page (the 8-card dashboard) — the
// selling-side mirror of the Purchase Overview.
export async function getSalesOverview(): Promise<SalesOverview> {
  const now = new Date();
  const [sos, delivAgg] = await Promise.all([
    prisma.salesOrder.findMany({
      where: { status: { not: "CANCELLED" } },
      select: {
        status: true,
        approvalStatus: true,
        grandTotal: true,
        deliveryDate: true,
        items: { select: { deliveredQty: true } },
      },
    }),
    prisma.deliveryNote.aggregate({
      _sum: { totalAmount: true },
      where: { status: "SUBMITTED" },
    }),
  ]);

  let totalValue = 0,
    pendingApprovals = 0,
    overdue = 0,
    partiallyDelivered = 0,
    completed = 0;
  for (const s of sos) {
    totalValue += Number(s.grandTotal);
    if (s.approvalStatus === "PENDING") pendingApprovals += 1;
    if (s.status === "COMPLETED") completed += 1;
    if (s.status === "TO_FULFILL" && s.deliveryDate && s.deliveryDate < now)
      overdue += 1;
    if (s.status === "TO_FULFILL" && s.items.some((i) => i.deliveredQty > 1e-6))
      partiallyDelivered += 1;
  }
  const deliveredValue = round2(Number(delivAgg._sum.totalAmount ?? 0));

  return {
    totalValue: round2(totalValue),
    totalCount: sos.length,
    deliveredValue,
    pendingValue: round2(Math.max(0, totalValue - deliveredValue)),
    pendingApprovals,
    overdue,
    partiallyDelivered,
    completed,
  };
}

export type SalesCustomerRow = {
  id: string;
  name: string;
  orders: number;
  open: number;
  totalValue: number;
  delivered: number;
  pending: number;
};

// Owner drill-down for the Sales dashboard: value by customer (links to each
// customer's record). Mirror of the Purchase by-supplier breakdown.
export async function getSalesBreakdowns(): Promise<{
  byCustomer: SalesCustomerRow[];
}> {
  const [sos, dns] = await Promise.all([
    prisma.salesOrder.findMany({
      where: { status: { not: "CANCELLED" } },
      select: {
        customerId: true,
        customer: { select: { customerName: true } },
        status: true,
        grandTotal: true,
      },
    }),
    prisma.deliveryNote.findMany({
      where: { status: "SUBMITTED" },
      select: { customerId: true, totalAmount: true },
    }),
  ]);

  const cust = new Map<
    string,
    { name: string; orders: number; open: number; totalValue: number; delivered: number }
  >();
  for (const s of sos) {
    const e =
      cust.get(s.customerId) ??
      { name: s.customer.customerName, orders: 0, open: 0, totalValue: 0, delivered: 0 };
    e.orders += 1;
    if (s.status === "TO_FULFILL") e.open += 1;
    e.totalValue += Number(s.grandTotal);
    cust.set(s.customerId, e);
  }
  for (const d of dns) {
    const e = cust.get(d.customerId);
    if (e) e.delivered += Number(d.totalAmount);
  }

  const byCustomer: SalesCustomerRow[] = Array.from(cust.entries())
    .map(([id, e]) => ({
      id,
      name: e.name,
      orders: e.orders,
      open: e.open,
      totalValue: round2(e.totalValue),
      delivered: round2(e.delivered),
      pending: round2(Math.max(0, e.totalValue - e.delivered)),
    }))
    .sort((a, b) => b.totalValue - a.totalValue);

  return { byCustomer };
}

export type SalesOrderPrintData = {
  name: string;
  status: string;
  approvalStatus: string;
  postingAt: string;
  deliveryDate: string | null;
  approvedBy: string | null;
  totalAmount: number;
  discountPct: number | null;
  discountAmount: number;
  taxPercent: number | null;
  taxAmount: number;
  grandTotal: number;
  remarks: string | null;
  customer: {
    name: string;
    code: string | null;
    address: string;
    phone: string | null;
    email: string | null;
    gstin: string | null;
  };
  shipFrom: { name: string; address: string };
  items: {
    id: string;
    itemCode: string;
    itemName: string;
    qty: number;
    rate: number;
    amount: number;
  }[];
};

const joinAddr = (...p: (string | null | undefined)[]) =>
  p.map((x) => x?.trim()).filter(Boolean).join(", ");

// Enriched Sales Order data for the printable order confirmation — the pro-forma
// a customer receives before delivery. Selling-side mirror of the PO document.
export async function getSalesOrderForPrint(
  id: string,
): Promise<SalesOrderPrintData | null> {
  const r = await prisma.salesOrder.findUnique({
    where: { id },
    include: {
      customer: {
        select: {
          customerName: true,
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
      items: { include: { item: { select: { itemCode: true, itemName: true } } } },
    },
  });
  if (!r) return null;
  const c = r.customer;
  const w = r.warehouse;
  return {
    name: r.name,
    status: r.status,
    approvalStatus: r.approvalStatus,
    postingAt: r.postingAt.toISOString(),
    deliveryDate: r.deliveryDate ? r.deliveryDate.toISOString() : null,
    approvedBy: r.approvedBy,
    totalAmount: Number(r.totalAmount),
    discountPct: r.discountPct,
    discountAmount: Number(r.discountAmount),
    taxPercent: r.taxPercent,
    taxAmount: Number(r.taxAmount),
    grandTotal: Number(r.grandTotal),
    remarks: r.remarks,
    customer: {
      name: c.customerName,
      code: c.code,
      address: joinAddr(
        c.addressLine1,
        c.addressLine2,
        c.city,
        c.state,
        c.country,
        c.postalCode,
      ),
      phone: c.phone,
      email: c.email,
      gstin: c.gstin,
    },
    shipFrom: {
      name: w.warehouseName,
      address: joinAddr(w.addressLine1, w.addressLine2, w.city, w.state, w.postalCode),
    },
    items: r.items.map((it) => ({
      id: it.id,
      itemCode: it.item.itemCode,
      itemName: it.item.itemName,
      qty: it.qty,
      rate: Number(it.rate),
      amount: Number(it.amount),
    })),
  };
}

export async function listSalesOrders(
  p: ListParams,
  filters: Filters = {},
): Promise<ListResponse<SalesOrderListItem>> {
  const and: Prisma.SalesOrderWhereInput[] = [];
  if (p.search) and.push({ name: { contains: p.search, mode: "insensitive" } });
  if (filters.status) and.push({ status: filters.status as never });
  if (filters.approvalStatus)
    and.push({ approvalStatus: filters.approvalStatus as never });
  if (filters.report === "backordered")
    and.push({ items: { some: { backorderQty: { gt: 0 } } } });
  const where: Prisma.SalesOrderWhereInput = and.length ? { AND: and } : {};
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });

  const [rows, total] = await Promise.all([
    prisma.salesOrder.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        customer: { select: { customerName: true } },
        items: { select: { backorderQty: true } },
      },
    }),
    prisma.salesOrder.count({ where }),
  ]);

  return {
    rows: rows.map((r) => ({
      id: r.id,
      name: r.name,
      customer: r.customer.customerName,
      status: r.status,
      approvalStatus: r.approvalStatus,
      grandTotal: Number(r.grandTotal),
      totalQty: r.totalQty,
      totalAmount: Number(r.totalAmount),
      itemCount: r.items.length,
      backordered: r.items.some((i) => i.backorderQty > 1e-9),
    })),
    total,
    page: p.page,
    limit: p.limit,
  };
}

export async function getSalesOrder(
  id: string,
): Promise<SalesOrderDetail | null> {
  const r = await prisma.salesOrder.findUnique({
    where: { id },
    include: {
      customer: { select: { customerName: true } },
      warehouse: { select: { warehouseName: true } },
      items: { include: { item: { select: { itemCode: true, itemName: true } } } },
    },
  });
  if (!r) return null;
  const grandTotal = Number(r.grandTotal);
  // creditSnapshot excludes this order; add its grand total back for total exposure.
  const { creditLimit, outstanding } = await creditSnapshot(r.customerId, r.id);
  const exposure = round2(outstanding + grandTotal);
  const creditExceeded = creditLimit != null && exposure > creditLimit + 1e-9;
  return {
    id: r.id,
    name: r.name,
    customerId: r.customerId,
    warehouseId: r.warehouseId,
    customer: r.customer.customerName,
    warehouse: r.warehouse.warehouseName,
    status: r.status,
    approvalStatus: r.approvalStatus,
    deliveryDate: r.deliveryDate ? r.deliveryDate.toISOString() : null,
    remarks: r.remarks,
    totalQty: r.totalQty,
    totalAmount: Number(r.totalAmount),
    discountPct: r.discountPct,
    discountAmount: Number(r.discountAmount),
    taxPercent: r.taxPercent,
    taxAmount: Number(r.taxAmount),
    grandTotal,
    approvedBy: r.approvedBy,
    approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
    rejectedReason: r.rejectedReason,
    creditOverride: r.creditOverride,
    creditLimit,
    outstanding,
    exposure,
    creditExceeded,
    anyBackorder: r.items.some((i) => i.backorderQty > 1e-9),
    items: r.items.map((it) => ({
      id: it.id,
      itemId: it.itemId,
      itemCode: it.item.itemCode,
      itemName: it.item.itemName,
      qty: it.qty,
      rate: Number(it.rate),
      amount: Number(it.amount),
      deliveredQty: it.deliveredQty,
      backorderQty: it.backorderQty,
    })),
  };
}

export async function salesOrderPrefill(id: string) {
  const r = await prisma.salesOrder.findUnique({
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
    customerId: r.customerId,
    warehouseId: r.warehouseId,
    items: r.items
      .map((it) => ({
        itemId: it.itemId,
        itemCode: it.item.itemCode,
        itemName: it.item.itemName,
        remaining: Math.max(
          0,
          Math.round((it.qty - it.deliveredQty) * 1e6) / 1e6,
        ),
        rate: Number(it.rate),
      }))
      .filter((x) => x.remaining > 0),
  };
}

export async function createSalesOrder(
  input: SalesOrderFormValues,
  by?: string | null,
) {
  validate(input);
  await assertCustomerActive(input.customerId);
  await assertItemsSellable(input.items.map((i) => i.itemId));
  const year = new Date().getFullYear();
  const count = await prisma.salesOrder.count();
  const name = `SO-${year}-${String(count + 1).padStart(5, "0")}`;
  const b = buildRows(input);
  const row = await prisma.salesOrder.create({
    data: {
      name,
      createdBy: by ?? null,
      customerId: input.customerId,
      warehouseId: input.warehouseId,
      deliveryDate: input.deliveryDate ? new Date(input.deliveryDate) : null,
      remarks: input.remarks?.trim() || null,
      totalQty: b.totalQty,
      totalAmount: b.totalAmount,
      discountPct: b.discountPct,
      discountAmount: b.discountAmount,
      taxPercent: b.taxPercent,
      taxAmount: b.taxAmount,
      grandTotal: b.grandTotal,
      items: { create: b.rows },
    },
  });
  return { id: row.id, name };
}

export async function updateSalesOrder(
  id: string,
  input: SalesOrderFormValues,
) {
  validate(input);
  const so = await prisma.salesOrder.findUnique({ where: { id } });
  if (!so) throw new Error("Sales Order not found");
  if (so.status !== "DRAFT" || so.approvalStatus === "PENDING")
    throw new Error("Only a draft (not pending) order can be edited");
  const b = buildRows(input);
  await prisma.$transaction([
    prisma.salesOrderItem.deleteMany({ where: { salesOrderId: id } }),
    prisma.salesOrder.update({
      where: { id },
      data: {
        customerId: input.customerId,
        warehouseId: input.warehouseId,
        deliveryDate: input.deliveryDate ? new Date(input.deliveryDate) : null,
        remarks: input.remarks?.trim() || null,
        totalQty: b.totalQty,
        totalAmount: b.totalAmount,
        discountPct: b.discountPct,
        discountAmount: b.discountAmount,
        taxPercent: b.taxPercent,
        taxAmount: b.taxAmount,
        grandTotal: b.grandTotal,
        items: { create: b.rows },
      },
    }),
  ]);
  return { id, name: so.name };
}

export async function deleteSalesOrder(id: string) {
  const so = await prisma.salesOrder.findUnique({ where: { id } });
  if (!so) throw new Error("Sales Order not found");
  if (so.status !== "DRAFT") throw new Error("Only draft orders can be deleted");
  await prisma.salesOrder.delete({ where: { id } });
}

// DRAFT / REJECTED → PENDING (send for approval).
export async function submitSalesOrder(
  id: string,
  opts?: {
    assigneeUserId?: string | null;
    requestedById?: string | null;
    requestedByName?: string | null;
  },
) {
  const so = await prisma.salesOrder.findUnique({
    where: { id },
    include: { customer: { select: { customerName: true } } },
  });
  if (!so) throw new Error("Sales Order not found");
  if (so.status !== "DRAFT" || so.approvalStatus === "APPROVED")
    throw new Error("This order can't be submitted for approval");
  await prisma.salesOrder.update({
    where: { id },
    data: { approvalStatus: "PENDING", rejectedReason: null },
  });
  await createApprovalRequest({
    docType: "SalesOrder",
    docId: id,
    docLabel: so.name,
    title: so.customer?.customerName ?? "Sales Order",
    area: "selling",
    href: `/selling/sales-order/${id}`,
    requestedById: opts?.requestedById ?? null,
    requestedByName: opts?.requestedByName ?? null,
    assigneeUserId: opts?.assigneeUserId ?? null,
  });
}

// PENDING → APPROVED: credit check, reserve stock, snapshot backorder shortages.
export async function approveSalesOrder(
  id: string,
  opts: {
    override?: boolean;
    approver?: string;
    approverRole?: string;
    actorId?: string | null;
    actorName?: string | null;
    // Dynamic approve rights from the Role Access matrix (computed at the route).
    perms?: { canApprove: boolean; canApproveFinance: boolean };
  } = {},
) {
  const head = await prisma.salesOrder.findUnique({ where: { id } });
  if (!head) throw new Error("Sales Order not found");
  if (head.approvalStatus !== "PENDING")
    throw new Error("Only a pending order can be approved");
  assertDifferentApprover(head.createdBy, opts.approver, opts.approverRole);
  await assertCustomerActive(head.customerId);

  const { creditLimit, outstanding } = await creditSnapshot(head.customerId, id);
  const exposure = round2(outstanding + Number(head.grandTotal));
  const exceeded = creditLimit != null && exposure > creditLimit + 1e-9;

  // Maker-checker (Stock-Trade PRD): the Director approves a sales order; a
  // credit-over-limit or large-discount EXCEPTION needs Finance (Accounts).
  // Admin can always approve.
  const DISCOUNT_EXCEPTION_PCT = 10;
  const isException = exceeded || (head.discountPct ?? 0) > DISCOUNT_EXCEPTION_PCT;
  const ar = opts.approverRole ?? "";
  // Dynamic: base approve on Selling rights; a credit/discount exception needs
  // Finance (Accounts). Falls back to the legacy role gate when perms absent.
  const mayApprove = opts.perms
    ? (isException ? opts.perms.canApproveFinance : opts.perms.canApprove)
    : ar === "ADMIN" ||
      (isException ? ar === "ACCOUNTS" : ar === "DIRECTOR" || ar === "ACCOUNTS");
  if (!mayApprove)
    throw new Error(
      isException
        ? "This order has a credit / discount exception — Finance (Accounts) or Admin must approve."
        : "Only the Director, Finance or Admin can approve a sales order.",
    );

  if (exceeded && !opts.override)
    throw new Error(
      `Over credit limit — exposure ${exposure} exceeds ${creditLimit}. Finance override required.`,
    );

  await prisma.$transaction(async (tx) => {
    const so = await tx.salesOrder.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!so) throw new Error("Sales Order not found");
    for (const it of so.items) {
      // Snapshot shortage before reserving
      // (available = on-hand − reserved − held).
      const bin = await tx.bin.findUnique({
        where: {
          itemId_warehouseId: { itemId: it.itemId, warehouseId: so.warehouseId },
        },
      });
      const available = bin ? bin.actualQty - bin.reservedQty - bin.heldQty : 0;
      const backorder = Math.max(0, round2(it.qty - Math.max(0, available)));
      await tx.salesOrderItem.update({
        where: { id: it.id },
        data: { backorderQty: backorder },
      });
      await adjustBinReservation(tx, {
        itemId: it.itemId,
        warehouseId: so.warehouseId,
        reservedDelta: it.qty,
      });
    }
    await tx.salesOrder.update({
      where: { id },
      data: {
        approvalStatus: "APPROVED",
        approvedBy: opts.approver ?? null,
        approvedAt: new Date(),
        status: "TO_FULFILL",
        submittedAt: new Date(),
        creditOverride: exceeded && !!opts.override,
      },
    });
    await recordAudit(tx, {
      entity: "SalesOrder",
      entityId: so.id,
      entityLabel: so.name,
      action: "APPROVED",
      actor: opts.approver,
      detail:
        exceeded && opts.override ? { creditOverride: true, exposure } : undefined,
    });
  });
  await resolveApprovalRequest({
    docType: "SalesOrder",
    docId: id,
    status: "APPROVED",
    decidedById: opts.actorId ?? null,
    decidedByName: opts.actorName ?? opts.approver ?? null,
  });
}

export async function rejectSalesOrder(
  id: string,
  reason?: string,
  by?: string,
  actor?: { id?: string | null; name?: string | null },
) {
  const so = await prisma.salesOrder.findUnique({ where: { id } });
  if (!so) throw new Error("Sales Order not found");
  if (so.approvalStatus !== "PENDING")
    throw new Error("Only a pending order can be rejected");
  await prisma.$transaction(async (tx) => {
    await tx.salesOrder.update({
      where: { id },
      data: {
        approvalStatus: "REJECTED",
        rejectedReason: reason?.trim() || null,
      },
    });
    await recordAudit(tx, {
      entity: "SalesOrder",
      entityId: id,
      entityLabel: so.name,
      action: "REJECTED",
      actor: by,
      reason,
    });
  });
  await resolveApprovalRequest({
    docType: "SalesOrder",
    docId: id,
    status: "REJECTED",
    decidedById: actor?.id ?? null,
    decidedByName: actor?.name ?? by ?? null,
    note: reason?.trim() || null,
  });
}

export async function cancelSalesOrder(id: string) {
  await prisma.$transaction(async (tx) => {
    const so = await tx.salesOrder.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!so) throw new Error("Sales Order not found");
    if (so.status === "DRAFT") {
      await tx.salesOrder.update({
        where: { id: so.id },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
      return;
    }
    if (so.status !== "TO_FULFILL") throw new Error("This order can't be cancelled");
    if (so.items.some((i) => i.deliveredQty > 0))
      throw new Error("Goods already delivered against this order — cancel the delivery notes first");
    for (const it of so.items)
      await adjustBinReservation(tx, {
        itemId: it.itemId,
        warehouseId: so.warehouseId,
        reservedDelta: -(it.qty - it.deliveredQty),
      });
    await tx.salesOrder.update({
      where: { id: so.id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
  });
}
