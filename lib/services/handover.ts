import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { deliverVehicle } from "@/lib/services/vehicle-lifecycle";
import {
  HANDOVER_TEMPLATE,
  type CreateHandoverValues,
  type HandoverDetailsValues,
  type HandoverRead,
  type HandoverStatus,
  type PaymentStatus,
  type SignHandoverValues,
  type UpdateHandoverItemValues,
} from "@/modules/dms/handover/schema";

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

async function generateHandoverName(tx: Prisma.TransactionClient) {
  const year = new Date().getFullYear();
  const count = await tx.handover.count({
    where: { name: { startsWith: `HO-${year}-` } },
  });
  return `HO-${year}-${String(count + 1).padStart(5, "0")}`;
}

export async function getVehicleHandover(
  vehicleId: string,
): Promise<HandoverRead | null> {
  const r = await prisma.handover.findFirst({
    where: { vehicleId, status: { not: "CANCELLED" } },
    orderBy: { createdAt: "desc" },
    include: {
      items: { orderBy: { sortOrder: "asc" } },
      photos: { orderBy: { createdAt: "asc" } },
      events: { orderBy: { at: "desc" }, take: 50 },
      vehicle: {
        select: {
          status: true,
          sellingRate: true,
          accessories: {
            select: { id: true, itemId: true, qty: true, rate: true, amount: true },
          },
        },
      },
    },
  });
  if (!r) return null;

  // Resolve accessory item names (loose refs to core Item).
  const itemIds = r.vehicle.accessories.map((a) => a.itemId);
  const items = itemIds.length
    ? await prisma.item.findMany({
        where: { id: { in: itemIds } },
        select: { id: true, itemCode: true, itemName: true },
      })
    : [];
  const byId = new Map(items.map((i) => [i.id, i]));

  const accessories = r.vehicle.accessories.map((a) => ({
    id: a.id,
    itemCode: byId.get(a.itemId)?.itemCode ?? "—",
    itemName: byId.get(a.itemId)?.itemName ?? "Item",
    qty: a.qty,
    rate: Number(a.rate),
    amount: Number(a.amount),
  }));
  const accessoriesTotal = round2(
    accessories.reduce((s, a) => s + a.amount, 0),
  );

  const itemsTotal = r.items.length;
  const itemsDone = r.items.filter((i) => i.done).length;

  return {
    id: r.id,
    name: r.name,
    status: r.status as HandoverStatus,
    customerId: r.customerId,
    customerName: r.customerName,
    customerPhone: r.customerPhone,
    paymentStatus: r.paymentStatus as PaymentStatus,
    paymentMode: r.paymentMode,
    amountReceived: Number(r.amountReceived),
    customerSigned: r.customerSigned,
    customerSignedName: r.customerSignedName,
    customerSignedAt: iso(r.customerSignedAt),
    staffSignedBy: r.staffSignedBy,
    completedAt: iso(r.completedAt),
    remarks: r.remarks,
    createdAt: r.createdAt.toISOString(),
    vehicleStatus: r.vehicle.status,
    sellingRate: Number(r.vehicle.sellingRate),
    accessoriesTotal,
    accessories,
    itemsDone,
    itemsTotal,
    progress: itemsTotal ? Math.round((itemsDone / itemsTotal) * 100) : 0,
    items: r.items.map((i) => ({
      id: i.id,
      category: i.category,
      label: i.label,
      done: i.done,
      note: i.note,
      sortOrder: i.sortOrder,
    })),
    photos: r.photos.map((p) => ({
      id: p.id,
      url: p.url,
      caption: p.caption,
      createdAt: p.createdAt.toISOString(),
    })),
    events: r.events.map((e) => ({
      id: e.id,
      message: e.message,
      byUser: e.byUser,
      at: e.at.toISOString(),
    })),
  };
}

export async function createHandover(
  vehicleId: string,
  values: CreateHandoverValues,
  by?: string | null,
) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { id: true, status: true },
  });
  if (!vehicle) throw new Error("Vehicle not found");
  if (vehicle.status !== "PDI_DONE")
    throw new Error("Vehicle must pass PDI before a handover can start");

  const existing = await prisma.handover.findFirst({
    where: { vehicleId, status: "PENDING" },
    select: { id: true },
  });
  if (existing) return { id: existing.id, name: "" };

  return prisma.$transaction(async (tx) => {
    const name = await generateHandoverName(tx);
    const itemsData = HANDOVER_TEMPLATE.flatMap((g, gi) =>
      g.items.map((label, ii) => ({
        category: g.category,
        label,
        sortOrder: gi * 100 + ii,
      })),
    );
    const h = await tx.handover.create({
      data: {
        name,
        vehicleId,
        status: "PENDING",
        customerId: values.customerId || null,
        customerName: values.customerName?.trim() || null,
        customerPhone: values.customerPhone?.trim() || null,
        items: { create: itemsData },
        events: {
          create: { message: "Handover started", byUser: by ?? null },
        },
      },
    });
    return { id: h.id, name: h.name };
  });
}

