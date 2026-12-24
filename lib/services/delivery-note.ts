import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { postStockLedger } from "@/lib/stock-ledger";
import { postIssueFefo } from "@/lib/batch-stock";
import {
  consumeSerials,
  consumeSpecificSerials,
  parseSerials,
  restoreSerials,
} from "@/lib/serial-stock";
import { adjustBinReservation } from "@/lib/bin";
import {
  assertCustomerActive,
  assertItemsSellable,
} from "@/lib/services/party-guards";
import { emitEvent } from "@/lib/services/outbox";
import { stockFactor } from "@/lib/services/uom";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  DeliveryNoteDetail,
  DeliveryNoteFormValues,
  DeliveryNoteListItem,
} from "@/features/delivery-note/schema";

const VT = "Delivery Note";
const SORTABLE = ["name", "postingAt", "totalQty", "totalAmount", "createdAt"] as const;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

type Filters = { status?: string; deliveryStatus?: string };

// Stock-unit quantity per delivery line (PRD §4.2/§7.9). A line is entered in a
// sale UOM (e.g. "2 Box"); stock, the sales order and serials all move in stock
// units, so the quantity is converted at posting. Serial-tracked items (each a
// unique unit, e.g. a vehicle) are always 1:1 and never converted.
async function lineStockQty(
  items: { id: string; itemId: string; qty: number; uom?: string | null }[],
  serialTracked: Set<string>,
): Promise<Map<string, number>> {
  const cache = new Map<string, number>();
  const out = new Map<string, number>();
  for (const it of items) {
    if (serialTracked.has(it.itemId)) {
      out.set(it.id, it.qty);
      continue;
    }
    const key = `${it.itemId}|${it.uom ?? ""}`;
    let f = cache.get(key);
    if (f === undefined) {
      f = await stockFactor(it.itemId, it.uom);
      cache.set(key, f);
    }
    out.set(it.id, round6(it.qty * f));
  }
  return out;
}

function validate(input: DeliveryNoteFormValues) {
  if (!input.customerId) throw new Error("Select a customer");
  if (!input.warehouseId) throw new Error("Select a warehouse to ship from");
  if (!input.items?.length) throw new Error("Add at least one item");
  for (const it of input.items) {
    if (!it.itemId) throw new Error("Every row needs an item");
    if (!(Number(it.qty) > 0)) throw new Error("Quantity must be positive");
  }
}

function buildRows(input: DeliveryNoteFormValues) {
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
      qty,
      uom: it.uom?.trim() || "Nos",
      rate,
      amount,
      vin: it.vin?.trim() || null,
      motorSerial: it.motorSerial?.trim() || null,
      batterySerial: it.batterySerial?.trim() || null,
    };
  });
  return { rows, totalQty, totalAmount: round2(totalAmount) };
}

function header(input: DeliveryNoteFormValues) {
  return {
    transporter: input.transporter?.trim() || null,
    vehicleNo: input.vehicleNo?.trim() || null,
    driverName: input.driverName?.trim() || null,
    destination: input.destination?.trim() || null,
  };
}

export type DeliveryOverview = {
  dispatchedValue: number;
  noteCount: number;
  draftCount: number;
  unitsShipped: number;
  inTransit: number;
  delivered: number;
  exceptions: number;
  margin: number; // selling value − COGS on posted notes
};

