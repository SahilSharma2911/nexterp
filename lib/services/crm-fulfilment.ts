import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { OPEN_BOOKING, pdiState } from "@/lib/crm-rules";
import { assertBooking } from "@/lib/crm-scope";
import type { CrmScope } from "@/lib/crm-access";
import { VEHICLE_STATUS_LABELS } from "@/modules/dms/vehicles/schema";
import type { BookingFulfilment, FulfilStage } from "@/modules/crm/fulfilment/schema";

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
    if (b.dealerId && v.dealerId && v.dealerId !== b.dealerId)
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
      ...(b.dealerId ? { OR: [{ dealerId: b.dealerId }, { dealerId: null }] } : {}),
      crmBookings: { none: { id: { not: bookingId }, status: { in: [...OPEN_BOOKING] as never[] } } },
    },
    select: { id: true, vin: true, model: true },
    orderBy: { vin: "asc" },
    take: 500,
  });
  return rows.filter((v) => modelMatches(v.model, b.model));
}

// Read-only fulfilment view: the CRM booking + the ERP vehicle's delivery
// progress (allocation, PDI, delivery). A failed PDI blocks "Ready for delivery".
export async function bookingFulfilment(s: CrmScope, bookingId: string): Promise<BookingFulfilment> {
  await assertBooking(s, bookingId);
  const b = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      customer: { select: { name: true } },
      dealer: { select: { name: true } },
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
  const pState = v ? pdiState(pdi?.status) : "na";
  const delivered = !!v?.deliveredAt || v?.status === "DELIVERED";

  let cert: string | null = null;
  if (v) {
    const reg = await prisma.warrantyRegistration.findFirst({
      where: { vehicleId: v.id }, orderBy: { createdAt: "desc" }, select: { certNo: true },
    });
    cert = reg?.certNo ?? null;
  }

  const cancelled = b.status === "CANCELLED";
  const bookingConfirmed = ["CONFIRMED", "UNDER_PROCESSING", "COMPLETED"].includes(b.status);
  const paid = !!b.paymentStatus && !["Not received", "Refunded"].includes(b.paymentStatus);
  const stages: FulfilStage[] = [
    { label: "Booking confirmed", state: cancelled ? "na" : bookingConfirmed ? "done" : "pending" },
    { label: "Payment", state: paid ? "done" : "pending", note: b.paymentStatus ?? undefined },
    { label: "Vehicle allocated", state: v ? "done" : "pending", note: v?.vin },
    {
      label: "PDI",
      state: pState === "na" ? (v ? "pending" : "na") : pState,
      note: pState === "blocked" ? "PDI failed — fix the defects and re-inspect" : pdi?.name,
    },
    { label: "Ready for delivery", state: delivered || (pState === "done" && bookingConfirmed) ? "done" : pState === "blocked" ? "blocked" : "pending" },
    { label: "Delivered", state: delivered ? "done" : "pending" },
  ];

  return {
    booking: {
      id: b.id, name: b.name, model: b.model, variant: b.variant, status: b.status,
      customer: b.customer.name, dealer: b.dealer?.name ?? null, paymentStatus: b.paymentStatus,
      amount: Number(b.amount), expectedDeliveryAt: b.expectedDeliveryAt ? b.expectedDeliveryAt.toISOString() : null,
      notes: b.notes,
    },
    vehicle: v
      ? {
          id: v.id, vin: v.vin, status: v.status,
          statusLabel: VEHICLE_STATUS_LABELS[v.status] ?? v.status,
          deliveredAt: v.deliveredAt ? v.deliveredAt.toISOString() : null,
          batterySoH: v.batterySoH,
        }
      : null,
    pdi: pdi ? { name: pdi.name, status: pdi.status, completedAt: pdi.completedAt ? pdi.completedAt.toISOString() : null } : null,
    warrantyCert: cert,
    stages,
  };
}
