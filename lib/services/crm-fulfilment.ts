import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { OPEN_BOOKING } from "@/lib/crm-rules";
import { assertBooking } from "@/lib/crm-scope";
import type { CrmScope } from "@/lib/crm-access";
import { VEHICLE_STATUS_LABELS } from "@/modules/dms/vehicles/schema";
import type { BookingFulfilment } from "@/modules/crm/fulfilment/schema";
import { pipelineStages, readinessGaps, type HandoverChecklist } from "@/lib/booking-pipeline";
import { canVerifyKyc, toPipelineInput } from "@/lib/services/crm-booking-pipeline";
import { canManagePayments, paymentRow } from "@/lib/services/crm-booking-payments";
import { paymentState } from "@/lib/booking-payments";

const modelMatches = (a: string, b: string) => {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  return x === y || x.includes(y) || y.includes(x);
};

// Attach the ERP vehicle allocated to a booking. CRM only records the
// reference; the ERP owns the vehicle — so the link is validated, never forced.
export async function linkBookingVehicle(s: CrmScope, bookingId: string, vehicleId: string | null) {
  const b = await assertBooking(s, bookingId);
  if (!OPEN_BOOKING.has(b.status)) throw new HttpError(409, "Only an open booking can be allocated a vehicle.");
  if (vehicleId) {
    const v = await prisma.vehicle.findUnique({
      where: { id: vehicleId },
      select: { vin: true, model: true, status: true, dealerId: true },
    });
    if (!v) throw new HttpError(404, "Vehicle not found");
    if (v.status === "DELIVERED" || v.status === "IN_SERVICE")
      throw new HttpError(409, `${v.vin} is already delivered.`);
    if (!modelMatches(v.model, b.model))
      throw new HttpError(422, `${v.vin} is a ${v.model}, but the booking is for ${b.model}.`);
    if (v.dealerId && (b.dealerId ? v.dealerId !== b.dealerId : s.dealerIds !== null && !s.dealerIds.includes(v.dealerId)))
      throw new HttpError(422, `${v.vin} is allocated to another dealer.`);
    const taken = await prisma.booking.findFirst({
      where: { vehicleId, id: { not: bookingId }, status: { in: [...OPEN_BOOKING] as never[] } },
      select: { name: true },
    });
    if (taken) throw new HttpError(409, `${v.vin} is already allocated to booking ${taken.name}.`);
  }
  await prisma.booking.update({ where: { id: bookingId }, data: { vehicleId: vehicleId || null } });
  await recordAudit(prisma, {
    entity: "Booking", entityId: bookingId, action: vehicleId ? "VEHICLE_LINKED" : "VEHICLE_UNLINKED",
    actor: s.userName, detail: { vehicleId },
  });
}

// ERP vehicles that can be linked to a booking: the booking dealer's (or
// unassigned) stock of the booked model, not delivered and not on another
// open booking. Scoped through the booking, so dealers never need ERP access.
export async function linkableVehicles(s: CrmScope, bookingId: string) {
  const b = await assertBooking(s, bookingId);
  const rows = await prisma.vehicle.findMany({
    where: {
      status: { notIn: ["DELIVERED", "IN_SERVICE"] },
      // No dealer on the booking: central may pick any vehicle, others only unallocated stock.
      ...(b.dealerId ? { OR: [{ dealerId: b.dealerId }, { dealerId: null }] } : s.dealerIds === null ? {} : { dealerId: null }),
      crmBookings: { none: { id: { not: bookingId }, status: { in: [...OPEN_BOOKING] as never[] } } },
    },
    select: { id: true, vin: true, model: true },
    orderBy: { vin: "asc" },
    take: 500,
  });
  return rows.filter((v) => modelMatches(v.model, b.model));
}

