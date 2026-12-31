import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import type { VehicleStatus } from "@/modules/dms/vehicles/schema";
import type {
  Transporter,
  TransporterOption,
  TransporterValues,
} from "@/modules/dms/transporters/schema";

function toRow(t: Prisma.TransporterGetPayload<object>): Transporter {
  return {
    id: t.id,
    name: t.name,
    vehicleNo: t.vehicleNo,
    contactPerson: t.contactPerson,
    phone: t.phone,
    gstin: t.gstin,
    notes: t.notes,
    active: t.active,
    createdAt: t.createdAt.toISOString(),
  };
}

function toData(v: TransporterValues) {
  return {
    name: v.name.trim(),
    vehicleNo: v.vehicleNo?.trim() || null,
    contactPerson: v.contactPerson?.trim() || null,
    phone: v.phone?.trim() || null,
    gstin: v.gstin?.trim() || null,
    notes: v.notes?.trim() || null,
    active: v.active ?? true,
  };
}

export async function listTransporters(): Promise<Transporter[]> {
  const rows = await prisma.transporter.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
  return rows.map(toRow);
}

export async function getTransporter(id: string): Promise<Transporter | null> {
  const t = await prisma.transporter.findUnique({ where: { id } });
  return t ? toRow(t) : null;
}

export async function createTransporter(v: TransporterValues): Promise<Transporter> {
  const t = await prisma.transporter.create({ data: toData(v) });
  return toRow(t);
}

export async function updateTransporter(
  id: string,
  v: TransporterValues,
): Promise<Transporter> {
  const t = await prisma.transporter.update({ where: { id }, data: toData(v) });
  return toRow(t);
}

export async function deleteTransporter(id: string): Promise<void> {
  await prisma.transporter.delete({ where: { id } });
}

// One row of this transporter's dispatch history (a vehicle it carried).
export type TransporterDispatch = {
  vehicleId: string;
  vin: string;
  model: string;
  dealer: string | null;
  status: VehicleStatus;
  dispatchDate: string | null;
  dispatchVehicleNo: string | null;
  dispatchDocketNo: string | null;
  ewayBillNo: string | null;
  expectedArrival: string | null;
};

export type TransporterDetail = Transporter & {
  dispatches: TransporterDispatch[];
  totalDispatched: number;
  inTransit: number;
  lastDispatchAt: string | null;
};

// Transporter + the vehicles it has dispatched. Dispatch records the carrier by
// NAME on the vehicle (not a FK), so history = vehicles whose transporter matches.
export async function getTransporterDetail(
  id: string,
): Promise<TransporterDetail | null> {
  const t = await prisma.transporter.findUnique({ where: { id } });
  if (!t) return null;

  const vehicles = await prisma.vehicle.findMany({
    where: { transporter: { equals: t.name, mode: "insensitive" } },
    orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
    take: 300,
    select: {
      id: true,
      vin: true,
      model: true,
      status: true,
      dispatchDate: true,
      dispatchVehicleNo: true,
      dispatchDocketNo: true,
      ewayBillNo: true,
      expectedArrival: true,
      dealer: { select: { name: true } },
    },
  });

  const dispatches: TransporterDispatch[] = vehicles.map((v) => ({
    vehicleId: v.id,
    vin: v.vin,
    model: v.model,
    dealer: v.dealer?.name ?? null,
    status: v.status,
    dispatchDate: v.dispatchDate ? v.dispatchDate.toISOString() : null,
    dispatchVehicleNo: v.dispatchVehicleNo,
    dispatchDocketNo: v.dispatchDocketNo,
    ewayBillNo: v.ewayBillNo,
    expectedArrival: v.expectedArrival ? v.expectedArrival.toISOString() : null,
  }));

  return {
    ...toRow(t),
    dispatches,
    totalDispatched: dispatches.length,
    inTransit: dispatches.filter((d) => d.status === "IN_TRANSIT").length,
    lastDispatchAt: dispatches.find((d) => d.dispatchDate)?.dispatchDate ?? null,
  };
}

// Active transporters for the dispatch picker.
export async function transporterOptions(): Promise<TransporterOption[]> {
  const rows = await prisma.transporter.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, vehicleNo: true },
  });
  return rows;
}
