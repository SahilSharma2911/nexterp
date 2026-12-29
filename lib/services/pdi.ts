import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import { getActivePdiChecklist } from "@/lib/services/pdi-checklist";
import {
  SIGNOFF_ROLES,
  SIGNOFF_ROLE_LABELS,
  type CreatePdiValues,
  type DefectValues,
  type PdiAnalytics,
  type PdiDetail,
  type PdiDetailsValues,
  type PdiListItem,
  type PdiStatus,
  type SetSignoffValues,
  type UpdateDefectValues,
  type UpdateItemValues,
} from "@/modules/dms/pdi/schema";

const SORTABLE = ["name", "status", "createdAt"] as const;
const iso = (d: Date | null) => (d ? d.toISOString() : null);

async function generatePdiName(tx: Prisma.TransactionClient) {
  const year = new Date().getFullYear();
  const count = await tx.pdi.count({
    where: { name: { startsWith: `PDI-${year}-` } },
  });
  return `PDI-${year}-${String(count + 1).padStart(5, "0")}`;
}

// ---- list + analytics ----

export async function listPdi(
  p: ListParams,
  filters: { status?: string; vehicleId?: string },
): Promise<ListResponse<PdiListItem>> {
  const where: Prisma.PdiWhereInput = {};
  if (filters.status && filters.status !== "all")
    where.status = filters.status as Prisma.PdiWhereInput["status"];
  if (filters.vehicleId) where.vehicleId = filters.vehicleId;
  if (p.search) {
    where.OR = [
      { name: { contains: p.search, mode: "insensitive" } },
      { vehicle: { vin: { contains: p.search, mode: "insensitive" } } },
      { vehicle: { model: { contains: p.search, mode: "insensitive" } } },
    ];
  }

  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });
  const [rows, total] = await Promise.all([
    prisma.pdi.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        vehicle: {
          select: { id: true, vin: true, model: true, variant: true, imageUrl: true },
        },
        items: { select: { status: true } },
        defects: { select: { status: true } },
      },
    }),
    prisma.pdi.count({ where }),
  ]);

  return {
    rows: rows.map((r): PdiListItem => {
      const itemCount = r.items.length;
      const decided = r.items.filter((i) => i.status !== "PENDING").length;
      return {
        id: r.id,
        name: r.name,
        vehicleId: r.vehicle.id,
        vin: r.vehicle.vin,
        model: r.vehicle.model,
        variant: r.vehicle.variant,
        imageUrl: r.vehicle.imageUrl,
        status: r.status as PdiStatus,
        inspector: r.inspector,
        progress: itemCount ? Math.round((decided / itemCount) * 100) : 0,
        passCount: r.items.filter((i) => i.status === "PASS").length,
        failCount: r.items.filter((i) => i.status === "FAIL").length,
        itemCount,
        openDefects: r.defects.filter((d) => d.status !== "RESOLVED").length,
        scheduledAt: iso(r.scheduledAt),
        createdAt: r.createdAt.toISOString(),
      };
    }),
    total,
    page: p.page,
    limit: p.limit,
  };
}

export async function getPdiAnalytics(): Promise<PdiAnalytics> {
  const rows = await prisma.pdi.findMany({
    include: {
      items: { select: { status: true } },
      defects: { select: { status: true } },
    },
  });
  let inProgress = 0,
    scheduled = 0,
    signedOff = 0,
    failed = 0,
    openDefects = 0,
    progressSum = 0;
  for (const r of rows) {
    if (r.status === "IN_PROGRESS") inProgress++;
    else if (r.status === "SCHEDULED") scheduled++;
    else if (r.status === "SIGNED_OFF") signedOff++;
    else if (r.status === "FAILED") failed++;
    openDefects += r.defects.filter((d) => d.status !== "RESOLVED").length;
    const decided = r.items.filter((i) => i.status !== "PENDING").length;
    progressSum += r.items.length ? (decided / r.items.length) * 100 : 0;
  }
  const total = rows.length;
  return {
    total,
    inProgress,
    scheduled,
    signedOff,
    failed,
    openDefects,
    avgProgress: total ? Math.round(progressSum / total) : 0,
  };
}