// Dispatch & Delivery control KPIs for the Delivery Notes page — the selling-
// side mirror of the Goods Receiving overview.
export async function getDeliveryOverview(): Promise<DeliveryOverview> {
  const [posted, draftCount] = await Promise.all([
    prisma.deliveryNote.findMany({
      where: { status: "SUBMITTED" },
      select: {
        totalAmount: true,
        totalCogs: true,
        totalQty: true,
        deliveryStatus: true,
      },
    }),
    prisma.deliveryNote.count({ where: { status: "DRAFT" } }),
  ]);

  let dispatchedValue = 0,
    cogs = 0,
    unitsShipped = 0,
    inTransit = 0,
    delivered = 0,
    exceptions = 0;
  for (const d of posted) {
    dispatchedValue += Number(d.totalAmount);
    cogs += Number(d.totalCogs);
    unitsShipped += d.totalQty;
    if (d.deliveryStatus === "DISPATCHED" || d.deliveryStatus === "IN_TRANSIT")
      inTransit += 1;
    if (d.deliveryStatus === "DELIVERED") delivered += 1;
    if (d.deliveryStatus === "EXCEPTION") exceptions += 1;
  }

  return {
    dispatchedValue: round2(dispatchedValue),
    noteCount: posted.length,
    draftCount,
    unitsShipped: round2(unitsShipped),
    inTransit,
    delivered,
    exceptions,
    margin: round2(dispatchedValue - cogs),
  };
}

export type DeliveryCustomerRow = {
  id: string;
  name: string;
  notes: number;
  units: number;
  value: number;
  delivered: number; // count confirmed delivered
};
export type DeliveryWarehouseRow = {
  id: string;
  name: string;
  value: number;
  units: number;
};

// Owner drill-downs for the Delivery dashboard: shipments by customer (links to
// each customer) and dispatched value by warehouse. Mirror of the Receipt
// breakdowns.
export async function getDeliveryBreakdowns(): Promise<{
  byCustomer: DeliveryCustomerRow[];
  byWarehouse: DeliveryWarehouseRow[];
}> {
  const dns = await prisma.deliveryNote.findMany({
    where: { status: "SUBMITTED" },
    select: {
      customerId: true,
      customer: { select: { customerName: true } },
      warehouseId: true,
      warehouse: { select: { warehouseName: true } },
      totalAmount: true,
      totalQty: true,
      deliveryStatus: true,
    },
  });

  const cust = new Map<
    string,
    { name: string; notes: number; units: number; value: number; delivered: number }
  >();
  const wh = new Map<string, { name: string; value: number; units: number }>();
  for (const d of dns) {
    const e =
      cust.get(d.customerId) ??
      { name: d.customer.customerName, notes: 0, units: 0, value: 0, delivered: 0 };
    e.notes += 1;
    e.units += d.totalQty;
    e.value += Number(d.totalAmount);
    if (d.deliveryStatus === "DELIVERED") e.delivered += 1;
    cust.set(d.customerId, e);

    const w = wh.get(d.warehouseId) ?? { name: d.warehouse.warehouseName, value: 0, units: 0 };
    w.value += Number(d.totalAmount);
    w.units += d.totalQty;
    wh.set(d.warehouseId, w);
  }

  const byCustomer: DeliveryCustomerRow[] = Array.from(cust.entries())
    .map(([id, e]) => ({
      id,
      name: e.name,
      notes: e.notes,
      units: round2(e.units),
      value: round2(e.value),
      delivered: e.delivered,
    }))
    .sort((a, b) => b.value - a.value);
  const byWarehouse: DeliveryWarehouseRow[] = Array.from(wh.entries())
    .map(([id, e]) => ({ id, name: e.name, value: round2(e.value), units: round2(e.units) }))
    .sort((a, b) => b.value - a.value);

  return { byCustomer, byWarehouse };
}

// ---- Delivery Challan (dispatch note) printable document ----

export type DeliveryChallanData = {
  name: string;
  deliveryStatus: string;
  postingAt: string;
  soName: string | null;
  remarks: string | null;
  totalQty: number;
  totalAmount: number;
  transporter: string | null;
  vehicleNo: string | null;
  driverName: string | null;
  destination: string | null;
  receivedBy: string | null;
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
    uom: string;
    amount: number;
    vin: string | null;
    motorSerial: string | null;
    batterySerial: string | null;
  }[];
};

const joinAddr = (...p: (string | null | undefined)[]) =>
  p.map((x) => x?.trim()).filter(Boolean).join(", ");

