import type { Prisma, QuotationStatus, BookingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { notify } from "@/lib/services/crm-notifications";
import type {
  QuotationRow, BookingRow, LeadSales,
} from "@/modules/crm/sales/schema";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

async function seq(model: "quotation" | "booking", prefix: string) {
  const year = new Date().getFullYear();
  const count = model === "quotation" ? await prisma.quotation.count() : await prisma.booking.count();
  return `${prefix}-${year}-${String(count + 1).padStart(5, "0")}`;
}

function qRow(q: Prisma.QuotationGetPayload<{ include: { customer: { select: { name: true } } } }>): QuotationRow {
  return { id: q.id, name: q.name, customer: q.customer.name, model: q.model, variant: q.variant, total: Number(q.total), status: q.status, createdAt: q.createdAt.toISOString() };
}
function bRow(b: Prisma.BookingGetPayload<{ include: { customer: { select: { name: true } } } }>): BookingRow {
  return { id: b.id, name: b.name, customer: b.customer.name, model: b.model, variant: b.variant, amount: Number(b.amount), status: b.status, paymentStatus: b.paymentStatus, expectedDeliveryAt: b.expectedDeliveryAt ? b.expectedDeliveryAt.toISOString() : null, createdAt: b.createdAt.toISOString() };
}

export async function createQuotation(v: {
  customerId: string; leadId?: string | null; dealerId?: string | null; model: string; variant?: string | null;
  basePrice: number; discount: number; additionalCharges: number; validUntil?: string | null;
}) {
  const total = round2(v.basePrice - v.discount + v.additionalCharges);
  const name = await seq("quotation", "QT");
  const q = await prisma.quotation.create({
    data: {
      name, customerId: v.customerId, leadId: v.leadId || null, dealerId: v.dealerId || null,
      model: v.model.trim(), variant: v.variant?.trim() || null,
      basePrice: v.basePrice, discount: v.discount, additionalCharges: v.additionalCharges, total,
      validUntil: v.validUntil ? new Date(v.validUntil) : null,
    },
  });
  return { id: q.id, name };
}

export async function updateQuotationStatus(id: string, status: string) {
  await prisma.quotation.update({ where: { id }, data: { status: status as QuotationStatus } });
}

export async function createBooking(v: {
  customerId: string; leadId?: string | null; dealerId?: string | null; quotationId?: string | null;
  model: string; variant?: string | null; amount: number; expectedDeliveryAt?: string | null;
}) {
  const name = await seq("booking", "BKG");
  const b = await prisma.booking.create({
    data: {
      name, customerId: v.customerId, leadId: v.leadId || null, dealerId: v.dealerId || null, quotationId: v.quotationId || null,
      model: v.model.trim(), variant: v.variant?.trim() || null, amount: v.amount,
      expectedDeliveryAt: v.expectedDeliveryAt ? new Date(v.expectedDeliveryAt) : null,
    },
  });
  // Advance the lead when a booking is raised.
  if (v.leadId) await prisma.lead.update({ where: { id: v.leadId }, data: { status: "BOOKING_INITIATED" } });
  await notify({ event: "BookingCreated", entityType: "Booking", entityId: b.id, message: `${name} created · ${v.model}` });
  return { id: b.id, name };
}

export async function updateBookingStatus(id: string, v: { status?: string; paymentStatus?: string | null }) {
  const data: Prisma.BookingUpdateInput = {};
  if (v.status) data.status = v.status as BookingStatus;
  if (v.paymentStatus !== undefined) data.paymentStatus = v.paymentStatus?.trim() || null;
  const b = await prisma.booking.update({ where: { id }, data, select: { leadId: true, status: true } });
  // Mark the lead converted when its booking completes.
  if (b.leadId && b.status === "COMPLETED")
    await prisma.lead.update({ where: { id: b.leadId }, data: { status: "CONVERTED" } });
}

export async function leadSales(leadId: string): Promise<LeadSales> {
  const [qs, bs] = await Promise.all([
    prisma.quotation.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, include: { customer: { select: { name: true } } } }),
    prisma.booking.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, include: { customer: { select: { name: true } } } }),
  ]);
  return { quotations: qs.map(qRow), bookings: bs.map(bRow) };
}

export async function listQuotations(filter: { status?: string } = {}): Promise<QuotationRow[]> {
  const where: Prisma.QuotationWhereInput = {};
  if (filter.status && filter.status !== "all") where.status = filter.status as QuotationStatus;
  const rows = await prisma.quotation.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { customer: { select: { name: true } } } });
  return rows.map(qRow);
}

export async function listBookings(filter: { status?: string } = {}): Promise<BookingRow[]> {
  const where: Prisma.BookingWhereInput = {};
  if (filter.status && filter.status !== "all") where.status = filter.status as BookingStatus;
  const rows = await prisma.booking.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { customer: { select: { name: true } } } });
  return rows.map(bRow);
}