// ---- detail ----

export async function getPdi(id: string): Promise<PdiDetail | null> {
  const r = await prisma.pdi.findUnique({
    where: { id },
    include: {
      vehicle: { include: { dealer: { select: { name: true } } } },
      items: { orderBy: { sortOrder: "asc" } },
      photos: { orderBy: { createdAt: "asc" } },
      defects: { orderBy: { createdAt: "desc" } },
      signoffs: true,
      events: { orderBy: { at: "desc" }, take: 50 },
    },
  });
  if (!r) return null;

  const itemCount = r.items.length;
  const passCount = r.items.filter((i) => i.status === "PASS").length;
  const failCount = r.items.filter((i) => i.status === "FAIL").length;
  const pendingCount = r.items.filter((i) => i.status === "PENDING").length;
  const decided = itemCount - pendingCount;

  // keep the stored signoff order stable (template order)
  const signoffs = SIGNOFF_ROLES.map((role) => {
    const s = r.signoffs.find((x) => x.role === role);
    return {
      id: s?.id ?? role,
      role,
      name: s?.name ?? null,
      signed: s?.signed ?? false,
      signedBy: s?.signedBy ?? null,
      signedAt: iso(s?.signedAt ?? null),
    };
  });

  return {
    id: r.id,
    name: r.name,
    status: r.status as PdiStatus,
    inspector: r.inspector,
    location: r.location,
    odometer: r.odometer,
    scheduledAt: iso(r.scheduledAt),
    startedAt: iso(r.startedAt),
    completedAt: iso(r.completedAt),
    remarks: r.remarks,
    createdAt: r.createdAt.toISOString(),
    vehicle: {
      id: r.vehicle.id,
      vin: r.vehicle.vin,
      model: r.vehicle.model,
      variant: r.vehicle.variant,
      color: r.vehicle.color,
      imageUrl: r.vehicle.imageUrl,
      status: r.vehicle.status,
      dealerName: r.vehicle.dealer?.name ?? null,
      batterySerial: r.vehicle.batterySerial,
      motorSerial: r.vehicle.motorSerial,
    },
    progress: itemCount ? Math.round((decided / itemCount) * 100) : 0,
    itemCount,
    passCount,
    failCount,
    pendingCount,
    openDefects: r.defects.filter((d) => d.status !== "RESOLVED").length,
    signedCount: signoffs.filter((s) => s.signed).length,
    signoffTotal: signoffs.length,
    items: r.items.map((i) => ({
      id: i.id,
      category: i.category,
      label: i.label,
      status: i.status as PdiDetail["items"][number]["status"],
      note: i.note,
      sortOrder: i.sortOrder,
    })),
    photos: r.photos.map((ph) => ({
      id: ph.id,
      url: ph.url,
      caption: ph.caption,
      createdAt: ph.createdAt.toISOString(),
    })),
    defects: r.defects.map((d) => ({
      id: d.id,
      title: d.title,
      description: d.description,
      severity: d.severity as PdiDetail["defects"][number]["severity"],
      status: d.status as PdiDetail["defects"][number]["status"],
      assignee: d.assignee,
      createdAt: d.createdAt.toISOString(),
      resolvedAt: iso(d.resolvedAt),
    })),
    signoffs,
    activity: r.events.map((e) => ({
      id: e.id,
      message: e.message,
      byUser: e.byUser,
      at: e.at.toISOString(),
    })),
  };
}

// ---- create ----

