import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  GATE_PASS_CHECKLIST,
  type ArriveValues,
  type GatePassDetailsValues,
  type GatePassItemRow,
  type GatePassPhotoRow,
  type GatePassRead,
  type GatePassStatus,
  type UpdateGpItemValues,
} from "@/modules/dms/gate-pass/schema";

const iso = (d: Date | null) => (d ? d.toISOString() : null);

async function generateGatePassName(tx: Prisma.TransactionClient) {
  const year = new Date().getFullYear();
  const count = await tx.gatePass.count({
    where: { name: { startsWith: `GP-${year}-` } },
  });
  return `GP-${year}-${String(count + 1).padStart(5, "0")}`;
}

function toRead(
  r: Prisma.GatePassGetPayload<{
    include: { items: true; photos: true; events: true };
  }>,
): GatePassRead {
  const items: GatePassItemRow[] = r.items
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((i) => ({
      id: i.id,
      phase: i.phase,
      label: i.label,
      status: i.status,
      note: i.note,
      sortOrder: i.sortOrder,
    }));
  const photos: GatePassPhotoRow[] = r.photos.map((p) => ({
    id: p.id,
    phase: p.phase,
    url: p.url,
    caption: p.caption,
    createdAt: p.createdAt.toISOString(),
  }));
  const dispatchItems = items.filter((i) => i.phase === "DISPATCH");
  const arrivalItems = items.filter((i) => i.phase === "ARRIVAL");

  return {
    id: r.id,
    name: r.name,
    status: r.status as GatePassStatus,
    transporter: r.transporter,
    vehicleNo: r.vehicleNo,
    driverName: r.driverName,
    driverPhone: r.driverPhone,
    origin: r.origin,
    destination: r.destination,
    eta: iso(r.eta),
    dispatchedAt: iso(r.dispatchedAt),
    arrivedAt: iso(r.arrivedAt),
    receivedBy: r.receivedBy,
    remarks: r.remarks,
    createdAt: r.createdAt.toISOString(),
    dispatchItems,
    arrivalItems,
    dispatchPhotos: photos.filter((p) => p.phase === "DISPATCH"),
    arrivalPhotos: photos.filter((p) => p.phase === "ARRIVAL"),
    events: r.events
      .slice()
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .map((e) => ({
        id: e.id,
        message: e.message,
        byUser: e.byUser,
        at: e.at.toISOString(),
      })),
    dispatchChecked: dispatchItems.filter((i) => i.status !== "PENDING").length,
    dispatchTotal: dispatchItems.length,
    arrivalChecked: arrivalItems.filter((i) => i.status !== "PENDING").length,
    arrivalTotal: arrivalItems.length,
    damageCount: items.filter((i) => i.status === "FAIL").length,
  };
}

export async function listVehicleGatePasses(
  vehicleId: string,
): Promise<GatePassRead[]> {
  const rows = await prisma.gatePass.findMany({
    where: { vehicleId },
    orderBy: { createdAt: "desc" },
    include: { items: true, photos: true, events: true },
  });
  return rows.map(toRead);
}

export async function getGatePass(id: string): Promise<GatePassRead | null> {
  const r = await prisma.gatePass.findUnique({
    where: { id },
    include: { items: true, photos: true, events: true },
  });
  return r ? toRead(r) : null;
}

// Creating a gate pass dispatches the vehicle: ALLOCATED → IN_TRANSIT.
export async function createGatePass(
  vehicleId: string,
  values: GatePassDetailsValues,
  by?: string | null,
) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { id: true, status: true, dealerId: true },
  });
  if (!vehicle) throw new Error("Vehicle not found");
  if (vehicle.status !== "ALLOCATED")
    throw new Error(
      "Vehicle must be allocated to a dealer before it can be dispatched",
    );

  return prisma.$transaction(async (tx) => {
    const name = await generateGatePassName(tx);
    const itemsData = (["DISPATCH", "ARRIVAL"] as const).flatMap((phase) =>
      GATE_PASS_CHECKLIST.map((label, i) => ({
        phase,
        label,
        sortOrder: i,
      })),
    );
    const gp = await tx.gatePass.create({
      data: {
        name,
        vehicleId,
        status: "IN_TRANSIT",
        transporter: values.transporter?.trim() || null,
        vehicleNo: values.vehicleNo?.trim() || null,
        driverName: values.driverName?.trim() || null,
        driverPhone: values.driverPhone?.trim() || null,
        origin: values.origin?.trim() || null,
        destination: values.destination?.trim() || null,
        eta: values.eta ? new Date(values.eta) : null,
        remarks: values.remarks?.trim() || null,
        dispatchedAt: new Date(),
        items: { create: itemsData },
        events: {
          create: { message: "Dispatched — in transit", byUser: by ?? null },
        },
      },
    });
    await tx.vehicle.update({
      where: { id: vehicleId },
      data: { status: "IN_TRANSIT" },
    });
    await tx.vehicleEvent.create({
      data: {
        vehicleId,
        stage: "IN_TRANSIT",
        note: values.destination?.trim()
          ? `Dispatched to ${values.destination.trim()} (${name})`
          : `Dispatched (${name})`,
        dealerId: vehicle.dealerId,
        byUser: by ?? null,
      },
    });
    return { id: gp.id, name: gp.name };
  });
}