export async function updateHandoverDetails(
  id: string,
  values: HandoverDetailsValues,
) {
  await prisma.handover.update({
    where: { id },
    data: {
      customerId: values.customerId || null,
      customerName: values.customerName?.trim() || null,
      customerPhone: values.customerPhone?.trim() || null,
      paymentStatus: values.paymentStatus,
      paymentMode: values.paymentMode?.trim() || null,
      amountReceived: values.amountReceived ?? 0,
      remarks: values.remarks?.trim() || null,
    },
  });
  return { id };
}

export async function updateHandoverItem(
  itemId: string,
  values: UpdateHandoverItemValues,
  by?: string | null,
) {
  const item = await prisma.handoverItem.findUnique({ where: { id: itemId } });
  if (!item) throw new Error("Handover item not found");
  await prisma.$transaction(async (tx) => {
    await tx.handoverItem.update({
      where: { id: itemId },
      data: { done: values.done, note: values.note?.trim() || null },
    });
    await tx.handoverEvent.create({
      data: {
        handoverId: item.handoverId,
        message: `${item.label} ${values.done ? "done" : "reopened"}`,
        byUser: by ?? null,
      },
    });
  });
  return { ok: true };
}

export async function addHandoverPhoto(
  id: string,
  values: { url: string; caption?: string },
  by?: string | null,
) {
  const h = await prisma.handover.findUnique({ where: { id }, select: { id: true } });
  if (!h) throw new Error("Handover not found");
  const photo = await prisma.handoverPhoto.create({
    data: { handoverId: id, url: values.url, caption: values.caption?.trim() || null },
  });
  await prisma.handoverEvent.create({
    data: { handoverId: id, message: "Handover photo added", byUser: by ?? null },
  });
  return { id: photo.id };
}

export async function removeHandoverPhoto(photoId: string) {
  await prisma.handoverPhoto.delete({ where: { id: photoId } });
  return { ok: true };
}

export async function signHandover(
  id: string,
  values: SignHandoverValues,
  by?: string | null,
) {
  await prisma.$transaction(async (tx) => {
    await tx.handover.update({
      where: { id },
      data: {
        customerSigned: true,
        customerSignedName: values.customerSignedName.trim(),
        customerSignedAt: new Date(),
        staffSignedBy: values.staffSignedBy?.trim() || by || null,
      },
    });
    await tx.handoverEvent.create({
      data: {
        handoverId: id,
        message: `Customer sign-off captured — ${values.customerSignedName.trim()}`,
        byUser: by ?? null,
      },
    });
  });
  return { ok: true };
}

export async function revokeHandoverSignoff(id: string, by?: string | null) {
  await prisma.$transaction(async (tx) => {
    await tx.handover.update({
      where: { id },
      data: {
        customerSigned: false,
        customerSignedName: null,
        customerSignedAt: null,
      },
    });
    await tx.handoverEvent.create({
      data: { handoverId: id, message: "Sign-off revoked", byUser: by ?? null },
    });
  });
  return { ok: true };
}

// Finalize: all checks done + customer signed → deliver the vehicle (posts GL,
// activates warranty, issues accessories) and mark the handover completed.
export async function completeHandover(id: string, by?: string | null) {
  const h = await prisma.handover.findUnique({
    where: { id },
    include: {
      items: true,
      vehicle: {
        include: {
          accessories: { select: { itemId: true, qty: true, rate: true } },
        },
      },
    },
  });
  if (!h) throw new Error("Handover not found");
  if (h.status !== "PENDING") throw new Error("Handover is not open");
  if (!h.customerName?.trim())
    throw new Error("Capture the customer name before completing");
  const pending = h.items.filter((i) => !i.done).length;
  if (pending > 0)
    throw new Error(`Complete all ${pending} remaining handover checks first`);
  if (!h.customerSigned)
    throw new Error("Capture the customer sign-off before completing");
  if (h.vehicle.status !== "PDI_DONE")
    throw new Error("Vehicle must have passed PDI before handover");
  if (!h.vehicle.warrantyPlanId)
    throw new Error(
      "Attach a warranty plan to this vehicle (at allocation) before completing the handover.",
    );

  const accessories = h.vehicle.accessories.map((a) => ({
    itemId: a.itemId,
    qty: a.qty,
    rate: Number(a.rate),
  }));

  // Reuse the canonical delivery posting (status → DELIVERED, GL, warranty).
  await deliverVehicle(
    h.vehicleId,
    {
      customerId: h.customerId,
      customerName: h.customerName.trim(),
      warrantyPlanId: h.vehicle.warrantyPlanId,
      accessories,
      note: `Handover ${h.name}`,
    },
    by,
  );

  await prisma.$transaction(async (tx) => {
    await tx.handover.update({
      where: { id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    await tx.handoverEvent.create({
      data: {
        handoverId: id,
        message: "Handover completed — vehicle delivered",
        byUser: by ?? null,
      },
    });
  });
  return { ok: true };
}

export async function cancelHandover(id: string, by?: string | null) {
  await prisma.$transaction(async (tx) => {
    await tx.handover.update({ where: { id }, data: { status: "CANCELLED" } });
    await tx.handoverEvent.create({
      data: { handoverId: id, message: "Handover cancelled", byUser: by ?? null },
    });
  });
  return { ok: true };
}

export async function deleteHandover(id: string) {
  await prisma.handover.delete({ where: { id } });
  return { ok: true };
}