export async function createPdi(values: CreatePdiValues, by?: string | null) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: values.vehicleId },
    select: { id: true, vin: true },
  });
  if (!vehicle) throw new Error("Vehicle not found");

  // Seed the inspection from the admin-managed template (falls back to the
  // built-in standard list when head office hasn't customised it yet).
  const template = await getActivePdiChecklist();
  return prisma.$transaction(async (tx) => {
    const name = await generatePdiName(tx);
    const itemsData = template.flatMap((g, gi) =>
      g.items.map((it, ii) => ({
        category: g.category,
        label: it.label,
        sortOrder: gi * 100 + ii,
      })),
    );
    const pdi = await tx.pdi.create({
      data: {
        name,
        vehicleId: values.vehicleId,
        status: "SCHEDULED",
        inspector: values.inspector?.trim() || by || null,
        location: values.location?.trim() || null,
        scheduledAt: values.scheduledAt ? new Date(values.scheduledAt) : null,
        items: { create: itemsData },
        signoffs: { create: SIGNOFF_ROLES.map((role) => ({ role })) },
        events: {
          create: {
            message: `PDI opened for ${vehicle.vin}`,
            byUser: by ?? null,
          },
        },
      },
    });
    return { id: pdi.id, name: pdi.name };
  });
}

// ---- status recompute (shared) ----
// Recomputes aggregate state after any change and, on the first transition into
// SIGNED_OFF, advances the vehicle to PDI_DONE.
async function refreshPdi(
  tx: Prisma.TransactionClient,
  pdiId: string,
  by?: string | null,
) {
  const pdi = await tx.pdi.findUniqueOrThrow({
    where: { id: pdiId },
    include: { items: true, signoffs: true },
  });
  if (pdi.status === "CANCELLED") return;

  const total = pdi.items.length;
  const pending = pdi.items.filter((i) => i.status === "PENDING").length;
  const fail = pdi.items.filter((i) => i.status === "FAIL").length;
  const decided = total - pending;
  const allSigned =
    pdi.signoffs.length > 0 && pdi.signoffs.every((s) => s.signed);
  const anySigned = pdi.signoffs.some((s) => s.signed);

  let next: PdiStatus;
  if (allSigned && pending === 0 && fail === 0) next = "SIGNED_OFF";
  else if (pending === 0 && total > 0 && fail > 0) next = "FAILED";
  else if (decided > 0 || anySigned) next = "IN_PROGRESS";
  else next = "SCHEDULED";

  const data: Prisma.PdiUpdateInput = { status: next };
  if (next === "IN_PROGRESS" && !pdi.startedAt) data.startedAt = new Date();
  if ((next === "SIGNED_OFF" || next === "FAILED") && !pdi.completedAt)
    data.completedAt = new Date();
  if (next !== "SIGNED_OFF" && next !== "FAILED") data.completedAt = null;
  await tx.pdi.update({ where: { id: pdiId }, data });

  // First time it becomes SIGNED_OFF → push the vehicle forward.
  if (next === "SIGNED_OFF" && pdi.status !== "SIGNED_OFF") {
    const v = await tx.vehicle.findUnique({ where: { id: pdi.vehicleId } });
    if (v && v.status === "AT_DEALER") {
      await tx.vehicle.update({
        where: { id: v.id },
        data: { status: "PDI_DONE" },
      });
      await tx.vehicleEvent.create({
        data: {
          vehicleId: v.id,
          stage: "PDI_DONE",
          note: `PDI ${pdi.name} signed off`,
          dealerId: v.dealerId,
          byUser: by ?? null,
        },
      });
      await tx.pdiEvent.create({
        data: {
          pdiId,
          message: "PDI signed off — vehicle advanced to PDI done",
          byUser: by ?? null,
        },
      });
    } else {
      await tx.pdiEvent.create({
        data: { pdiId, message: "PDI signed off", byUser: by ?? null },
      });
    }
  }
}

// ---- mutations ----

export async function updatePdiDetails(id: string, values: PdiDetailsValues) {
  await prisma.pdi.update({
    where: { id },
    data: {
      inspector: values.inspector?.trim() || null,
      location: values.location?.trim() || null,
      odometer: values.odometer ?? null,
      scheduledAt: values.scheduledAt ? new Date(values.scheduledAt) : null,
      remarks: values.remarks?.trim() || null,
    },
  });
  return { id };
}