// Booking fulfilment view: the CRM booking, its delivery pipeline (KYC, finance,
// insurance, registration, subsidy, handover) and the ERP vehicle's progress
// (allocation, PDI, delivery). A failed PDI or a rejected KYC / loan blocks handover.
export async function bookingFulfilment(s: CrmScope, bookingId: string): Promise<BookingFulfilment> {
  await assertBooking(s, bookingId);
  const b = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      customer: { select: { id: true, name: true } },
      dealer: { select: { name: true } },
      documents: { orderBy: { createdAt: "desc" } },
      payments: { orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }] },
      vehicle: {
        select: {
          id: true, vin: true, status: true, deliveredAt: true, batterySoH: true,
          pdis: { orderBy: { createdAt: "desc" }, take: 1, select: { name: true, status: true, completedAt: true } },
        },
      },
    },
  });
  if (!b) throw new HttpError(404, "Booking not found");
  const v = b.vehicle;
  const pdi = v?.pdis[0] ?? null;

  let cert: string | null = null;
  if (v) {
    const reg = await prisma.warrantyRegistration.findFirst({
      where: { vehicleId: v.id }, orderBy: { createdAt: "desc" }, select: { certNo: true },
    });
    cert = reg?.certNo ?? null;
  }

  const input = toPipelineInput(b);
  const num = (x: unknown) => (x == null ? null : Number(x));
  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  return {
    booking: {
      id: b.id, name: b.name, model: b.model, variant: b.variant, status: b.status,
      customer: b.customer.name, customerId: b.customer.id, dealer: b.dealer?.name ?? null, paymentStatus: b.paymentStatus,
      amount: Number(b.amount), expectedDeliveryAt: iso(b.expectedDeliveryAt), notes: b.notes,
      platformPrice: num(b.platformPrice), priceOverriddenBy: b.priceOverriddenBy,
      priceOverriddenAt: iso(b.priceOverriddenAt), priceOverrideReason: b.priceOverrideReason,
    },
    vehicle: v
      ? {
          id: v.id, vin: v.vin, status: v.status,
          statusLabel: VEHICLE_STATUS_LABELS[v.status] ?? v.status,
          deliveredAt: iso(v.deliveredAt), batterySoH: v.batterySoH,
        }
      : null,
    pdi: pdi ? { name: pdi.name, status: pdi.status, completedAt: iso(pdi.completedAt) } : null,
    warrantyCert: cert,
    stages: pipelineStages(input),
    pipeline: {
      kycStatus: b.kycStatus, kycIdType: b.kycIdType, kycIdMasked: b.kycIdMasked, kycRemarks: b.kycRemarks,
      kycVerifiedBy: b.kycVerifiedBy, kycVerifiedAt: iso(b.kycVerifiedAt),
      paymentMode: b.paymentMode, financeStatus: b.financeStatus, financier: b.financier, loanAmount: num(b.loanAmount),
      downPayment: num(b.downPayment), financeRef: b.financeRef, financeRemarks: b.financeRemarks,
      financeAppNo: b.financeAppNo, financeAppliedAt: iso(b.financeAppliedAt), loanApplied: num(b.loanApplied),
      tenureMonths: b.tenureMonths, emi: num(b.emi), processingFee: num(b.processingFee),
      doNumber: b.doNumber, doDate: iso(b.doDate), balanceDueAt: iso(b.balanceDueAt),
      paymentOverrideBy: b.paymentOverrideBy, paymentOverrideAt: iso(b.paymentOverrideAt), paymentOverrideReason: b.paymentOverrideReason,
      insuranceStatus: b.insuranceStatus, insurer: b.insurer, policyNo: b.policyNo, insurancePremium: num(b.insurancePremium),
      insuranceValidTill: iso(b.insuranceValidTill),
      registrationStatus: b.registrationStatus, rtoApplicationNo: b.rtoApplicationNo, registrationNo: b.registrationNo,
      registeredAt: iso(b.registeredAt),
      subsidyApplicable: b.subsidyApplicable, subsidyStatus: b.subsidyStatus, subsidyScheme: b.subsidyScheme,
      subsidyAmount: num(b.subsidyAmount), subsidyRef: b.subsidyRef,
      handoverChecklist: ((b.handoverChecklist ?? {}) as HandoverChecklist) as Record<string, boolean>,
      gaps: input.delivered ? [] : readinessGaps(input),
    },
    documents: b.documents.map((d) => ({ id: d.id, type: d.type, name: d.name, url: d.url, uploadedBy: d.uploadedBy, createdAt: d.createdAt.toISOString() })),
    payments: b.payments.map(paymentRow),
    payment: (() => {
      const st = paymentState(b);
      // A delivered booking has nothing left to hold back.
      return { ...st, deliveryBlock: input.delivered ? null : st.deliveryBlock };
    })(),
    canManagePayments: canManagePayments(s),
    canVerifyKyc: canVerifyKyc(s),
    editable: OPEN_BOOKING.has(b.status),
  };
}
