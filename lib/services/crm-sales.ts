import type { Prisma, QuotationStatus, BookingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { notify } from "@/lib/services/crm-notifications";
import { notifyCustomer } from "@/lib/services/crm-comms";
import { nextCrmCode, withCodeRetry } from "@/lib/crm-seq";
import { canApproveDiscount, canConfigure, dealerRecordWhere, leadWhere, type CrmScope } from "@/lib/crm-access";
import {
  BOOKABLE_QUOTE,
  OPEN_BOOKING,
  advanceLead,
  bookingStatusError,
  missingCustomerDetails,
  quoteStatusError,
  quoteTotals,
} from "@/lib/crm-rules";
import { assertBooking, assertCustomer, assertLead, assertQuotation, requireCentral } from "@/lib/crm-scope";
import { ensureCustomer } from "@/lib/services/crm-conversion";
import { PAYMENT_STATUS_OPTIONS, type QuotationRow, type BookingRow, type LeadSales, type PriceRow } from "@/modules/crm/sales/schema";

function qRow(q: Prisma.QuotationGetPayload<{ include: { customer: { select: { name: true } }; dealer: { select: { name: true } } } }>): QuotationRow {
  return {
    id: q.id, name: q.name, leadId: q.leadId, customer: q.customer.name, dealer: q.dealer?.name ?? null,
    model: q.model, variant: q.variant, basePrice: Number(q.basePrice), discount: Number(q.discount),
    additionalCharges: Number(q.additionalCharges), total: Number(q.total), status: q.status,
    validUntil: q.validUntil?.toISOString() ?? null, approvedBy: q.approvedBy, createdAt: q.createdAt.toISOString(),
  };
}
function bRow(b: Prisma.BookingGetPayload<{ include: { customer: { select: { name: true } }; dealer: { select: { name: true } } } }>): BookingRow {
  return {
    id: b.id, name: b.name, leadId: b.leadId, customer: b.customer.name, dealer: b.dealer?.name ?? null,
    model: b.model, variant: b.variant, amount: Number(b.amount), status: b.status, paymentStatus: b.paymentStatus,
    quotationId: b.quotationId, vehicleId: b.vehicleId, notes: b.notes,
    expectedDeliveryAt: b.expectedDeliveryAt ? b.expectedDeliveryAt.toISOString() : null, createdAt: b.createdAt.toISOString(),
  };
}
const inc = { customer: { select: { name: true } }, dealer: { select: { name: true } } } as const;

async function bumpLead(leadId: string | null | undefined, target: string) {
  if (!leadId) return;
  const l = await prisma.lead.findUnique({ where: { id: leadId }, select: { status: true } });
  const next = l ? advanceLead(l.status, target) : null;
  if (next) {
    await prisma.lead.update({ where: { id: leadId }, data: { status: next as never } });
    // Kept on the lead's history like a manual status change.
    await recordAudit(prisma, { entity: "Lead", entityId: leadId, action: "STATUS_CHANGED", actor: "System", reason: "Moved automatically", detail: { from: l!.status, to: next } });
  }
}

/** Lead → its customer + dealer; a dealer user without a lead files under their dealer. */
async function context(s: CrmScope, leadId: string | null | undefined, customerId: string) {
  if (leadId) {
    const l = await assertLead(s, leadId);
    if (l.customerId !== customerId) throw new HttpError(422, "That lead belongs to another customer.");
    if (l.status === "LOST" || l.status === "CONVERTED")
      throw new HttpError(409, `The lead is ${l.status.toLowerCase()} — re-open it first.`);
    return { leadId, dealerId: l.dealerId };
  }
  await assertCustomer(s, customerId);
  // A salesperson sees quotes/bookings only through their lead, so one made
  // from the customer (no lead picked) hangs off the customer's open lead
  // assigned to them — otherwise they'd lose sight of it right away.
  if (s.level === "sales") {
    const l = await prisma.lead.findFirst({
      where: { customerId, status: { notIn: ["LOST", "CONVERTED"] }, ...leadWhere(s) },
      orderBy: { createdAt: "desc" },
      select: { id: true, dealerId: true },
    });
    if (!l) throw new HttpError(409, "This customer has no open lead assigned to you — start it from the lead.");
    return { leadId: l.id, dealerId: l.dealerId };
  }
  return { leadId: null, dealerId: s.level === "central" || s.level === "region" ? null : s.dealerId };
}

// ── Price master ────────────────────────────────────────────────────────────
export async function listPrices(): Promise<PriceRow[]> {
  const rows = await prisma.crmVehiclePrice.findMany({ orderBy: [{ model: "asc" }, { variant: "asc" }] });
  return rows.map((r) => ({
    id: r.id, model: r.model, variant: r.variant || null, exShowroom: Number(r.exShowroom),
    maxDiscount: Number(r.maxDiscount), active: r.active,
  }));
}

export async function upsertPrice(s: CrmScope, v: { model: string; variant?: string | null; exShowroom: number; maxDiscount: number; active?: boolean }) {
  requireCentral(s);
  const model = v.model.trim();
  const variant = v.variant?.trim() || "";
  if (!model) throw new HttpError(422, "Model is required");
  await prisma.crmVehiclePrice.upsert({
    where: { model_variant: { model, variant } },
    update: { exShowroom: v.exShowroom, maxDiscount: v.maxDiscount, active: v.active ?? true },
    create: { model, variant, exShowroom: v.exShowroom, maxDiscount: v.maxDiscount, active: v.active ?? true },
  });
  await recordAudit(prisma, { entity: "VehiclePrice", entityId: `${model}/${variant}`, entityLabel: `${model} ${variant}`.trim(), action: "PRICE_SET", actor: s.userName, detail: { exShowroom: v.exShowroom, maxDiscount: v.maxDiscount } });
}

export async function deletePrice(s: CrmScope, id: string) {
  requireCentral(s);
  await prisma.crmVehiclePrice.update({ where: { id }, data: { active: false } });
}

async function priceFor(model: string, variant: string | null | undefined) {
  const m = model.trim();
  const v = variant?.trim() || "";
  return (
    (await prisma.crmVehiclePrice.findFirst({ where: { model: { equals: m, mode: "insensitive" }, variant: { equals: v, mode: "insensitive" }, active: true } })) ??
    (v ? await prisma.crmVehiclePrice.findFirst({ where: { model: { equals: m, mode: "insensitive" }, variant: "", active: true } }) : null)
  );
}

// ── Quotations ──────────────────────────────────────────────────────────────
export async function createQuotation(
  s: CrmScope,
  v: { customerId: string; leadId?: string | null; model: string; variant?: string | null; discount: number; additionalCharges: number; validUntil?: string | null; notes?: string | null },
) {
  const ctx = await context(s, v.leadId, v.customerId);
  // PRD §15.1: the price comes from the authorised price master, never typed in.
  const price = await priceFor(v.model, v.variant);
  if (!price)
    throw new HttpError(422, `No authorised price for ${v.model}${v.variant ? ` ${v.variant}` : ""} — ask the central team to add it to the price master.`);
  const t = quoteTotals({
    basePrice: Number(price.exShowroom), discount: v.discount, additionalCharges: v.additionalCharges,
    maxDiscount: Number(price.maxDiscount),
  });
  const q = await withCodeRetry(async () =>
    prisma.quotation.create({
      data: {
        name: await nextCrmCode("quotation"), customerId: v.customerId, leadId: ctx.leadId, dealerId: ctx.dealerId,
        model: price.model, variant: price.variant || null, priceRefId: price.id,
        basePrice: price.exShowroom, discount: v.discount, additionalCharges: v.additionalCharges, total: t.total,
        validUntil: v.validUntil ? new Date(v.validUntil) : new Date(Date.now() + 15 * 86400_000),
        status: t.needsApproval ? "PENDING_APPROVAL" : "DRAFT",
        notes: v.notes?.trim() || null,
      },
    }),
  );
  if (t.needsApproval)
    await notify({
      event: "QuotationApprovalNeeded", entityType: "Quotation", entityId: q.id, dealerId: ctx.dealerId, central: true, severity: "ACTION",
      message: `${q.name} · ${q.model} has a ₹${v.discount.toLocaleString("en-IN")} discount above the limit — approval needed`,
    });
  return { id: q.id, name: q.name, needsApproval: t.needsApproval };
}

export async function updateQuotationStatus(s: CrmScope, id: string, status: string) {
  const q = await assertQuotation(s, id);
  const full = await prisma.quotation.findUnique({ where: { id }, select: { name: true, discount: true, priceRefId: true, dealerId: true, validUntil: true } });
  let maxDiscount: number | null = null;
  if (full?.priceRefId) {
    const p = await prisma.crmVehiclePrice.findUnique({ where: { id: full.priceRefId }, select: { maxDiscount: true } });
    maxDiscount = p ? Number(p.maxDiscount) : null;
  }
  const needsApproval = maxDiscount !== null ? Number(full?.discount ?? 0) > maxDiscount : Number(full?.discount ?? 0) > 0;
  const err = quoteStatusError(q.status, status, { needsApproval, canApprove: canApproveDiscount(s) });
  if (err) throw new HttpError(422, err);
  if (status === "SHARED" && full?.validUntil && full.validUntil < new Date())
    throw new HttpError(409, "The quotation has expired — revise it instead.");
  await prisma.quotation.update({
    where: { id },
    data: {
      status: status as QuotationStatus,
      ...(status === "APPROVED" ? { approvedBy: s.userName, approvedAt: new Date() } : {}),
    },
  });
  await recordAudit(prisma, { entity: "Quotation", entityId: id, entityLabel: full?.name, action: status, actor: s.userName, detail: { from: q.status } });
  if (status === "SHARED") await bumpLead(q.leadId, "QUOTATION_SHARED");
  if (status === "ACCEPTED") await bumpLead(q.leadId, "NEGOTIATION");
  if (status === "APPROVED" || status === "REJECTED")
    await notify({
      event: status === "APPROVED" ? "QuotationApproved" : "QuotationRejected", entityType: "Quotation", entityId: id,
      dealerId: full?.dealerId ?? null, central: false, message: `${full?.name} ${status.toLowerCase()} by ${s.userName}`,
    });
}

/** Revise a shared / accepted quotation: a new draft replaces it. */
export async function reviseQuotation(s: CrmScope, id: string, v: { discount: number; additionalCharges: number; validUntil?: string | null }) {
  const q = await assertQuotation(s, id);
  if (q.status !== "SHARED" && q.status !== "ACCEPTED") throw new HttpError(409, "Only a shared or accepted quotation can be revised.");
  const old = await prisma.quotation.findUnique({ where: { id } });
  if (!old) throw new HttpError(404, "Quotation not found");
  const created = await createQuotation(s, {
    customerId: old.customerId, leadId: old.leadId, model: old.model, variant: old.variant,
    discount: v.discount, additionalCharges: v.additionalCharges, validUntil: v.validUntil, notes: `Revision of ${old.name}`,
  });
  await prisma.quotation.update({ where: { id }, data: { status: "REVISED" } });
  return created;
}

// ── Bookings ────────────────────────────────────────────────────────────────
export async function createBooking(
  s: CrmScope,
  v: { customerId: string; leadId?: string | null; quotationId?: string | null; model: string; variant?: string | null; amount: number; expectedDeliveryAt?: string | null; notes?: string | null },
) {
  const ctx = await context(s, v.leadId, v.customerId);
  // The booking's customer carries through to delivery and warranty — their contact details must be complete.
  const cust = await prisma.crmCustomer.findUnique({ where: { id: v.customerId }, select: { name: true, mobile: true, email: true, pinCode: true } });
  const missing = cust ? missingCustomerDetails(cust) : [];
  if (missing.length)
    throw new HttpError(422, `Add the customer's ${missing.join(", ")} before booking (Customer 360 → Edit) — they're needed for delivery and warranty.`);
  let model = v.model.trim();
  let variant = v.variant?.trim() || null;
  // The booking price is synced from the platform: the quotation's total when
  // booked from one, else the price master's ex-showroom. Only without a
  // platform price is the typed amount used; managers change it later, with a reason.
  let platformPrice: number | null = null;
  if (v.quotationId) {
    const q = await assertQuotation(s, v.quotationId);
    const full = await prisma.quotation.findUnique({ where: { id: v.quotationId }, select: { customerId: true, model: true, variant: true, name: true, total: true } });
    if (!BOOKABLE_QUOTE.has(q.status))
      throw new HttpError(409, `Quotation ${full?.name} is ${q.status.toLowerCase().replace("_", " ")} — only an approved, shared or accepted quotation can be booked.`);
    if (full?.customerId !== v.customerId) throw new HttpError(422, "That quotation is for another customer.");
    model = full.model;
    variant = full.variant;
    platformPrice = Number(full.total);
  } else {
    const p = await priceFor(model, variant);
    if (p) platformPrice = Number(p.exShowroom);
  }
  // One live booking per lead (PRD exception: customer changes model → update it).
  if (ctx.leadId) {
    const open = await prisma.booking.findFirst({
      where: { leadId: ctx.leadId, status: { in: [...OPEN_BOOKING] as BookingStatus[] } },
      select: { name: true },
    });
    if (open) throw new HttpError(409, `This lead already has an open booking (${open.name}).`);
  }
  const b = await withCodeRetry(async () =>
    prisma.booking.create({
      data: {
        name: await nextCrmCode("booking"), customerId: v.customerId, leadId: ctx.leadId, dealerId: ctx.dealerId,
        quotationId: v.quotationId || null, model, variant, amount: platformPrice ?? v.amount, platformPrice,
        expectedDeliveryAt: v.expectedDeliveryAt ? new Date(v.expectedDeliveryAt) : null,
        notes: v.notes?.trim() || null,
      },
    }),
  );
  if (v.quotationId) await prisma.quotation.updateMany({ where: { id: v.quotationId, status: { in: ["APPROVED", "SHARED"] } }, data: { status: "ACCEPTED" } });
  await bumpLead(ctx.leadId, "BOOKING_INITIATED");
  await ensureCustomer(v.customerId, s.userName, ctx.leadId); // a booking makes them a customer
  await recordAudit(prisma, { entity: "Booking", entityId: b.id, entityLabel: b.name, action: "CREATED", actor: s.userName });
  await notify({ event: "BookingCreated", entityType: "Booking", entityId: b.id, dealerId: ctx.dealerId, central: true, message: `${b.name} created · ${model}` });
  return { id: b.id, name: b.name };
}

export async function updateBooking(
  s: CrmScope,
  id: string,
  v: { status?: string; paymentStatus?: string | null; reason?: string | null; expectedDeliveryAt?: string | null; notes?: string | null },
) {
  const b = await assertBooking(s, id);
  const data: Prisma.BookingUpdateInput = {};
  if (v.status && v.status !== b.status) {
    const err = bookingStatusError(b.status, v.status);
    if (err) throw new HttpError(422, err);
    if (v.status === "CANCELLED" && !v.reason?.trim()) throw new HttpError(422, "Give a reason for cancelling the booking.");
    data.status = v.status as BookingStatus;
    if (v.status === "CANCELLED") data.notes = `Cancelled: ${v.reason!.trim()}`;
    // A confirmed booking needs payment on record (PRD rule 15).
    if (v.status === "CONFIRMED") {
      const pay = v.paymentStatus ?? (await prisma.booking.findUnique({ where: { id }, select: { paymentStatus: true } }))?.paymentStatus;
      if (!pay || pay === "Not received" || pay === "Refunded")
        throw new HttpError(422, "Record the payment received before confirming the booking.");
    }
  }
  if (v.paymentStatus !== undefined) {
    if (v.paymentStatus && !(PAYMENT_STATUS_OPTIONS as readonly string[]).includes(v.paymentStatus))
      throw new HttpError(422, "Pick a valid payment status.");
    data.paymentStatus = v.paymentStatus || null;
  }
  if (v.expectedDeliveryAt !== undefined) data.expectedDeliveryAt = v.expectedDeliveryAt ? new Date(v.expectedDeliveryAt) : null;
  // General notes edit (cancel sets its own note above, so don't clobber it).
  if (v.notes !== undefined && v.status !== "CANCELLED") data.notes = v.notes?.trim() || null;
  await prisma.booking.update({ where: { id }, data });
  if (data.status) {
    await recordAudit(prisma, { entity: "Booking", entityId: id, action: String(v.status), actor: s.userName, reason: v.reason, detail: { from: b.status } });
    await notify({ event: "BookingStatusChanged", entityType: "Booking", entityId: id, dealerId: b.dealerId, central: true, message: `Booking moved to ${String(v.status).toLowerCase().replace("_", " ")}` });
    if (v.status === "CONFIRMED") {
      const bk = await prisma.booking.findUnique({ where: { id }, select: { customerId: true, name: true, model: true } });
      if (bk)
        await notifyCustomer("BOOKING_CONFIRMED", {
          customerId: bk.customerId, leadId: b.leadId, bookingId: id, dedupeKey: id,
          data: { model: bk.model, ref: bk.name },
        });
    }
    // A cancelled booking hands the lead back to negotiation (unless another booking is live).
    if (v.status === "CANCELLED" && b.leadId) {
      const other = await prisma.booking.count({ where: { leadId: b.leadId, id: { not: id }, status: { in: [...OPEN_BOOKING] as BookingStatus[] } } });
      if (!other) await prisma.lead.updateMany({ where: { id: b.leadId, status: "BOOKING_INITIATED" }, data: { status: "NEGOTIATION" } });
    }
  }
}

/**
 * Called when the ERP delivers a vehicle (vehicle-lifecycle → deliverVehicle):
 * its open booking completes and the lead converts. Idempotent — a repeated
 * delivery event finds nothing open and does nothing (PRD exception list).
 */
export async function completeBookingsForVehicle(vehicleId: string) {
  const open = await prisma.booking.findMany({
    where: { vehicleId, status: { in: [...OPEN_BOOKING] as BookingStatus[] } },
    select: { id: true, name: true, leadId: true, dealerId: true, customerId: true, model: true },
  });
  for (const b of open) {
    const claim = await prisma.booking.updateMany({
      where: { id: b.id, status: { in: [...OPEN_BOOKING] as BookingStatus[] } },
      data: { status: "COMPLETED" },
    });
    if (!claim.count) continue;
    if (b.leadId) {
      const was = await prisma.lead.findUnique({ where: { id: b.leadId }, select: { status: true } });
      const conv = await prisma.lead.updateMany({ where: { id: b.leadId, status: { not: "CONVERTED" } }, data: { status: "CONVERTED" } });
      if (conv.count)
        await recordAudit(prisma, { entity: "Lead", entityId: b.leadId, action: "STATUS_CHANGED", actor: "System", reason: "Vehicle delivered", detail: { from: was?.status ?? null, to: "CONVERTED" } });
    }
    await recordAudit(prisma, { entity: "Booking", entityId: b.id, entityLabel: b.name, action: "COMPLETED", actor: "System", reason: "Vehicle delivered" });
    await notify({ event: "DeliveryCompleted", entityType: "Booking", entityId: b.id, dealerId: b.dealerId, central: true, severity: "SUCCESS", message: `${b.name} delivered — lead converted` });
    await notifyCustomer("DELIVERY_COMPLETED", {
      customerId: b.customerId, leadId: b.leadId, bookingId: b.id, dedupeKey: b.id, data: { model: b.model },
    });
  }
}

// ── Reads ───────────────────────────────────────────────────────────────────
export async function leadSales(s: CrmScope, leadId: string): Promise<LeadSales> {
  await assertLead(s, leadId);
  const [qs, bs] = await Promise.all([
    prisma.quotation.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, include: inc }),
    prisma.booking.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, include: inc }),
  ]);
  return { quotations: qs.map(qRow), bookings: bs.map(bRow), canApprove: canApproveDiscount(s), canEditPrices: canConfigure(s) };
}

export async function listQuotations(s: CrmScope, filter: { status?: string } = {}): Promise<QuotationRow[]> {
  const and: Prisma.QuotationWhereInput[] = [dealerRecordWhere(s) as Prisma.QuotationWhereInput];
  if (filter.status && filter.status !== "all") and.push({ status: filter.status as QuotationStatus });
  const rows = await prisma.quotation.findMany({ where: { AND: and }, orderBy: { createdAt: "desc" }, take: 300, include: inc });
  return rows.map(qRow);
}

export async function listBookings(s: CrmScope, filter: { status?: string } = {}): Promise<BookingRow[]> {
  const and: Prisma.BookingWhereInput[] = [dealerRecordWhere(s) as Prisma.BookingWhereInput];
  if (filter.status && filter.status !== "all") and.push({ status: filter.status as BookingStatus });
  const rows = await prisma.booking.findMany({ where: { AND: and }, orderBy: { createdAt: "desc" }, take: 300, include: inc });
  return rows.map(bRow);
}