export async function updatePdiItem(
  itemId: string,
  values: UpdateItemValues,
  by?: string | null,
) {
  const item = await prisma.pdiItem.findUnique({ where: { id: itemId } });
  if (!item) throw new Error("Checklist item not found");
  await prisma.$transaction(async (tx) => {
    await tx.pdiItem.update({
      where: { id: itemId },
      data: { status: values.status, note: values.note?.trim() || null },
    });
    await tx.pdiEvent.create({
      data: {
        pdiId: item.pdiId,
        message: `${item.label} marked ${values.status}`,
        byUser: by ?? null,
      },
    });
    await refreshPdi(tx, item.pdiId, by);
  });
  return { ok: true };
}

export async function setPdiSignoff(
  id: string,
  values: SetSignoffValues,
  by?: string | null,
) {
  await prisma.$transaction(async (tx) => {
    const so = await tx.pdiSignoff.findUnique({
      where: { pdiId_role: { pdiId: id, role: values.role } },
    });
    if (!so) throw new Error("Sign-off role not found");
    await tx.pdiSignoff.update({
      where: { id: so.id },
      data: values.signed
        ? {
            signed: true,
            name: values.name?.trim() || so.name || by || null,
            signedBy: by ?? null,
            signedAt: new Date(),
          }
        : { signed: false, signedBy: null, signedAt: null },
    });
    await tx.pdiEvent.create({
      data: {
        pdiId: id,
        message: `${SIGNOFF_ROLE_LABELS[values.role]} ${
          values.signed ? "signed off" : "revoked sign-off"
        }`,
        byUser: by ?? null,
      },
    });
    await refreshPdi(tx, id, by);
  });
  return { ok: true };
}

export async function addPdiPhoto(
  id: string,
  values: { url: string; caption?: string },
  by?: string | null,
) {
  const pdi = await prisma.pdi.findUnique({ where: { id }, select: { id: true } });
  if (!pdi) throw new Error("PDI not found");
  const photo = await prisma.pdiPhoto.create({
    data: { pdiId: id, url: values.url, caption: values.caption?.trim() || null },
  });
  await prisma.pdiEvent.create({
    data: { pdiId: id, message: "Photo added to documentation", byUser: by ?? null },
  });
  return { id: photo.id };
}

export async function removePdiPhoto(photoId: string) {
  await prisma.pdiPhoto.delete({ where: { id: photoId } });
  return { ok: true };
}

export async function addPdiDefect(
  id: string,
  values: DefectValues,
  by?: string | null,
) {
  const pdi = await prisma.pdi.findUnique({ where: { id }, select: { id: true } });
  if (!pdi) throw new Error("PDI not found");
  const d = await prisma.pdiDefect.create({
    data: {
      pdiId: id,
      title: values.title.trim(),
      description: values.description?.trim() || null,
      severity: values.severity ?? "MEDIUM",
      assignee: values.assignee?.trim() || null,
    },
  });
  await prisma.pdiEvent.create({
    data: { pdiId: id, message: `Defect logged: ${values.title}`, byUser: by ?? null },
  });
  return { id: d.id };
}

export async function updatePdiDefect(
  defectId: string,
  values: UpdateDefectValues,
  by?: string | null,
) {
  const d = await prisma.pdiDefect.findUnique({ where: { id: defectId } });
  if (!d) throw new Error("Defect not found");
  await prisma.pdiDefect.update({
    where: { id: defectId },
    data: {
      status: values.status,
      resolvedAt: values.status === "RESOLVED" ? new Date() : null,
    },
  });
  await prisma.pdiEvent.create({
    data: {
      pdiId: d.pdiId,
      message: `Defect "${d.title}" → ${values.status}`,
      byUser: by ?? null,
    },
  });
  return { ok: true };
}

export async function removePdiDefect(defectId: string) {
  await prisma.pdiDefect.delete({ where: { id: defectId } });
  return { ok: true };
}

export async function cancelPdi(id: string, by?: string | null) {
  await prisma.$transaction(async (tx) => {
    await tx.pdi.update({ where: { id }, data: { status: "CANCELLED" } });
    await tx.pdiEvent.create({
      data: { pdiId: id, message: "PDI cancelled", byUser: by ?? null },
    });
  });
  return { ok: true };
}

export async function deletePdi(id: string) {
  await prisma.pdi.delete({ where: { id } });
  return { ok: true };
}