export async function updateGatePass(
  id: string,
  values: GatePassDetailsValues,
) {
  await prisma.gatePass.update({
    where: { id },
    data: {
      transporter: values.transporter?.trim() || null,
      vehicleNo: values.vehicleNo?.trim() || null,
      driverName: values.driverName?.trim() || null,
      driverPhone: values.driverPhone?.trim() || null,
      origin: values.origin?.trim() || null,
      destination: values.destination?.trim() || null,
      eta: values.eta ? new Date(values.eta) : null,
      remarks: values.remarks?.trim() || null,
    },
  });
  return { id };
}

export async function updateGatePassItem(
  itemId: string,
  values: UpdateGpItemValues,
  by?: string | null,
) {
  const item = await prisma.gatePassItem.findUnique({ where: { id: itemId } });
  if (!item) throw new Error("Checklist item not found");
  await prisma.$transaction(async (tx) => {
    await tx.gatePassItem.update({
      where: { id: itemId },
      data: { status: values.status, note: values.note?.trim() || null },
    });
    await tx.gatePassEvent.create({
      data: {
        gatePassId: item.gatePassId,
        message: `${item.phase === "DISPATCH" ? "Dispatch" : "Arrival"} check — ${item.label}: ${values.status}`,
        byUser: by ?? null,
      },
    });
  });
  return { ok: true };
}

export async function addGatePassPhoto(
  id: string,
  values: { phase: "DISPATCH" | "ARRIVAL"; url: string; caption?: string },
  by?: string | null,
) {
  const gp = await prisma.gatePass.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!gp) throw new Error("Gate pass not found");
  const photo = await prisma.gatePassPhoto.create({
    data: {
      gatePassId: id,
      phase: values.phase,
      url: values.url,
      caption: values.caption?.trim() || null,
    },
  });
  await prisma.gatePassEvent.create({
    data: {
      gatePassId: id,
      message: `${values.phase === "DISPATCH" ? "Dispatch" : "Arrival"} photo added`,
      byUser: by ?? null,
    },
  });
  return { id: photo.id };
}

export async function removeGatePassPhoto(photoId: string) {
  await prisma.gatePassPhoto.delete({ where: { id: photoId } });
  return { ok: true };
}

// Mark arrived: IN_TRANSIT → ARRIVED, and advance the vehicle to AT_DEALER.
export async function arriveGatePass(
  id: string,
  values: ArriveValues,
  by?: string | null,
) {
  const gp = await prisma.gatePass.findUnique({
    where: { id },
    select: { id: true, status: true, vehicleId: true, name: true },
  });
  if (!gp) throw new Error("Gate pass not found");
  if (gp.status !== "IN_TRANSIT")
    throw new Error("Only an in-transit gate pass can be marked arrived");

  await prisma.$transaction(async (tx) => {
    const vehicle = await tx.vehicle.findUnique({
      where: { id: gp.vehicleId },
      select: { status: true, dealerId: true },
    });
    if (!vehicle || vehicle.status !== "IN_TRANSIT")
      throw new Error("Vehicle is not in transit");

    await tx.gatePass.update({
      where: { id },
      data: {
        status: "ARRIVED",
        arrivedAt: new Date(),
        receivedBy: values.receivedBy?.trim() || by || null,
      },
    });
    await tx.vehicle.update({
      where: { id: gp.vehicleId },
      data: { status: "AT_DEALER" },
    });
    await tx.vehicleEvent.create({
      data: {
        vehicleId: gp.vehicleId,
        stage: "AT_DEALER",
        note: values.note?.trim() || `Arrived at dealer (${gp.name})`,
        dealerId: vehicle.dealerId,
        byUser: by ?? null,
      },
    });
    await tx.gatePassEvent.create({
      data: {
        gatePassId: id,
        message: values.receivedBy?.trim()
          ? `Arrived — received by ${values.receivedBy.trim()}`
          : "Arrived at dealer",
        byUser: by ?? null,
      },
    });
  });
  return { ok: true };
}

// Cancel an in-transit gate pass and revert the vehicle to ALLOCATED.
export async function cancelGatePass(id: string, by?: string | null) {
  const gp = await prisma.gatePass.findUnique({
    where: { id },
    select: { id: true, status: true, vehicleId: true, name: true },
  });
  if (!gp) throw new Error("Gate pass not found");
  if (gp.status === "ARRIVED")
    throw new Error("An arrived gate pass can't be cancelled");

  await prisma.$transaction(async (tx) => {
    await tx.gatePass.update({
      where: { id },
      data: { status: "CANCELLED" },
    });
    const vehicle = await tx.vehicle.findUnique({
      where: { id: gp.vehicleId },
      select: { status: true, dealerId: true },
    });
    if (vehicle && vehicle.status === "IN_TRANSIT") {
      await tx.vehicle.update({
        where: { id: gp.vehicleId },
        data: { status: "ALLOCATED" },
      });
      await tx.vehicleEvent.create({
        data: {
          vehicleId: gp.vehicleId,
          stage: "ALLOCATED",
          note: `Dispatch cancelled (${gp.name}) — back with dealer allocation`,
          dealerId: vehicle.dealerId,
          byUser: by ?? null,
        },
      });
    }
    await tx.gatePassEvent.create({
      data: { gatePassId: id, message: "Gate pass cancelled", byUser: by ?? null },
    });
  });
  return { ok: true };
}

export async function deleteGatePass(id: string) {
  await prisma.gatePass.delete({ where: { id } });
  return { ok: true };
}