// Enriched Delivery Note data for the printable Delivery Challan — the document
// that travels with the goods to the customer (consignee, ship-from, transport
// details and per-unit VIN / motor / battery serials). Selling-side mirror of
// the Goods Receipt Note.
export async function getDeliveryNoteForPrint(
  id: string,
): Promise<DeliveryChallanData | null> {
  const r = await prisma.deliveryNote.findUnique({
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
      salesOrder: { select: { name: true } },
      items: { include: { item: { select: { itemCode: true, itemName: true } } } },
    },
  });
  if (!r) return null;
  const c = r.customer;
  const w = r.warehouse;
  return {
    name: r.name,
    deliveryStatus: r.deliveryStatus,
    postingAt: r.postingAt.toISOString(),
    soName: r.salesOrder?.name ?? null,
    remarks: r.remarks,
    totalQty: r.totalQty,
    totalAmount: Number(r.totalAmount),
    transporter: r.transporter,
    vehicleNo: r.vehicleNo,
    driverName: r.driverName,
    destination: r.destination,
    receivedBy: r.receivedBy,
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
      uom: it.uom,
      amount: Number(it.amount),
      vin: it.vin,
      motorSerial: it.motorSerial,
      batterySerial: it.batterySerial,
    })),
  };
}

export async function listDeliveryNotes(
  p: ListParams,
  filters: Filters = {},
): Promise<ListResponse<DeliveryNoteListItem>> {
  const where: Prisma.DeliveryNoteWhereInput = {
    ...(p.search ? { name: { contains: p.search, mode: "insensitive" } } : {}),
    ...(filters.status ? { status: filters.status as never } : {}),
    ...(filters.deliveryStatus
      ? { deliveryStatus: filters.deliveryStatus as never }
      : {}),
  };
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });

  const [rows, total] = await Promise.all([
    prisma.deliveryNote.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        customer: { select: { customerName: true } },
        warehouse: { select: { warehouseName: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.deliveryNote.count({ where }),
  ]);

  return {
    rows: rows.map((r) => ({
      id: r.id,
      name: r.name,
      customer: r.customer.customerName,
      warehouse: r.warehouse.warehouseName,
      status: r.status,
      deliveryStatus: r.deliveryStatus,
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

export async function getDeliveryNote(
  id: string,
): Promise<DeliveryNoteDetail | null> {
  const r = await prisma.deliveryNote.findUnique({
    where: { id },
    include: {
      customer: { select: { customerName: true } },
      warehouse: { select: { warehouseName: true } },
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
    customerId: r.customerId,
    warehouseId: r.warehouseId,
    customer: r.customer.customerName,
    warehouse: r.warehouse.warehouseName,
    salesOrderId: r.salesOrderId,
    status: r.status,
    deliveryStatus: r.deliveryStatus,
    postingAt: r.postingAt.toISOString(),
    transporter: r.transporter,
    vehicleNo: r.vehicleNo,
    driverName: r.driverName,
    destination: r.destination,
    dispatchedAt: r.dispatchedAt ? r.dispatchedAt.toISOString() : null,
    deliveredAt: r.deliveredAt ? r.deliveredAt.toISOString() : null,
    receivedBy: r.receivedBy,
    exceptionNote: r.exceptionNote,
    remarks: r.remarks,
    totalQty: r.totalQty,
    totalAmount: Number(r.totalAmount),
    totalCogs: Number(r.totalCogs),
    items: r.items.map((it) => ({
      id: it.id,
      itemId: it.itemId,
      itemCode: it.item.itemCode,
      itemName: it.item.itemName,
      uom: it.uom,
      qty: it.qty,
      rate: Number(it.rate),
      amount: Number(it.amount),
      valuationRate: Number(it.valuationRate),
      vin: it.vin,
      motorSerial: it.motorSerial,
      batterySerial: it.batterySerial,
    })),
  };
}

export async function createDeliveryNote(input: DeliveryNoteFormValues) {
  validate(input);
  await assertCustomerActive(input.customerId);
  await assertItemsSellable(input.items.map((i) => i.itemId));
  const year = new Date().getFullYear();
  const count = await prisma.deliveryNote.count();
  const name = `DN-${year}-${String(count + 1).padStart(5, "0")}`;
  const { rows, totalQty, totalAmount } = buildRows(input);
  const row = await prisma.deliveryNote.create({
    data: {
      name,
      customerId: input.customerId,
      warehouseId: input.warehouseId,
      salesOrderId: input.salesOrderId || null,
      ...header(input),
      remarks: input.remarks?.trim() || null,
      totalQty,
      totalAmount,
      items: { create: rows },
    },
  });
  return { id: row.id, name };
}

export async function updateDeliveryNote(
  id: string,
  input: DeliveryNoteFormValues,
) {
  validate(input);
  const dn = await prisma.deliveryNote.findUnique({ where: { id } });
  if (!dn) throw new Error("Delivery Note not found");
  if (dn.status !== "DRAFT") throw new Error("Only draft notes can be edited");
  const { rows, totalQty, totalAmount } = buildRows(input);
  await prisma.$transaction([
    prisma.deliveryNoteItem.deleteMany({ where: { deliveryNoteId: id } }),
    prisma.deliveryNote.update({
      where: { id },
      data: {
        customerId: input.customerId,
        warehouseId: input.warehouseId,
        salesOrderId: input.salesOrderId || null,
        ...header(input),
        remarks: input.remarks?.trim() || null,
        totalQty,
        totalAmount,
        items: { create: rows },
      },
    }),
  ]);
  return { id, name: dn.name };
}

export async function deleteDeliveryNote(id: string) {
  const dn = await prisma.deliveryNote.findUnique({ where: { id } });
  if (!dn) throw new Error("Delivery Note not found");
  if (dn.status !== "DRAFT") throw new Error("Only draft notes can be deleted");
  await prisma.deliveryNote.delete({ where: { id } });
}

export async function submitDeliveryNote(id: string) {
  const dn = await prisma.deliveryNote.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!dn) throw new Error("Delivery Note not found");
  if (dn.status !== "DRAFT") throw new Error("Only draft notes can be submitted");
  const itemFlags = await prisma.item.findMany({
    where: { id: { in: dn.items.map((i) => i.itemId) } },
    select: { id: true, hasBatchNo: true, hasSerialNo: true },
  });
  const batchTracked = new Set(
    itemFlags.filter((i) => i.hasBatchNo).map((i) => i.id),
  );
  const serialTracked = new Set(
    itemFlags.filter((i) => i.hasSerialNo).map((i) => i.id),
  );

  // Quantities move through stock / the sales order in stock units.
  const stockQty = await lineStockQty(dn.items, serialTracked);
  const qOf = (it: { id: string; qty: number }) => stockQty.get(it.id) ?? it.qty;

  // Guard: never dispatch more than the sales order's remaining quantity.
  if (dn.salesOrderId) {
    const so = await prisma.salesOrder.findUnique({
      where: { id: dn.salesOrderId },
      include: { items: true },
    });
    if (so) {
      const del = new Map<string, number>();
      for (const it of dn.items)
        del.set(it.itemId, (del.get(it.itemId) ?? 0) + qOf(it));
      for (const [itemId, q] of Array.from(del.entries())) {
        const soItem = so.items.find((p) => p.itemId === itemId);
        if (!soItem) continue;
        const remaining = soItem.qty - soItem.deliveredQty;
        if (q > remaining + 1e-6)
          throw new Error(
            `Over-dispatch: delivering ${round2(q)} exceeds the ${round2(remaining)} still open on the sales order`,
          );
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    // Atomically claim the note: a concurrent or retried submit aborts cleanly.
    const claim = await tx.deliveryNote.updateMany({
      where: { id: dn.id, status: "DRAFT" },
      data: { status: "SUBMITTED", submittedAt: new Date() },
    });
    if (claim.count === 0)
      throw new Error("This delivery note was already submitted");
    let cogs = 0;
    for (const it of dn.items) {
      const res = await postIssueFefo(
        tx,
        {
          itemId: it.itemId,
          warehouseId: dn.warehouseId,
          qty: qOf(it),
          voucherType: VT,
          voucherNo: dn.name,
          voucherDetailId: it.id,
          postingAt: dn.postingAt,
        },
        batchTracked.has(it.itemId),
      );
      cogs += Math.abs(res.valueDiff);
      if (serialTracked.has(it.itemId)) {
        // Dispatch the exact VIN/serial named on the line; fall back to FIFO
        // only when no specific unit was entered. (Serial lines are never UOM-
        // converted, so qOf == it.qty here.)
        const named = parseSerials(it.vin);
        if (named.length > 0) {
          await consumeSpecificSerials(tx, {
            itemId: it.itemId,
            warehouseId: dn.warehouseId,
            serials: named,
            qty: qOf(it),
            voucherType: VT,
            voucherNo: dn.name,
          });
        } else {
          await consumeSerials(tx, {
            itemId: it.itemId,
            warehouseId: dn.warehouseId,
            qty: qOf(it),
            voucherType: VT,
            voucherNo: dn.name,
          });
        }
      }
      await tx.deliveryNoteItem.update({
        where: { id: it.id },
        data: { valuationRate: res.valuationRate },
      });
    }
    if (dn.salesOrderId) {
      const so = await tx.salesOrder.findUnique({
        where: { id: dn.salesOrderId },
        include: { items: true },
      });
      if (so) {
        const del = new Map<string, number>();
        for (const it of dn.items)
          del.set(it.itemId, (del.get(it.itemId) ?? 0) + qOf(it));
        for (const [itemId, q] of Array.from(del.entries())) {
          const soItem = so.items.find((p) => p.itemId === itemId);
          if (!soItem) continue;
          await tx.salesOrderItem.update({
            where: { id: soItem.id },
            data: { deliveredQty: { increment: q } },
          });
          await adjustBinReservation(tx, {
            itemId,
            warehouseId: so.warehouseId,
            reservedDelta: -q,
          });
        }
        const fresh = await tx.salesOrderItem.findMany({
          where: { salesOrderId: so.id },
        });
        const done = fresh.every((i) => i.deliveredQty >= i.qty - 1e-6);
        await tx.salesOrder.update({
          where: { id: so.id },
          data: { status: done ? "COMPLETED" : "TO_FULFILL" },
        });
      }
    }
    await tx.deliveryNote.update({
      where: { id: dn.id },
      data: { totalCogs: round2(cogs) }, // status already claimed at the top
    });
    await emitEvent(tx, "DeliveryNotePosted", {
      deliveryNoteId: dn.id,
      name: dn.name,
      customerId: dn.customerId,
      warehouseId: dn.warehouseId,
      salesOrderId: dn.salesOrderId,
    });
  });
}

export async function cancelDeliveryNote(id: string) {
  const dn = await prisma.deliveryNote.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!dn) throw new Error("Delivery Note not found");
  if (dn.status !== "SUBMITTED")
    throw new Error("Only submitted notes can be cancelled");
  const serialTracked = new Set(
    (
      await prisma.item.findMany({
        where: { id: { in: dn.items.map((i) => i.itemId) }, hasSerialNo: true },
        select: { id: true },
      })
    ).map((i) => i.id),
  );
  const stockQty = await lineStockQty(dn.items, serialTracked);
  const qOf = (it: { id: string; qty: number }) => stockQty.get(it.id) ?? it.qty;
  await prisma.$transaction(async (tx) => {
    const sles = await tx.stockLedgerEntry.findMany({
      where: { voucherType: VT, voucherNo: dn.name, isCancelled: false },
    });
    for (const s of sles) {
      await postStockLedger(tx, {
        itemId: s.itemId,
        warehouseId: s.warehouseId,
        actualQty: -s.actualQty,
        incomingRate: Number(s.valuationRate),
        voucherType: VT,
        voucherNo: dn.name,
        voucherDetailId: s.voucherDetailId,
        postingAt: new Date(),
        batchId: s.batchId,
      });
    }
    await tx.stockLedgerEntry.updateMany({
      where: { voucherType: VT, voucherNo: dn.name, isCancelled: false },
      data: { isCancelled: true },
    });
    // Return any serial-tracked units to stock.
    await restoreSerials(tx, { voucherType: VT, voucherNo: dn.name });
    if (dn.salesOrderId) {
      const so = await tx.salesOrder.findUnique({
        where: { id: dn.salesOrderId },
        include: { items: true },
      });
      if (so && so.status !== "CANCELLED") {
        const del = new Map<string, number>();
        for (const it of dn.items)
          del.set(it.itemId, (del.get(it.itemId) ?? 0) + qOf(it));
        for (const [itemId, q] of Array.from(del.entries())) {
          const soItem = so.items.find((p) => p.itemId === itemId);
          if (!soItem) continue;
          await tx.salesOrderItem.update({
            where: { id: soItem.id },
            data: { deliveredQty: { decrement: q } },
          });
          await adjustBinReservation(tx, {
            itemId,
            warehouseId: so.warehouseId,
            reservedDelta: q,
          });
        }
        await tx.salesOrder.update({
          where: { id: so.id },
          data: { status: "TO_FULFILL" },
        });
      }
    }
    await tx.deliveryNote.update({
      where: { id: dn.id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
  });
}

// ---- dispatch + in-transit lifecycle (post-submit) ----

async function liveNote(id: string) {
  const dn = await prisma.deliveryNote.findUnique({ where: { id } });
  if (!dn) throw new Error("Delivery Note not found");
  if (dn.status !== "SUBMITTED")
    throw new Error("Submit (post the stock-out) before updating dispatch");
  return dn;
}

export async function dispatchDeliveryNote(
  id: string,
  t: {
    transporter?: string | null;
    vehicleNo?: string | null;
    driverName?: string | null;
    destination?: string | null;
  },
  approverRole?: string,
  // Dynamic Selling approve right from the Role Access matrix. Falls back to the
  // legacy role gate when not supplied (seeds/scripts).
  canAuthorize?: boolean,
) {
  // Maker-checker: authorizing dispatch (the point goods leave) is gated on
  // Selling approve rights.
  const mayAuthorize =
    canAuthorize ?? (approverRole === "ADMIN" || approverRole === "DIRECTOR");
  if (!mayAuthorize)
    throw new Error("You don't have approval rights to authorize dispatch.");
  const dn = await liveNote(id);
  if (dn.deliveryStatus !== "NOT_DISPATCHED")
    throw new Error("Already dispatched");
  await prisma.deliveryNote.update({
    where: { id },
    data: {
      deliveryStatus: "DISPATCHED",
      dispatchedAt: new Date(),
      transporter: t.transporter?.trim() || null,
      vehicleNo: t.vehicleNo?.trim() || null,
      driverName: t.driverName?.trim() || null,
      destination: t.destination?.trim() || null,
    },
  });
}

export async function setDeliveryInTransit(id: string) {
  const dn = await liveNote(id);
  if (dn.deliveryStatus !== "DISPATCHED")
    throw new Error("Dispatch the note first");
  await prisma.deliveryNote.update({
    where: { id },
    data: { deliveryStatus: "IN_TRANSIT" },
  });
}

export async function confirmDeliveryReceipt(id: string, receivedBy?: string) {
  const dn = await liveNote(id);
  if (!["DISPATCHED", "IN_TRANSIT", "EXCEPTION"].includes(dn.deliveryStatus))
    throw new Error("Dispatch the note before confirming receipt");
  await prisma.deliveryNote.update({
    where: { id },
    data: {
      deliveryStatus: "DELIVERED",
      deliveredAt: new Date(),
      receivedBy: receivedBy?.trim() || null,
      exceptionNote: null,
    },
  });
}

export async function flagDeliveryException(id: string, note?: string) {
  const dn = await liveNote(id);
  if (dn.deliveryStatus === "DELIVERED")
    throw new Error("This delivery is already confirmed");
  await prisma.deliveryNote.update({
    where: { id },
    data: { deliveryStatus: "EXCEPTION", exceptionNote: note?.trim() || null },
  });
}
