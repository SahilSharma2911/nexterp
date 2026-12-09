import { prisma } from "@/lib/prisma";
import { VEHICLE_STATUS_LABELS } from "@/modules/dms/vehicles/schema";
import type { BookingFulfilment, FulfilStage } from "@/modules/crm/fulfilment/schema";

export async function linkBookingVehicle(bookingId: string, vehicleId: string | null) {
  await prisma.booking.update({ where: { id: bookingId }, data: { vehicleId: vehicleId || null } });
}

// Read-only fulfilment view: the CRM booking + the ERP vehicle's delivery
// progress (status, PDI, warranty). CRM consumes; ERP owns the transactions.
export async function bookingFulfilment(bookingId: string): Promise<BookingFulfilment | null> {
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
  if (!b) return null;

  const v = b.vehicle;
  const pdi = v?.pdis[0] ?? null;
  const pdiDone = !!pdi && (pdi.status === "SIGNED_OFF" || !!pdi.completedAt);
  const delivered = !!v?.deliveredAt || v?.status === "DELIVERED";

  let cert: string | null = null;
  if (v) {
    const reg = await prisma.warrantyRegistration.findFirst({
      where: { vehicleId: v.id }, orderBy: { createdAt: "desc" }, select: { certNo: true },
    });
    cert = reg?.certNo ?? null;
  }

  const bookingConfirmed = ["CONFIRMED", "UNDER_PROCESSING", "COMPLETED"].includes(b.status);
  const stages: FulfilStage[] = [
    { label: "Booking confirmed", state: bookingConfirmed ? "done" : "pending" },
    { label: "Vehicle allocated", state: v ? "done" : "pending" },
    { label: "PDI", state: pdiDone ? "done" : v ? "pending" : "na" },
    { label: "Delivered", state: delivered ? "done" : "pending" },
  ];

  return {
    booking: {
      id: b.id, name: b.name, model: b.model, variant: b.variant, status: b.status,
      customer: b.customer.name, dealer: b.dealer?.name ?? null,
      amount: Number(b.amount), expectedDeliveryAt: b.expectedDeliveryAt ? b.expectedDeliveryAt.toISOString() : null,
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
