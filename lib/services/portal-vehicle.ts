import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { notify } from "@/lib/services/notifications";
import {
  receiveVehicleAtDealer,
  deliverVehicle,
  dispatchVehicle,
} from "@/lib/services/vehicle-lifecycle";
import { allocateVehicleToChildDealer } from "@/lib/services/distributor-allocation";
import { vehicleIdentityComplete } from "@/lib/services/dealer-stock";
import { type PdiV2Values } from "@/modules/dms/vehicles/lifecycle-schema";

// Tenant boundary: a portal action may only touch a vehicle currently assigned
// to the caller's own dealer / distributor. Returns a label for messages.
async function assertOwned(dealerId: string, vehicleId: string) {
  const v = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { dealerId: true, vin: true, model: true, dealer: { select: { name: true } } },
  });
  if (!v || v.dealerId !== dealerId)
    throw new Error("That vehicle isn't assigned to you.");
  return { label: `${v.model} (${v.vin})`, dealerName: v.dealer?.name ?? "A dealer" };
}

// Notify the Seeka stock team of a dealer-side milestone (area broadcast).
async function notifyStock(title: string, message: string, vehicleId: string) {
  await notify({
    area: "stock",
    event: "DEALER_VEHICLE_MILESTONE",
    title,
    message,
    severity: "INFO",
    entityType: "Vehicle",
    entityId: vehicleId,
    href: `/dms/vehicles/${vehicleId}`,
  });
}

export async function portalReceiveVehicle(
  dealerId: string,
  vehicleId: string,
  note: string | undefined,
  by?: string | null,
) {
  const { label, dealerName } = await assertOwned(dealerId, vehicleId);
  await receiveVehicleAtDealer(vehicleId, note, by);
  await notifyStock(
    "Vehicle received",
    `${dealerName} confirmed receipt of ${label}.`,
    vehicleId,
  );
}

// Distributor sends an at-distributor unit to one of its dealers — allocate then
// dispatch in one step, so the dealer immediately sees it incoming (in transit).
export async function portalAllocateVehicleToDealer(
  distributorId: string,
  vehicleId: string,
  childDealerId: string,
  by?: string | null,
) {
  await assertOwned(distributorId, vehicleId);
  await allocateVehicleToChildDealer(
    { distributorId, vehicleId, dealerId: childDealerId },
    by,
  );
  // Advance straight to in-transit toward the dealer (child was notified above).
  await dispatchVehicle(vehicleId, undefined, by);
}

// One-shot categorised PDI from the portal — persists to the rich Pdi model
// (items with pass/fail/NA, photos, punch items + a technician sign-off) and
// advances the vehicle to PDI_DONE when every item passes (or is N/A).
// Nested create payloads for a PDI's children, from the submitted values.
function pdiChildren(values: PdiV2Values) {
  return {
    items: (values.items ?? []).map((i, idx) => ({
      category: i.category,
      label: i.label,
      status: i.status,
      note: i.note?.trim() || null,
      // Items arrive already grouped by category in template order.
      sortOrder: idx,
    })),
    photos: (values.photos ?? []).map((url) => ({ url })),
    defects: (values.defects ?? []).map((d) => ({
      title: d.title.trim(),
      description: d.description?.trim() || null,
      severity: d.severity,
    })),
  };
}

// Guard + fetch for any dealer PDI write: the unit must be at the caller's
// showroom. Returns the vehicle + the in-progress draft (if one exists).
async function pdiContext(dealerId: string, vehicleId: string) {
  const { label } = await assertOwned(dealerId, vehicleId);
  const veh = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { status: true, vin: true, dealerId: true },
  });
  if (veh?.status !== "AT_DEALER")
    throw new Error(`Can't run PDI — the vehicle must be at your showroom (it's "${veh?.status}").`);
  const draft = await prisma.pdi.findFirst({
    where: { vehicleId, status: "IN_PROGRESS" },
    select: { id: true, name: true },
  });
  return { label, veh, draft };
}

async function nextPdiName(tx: Prisma.TransactionClient) {
  const year = new Date().getFullYear();
  const count = await tx.pdi.count({ where: { name: { startsWith: `PDI-${year}-` } } });
  return `PDI-${year}-${String(count + 1).padStart(5, "0")}`;
}

// Save progress WITHOUT finalising — the PDI is long, so the dealer can stop and
// resume later. Upserts a single IN_PROGRESS draft per vehicle; the vehicle does
// NOT advance. Returns the draft id.
export async function portalSavePdiDraft(
  dealerId: string,
  vehicleId: string,
  values: PdiV2Values,
  by?: string | null,
): Promise<{ pdiId: string }> {
  const { draft } = await pdiContext(dealerId, vehicleId);
  const children = pdiChildren(values);

  const pdiId = await prisma.$transaction(async (tx) => {
    if (draft) {
      // Replace the draft's lines in place (keeps its name/number).
      await tx.pdiItem.deleteMany({ where: { pdiId: draft.id } });
      await tx.pdiPhoto.deleteMany({ where: { pdiId: draft.id } });
      await tx.pdiDefect.deleteMany({ where: { pdiId: draft.id } });
      await tx.pdi.update({
        where: { id: draft.id },
        data: {
          status: "IN_PROGRESS",
          inspector: values.inspector?.trim() || by || null,
          odometer: values.odometer ?? null,
          remarks: values.remarks?.trim() || null,
          startedAt: new Date(),
          items: { create: children.items },
          photos: { create: children.photos },
          defects: { create: children.defects },
        },
      });
      return draft.id;
    }
    const name = await nextPdiName(tx);
    const pdi = await tx.pdi.create({
      data: {
        name,
        vehicleId,
        status: "IN_PROGRESS",
        inspector: values.inspector?.trim() || by || null,
        odometer: values.odometer ?? null,
        remarks: values.remarks?.trim() || null,
        startedAt: new Date(),
        items: { create: children.items },
        photos: { create: children.photos },
        defects: { create: children.defects },
      },
      select: { id: true },
    });
    return pdi.id;
  });
  return { pdiId };
}

// Finalise the PDI: SIGNED_OFF on a clean pass (advances to PDI_DONE), FAILED
// otherwise (stays AT_DEALER for re-work). Reuses the in-progress draft if the
// dealer saved one, so no stray draft is left behind.
export async function portalRunPdi(
  dealerId: string,
  vehicleId: string,
  values: PdiV2Values,
  by?: string | null,
): Promise<{ result: "PASS" | "FAIL"; pdiId: string }> {
  const { label, veh, draft } = await pdiContext(dealerId, vehicleId);

  const items = values.items ?? [];
  if (items.length === 0) throw new Error("Add at least one checklist item.");
  const failed = items.some((i) => i.status === "FAIL");
  const result: "PASS" | "FAIL" = failed ? "FAIL" : "PASS";
  const children = pdiChildren(values);

  const pdiId = await prisma.$transaction(async (tx) => {
    const name = draft?.name ?? (await nextPdiName(tx));
    if (draft) {
      await tx.pdiItem.deleteMany({ where: { pdiId: draft.id } });
      await tx.pdiPhoto.deleteMany({ where: { pdiId: draft.id } });
      await tx.pdiDefect.deleteMany({ where: { pdiId: draft.id } });
      await tx.pdiSignoff.deleteMany({ where: { pdiId: draft.id } });
    }
    const status: "SIGNED_OFF" | "FAILED" = result === "PASS" ? "SIGNED_OFF" : "FAILED";
    const data = {
      name,
      vehicleId,
      status,
      inspector: values.inspector?.trim() || by || null,
      odometer: values.odometer ?? null,
      remarks: values.remarks?.trim() || null,
      startedAt: new Date(),
      completedAt: new Date(),
      items: { create: children.items },
      photos: { create: children.photos },
      defects: { create: children.defects },
      // One-shot dealer PDI — the inspector is the sole sign-off.
      signoffs: {
        create: {
          role: "TECHNICIAN" as const,
          name: values.inspector?.trim() || by || null,
          signed: true,
          signedBy: by ?? null,
          signedAt: new Date(),
        },
      },
      events: {
        create: {
          message: `PDI ${result === "PASS" ? "passed" : "failed"} for ${veh.vin}`,
          byUser: by ?? null,
        },
      },
    };
    const pdi = draft
      ? await tx.pdi.update({ where: { id: draft.id }, data, select: { id: true } })
      : await tx.pdi.create({ data, select: { id: true } });

    // Advance the vehicle on a pass; a fail keeps it at the dealer for re-work.
    if (result === "PASS") {
      await tx.vehicle.update({ where: { id: vehicleId }, data: { status: "PDI_DONE" } });
      await tx.vehicleEvent.create({
        data: { vehicleId, stage: "PDI_DONE", note: `PDI ${name} passed`, dealerId: veh.dealerId, byUser: by ?? null },
      });
    } else {
      await tx.vehicleEvent.create({
        data: { vehicleId, stage: "AT_DEALER", note: `PDI ${name} failed — re-inspection required`, dealerId: veh.dealerId, byUser: by ?? null },
      });
    }
    return pdi.id;
  });

  // Keep Seeka informed of the milestone.
  await notifyStock(
    result === "PASS" ? "PDI passed" : "PDI failed",
    `${label} ${result === "PASS" ? "passed its PDI" : "failed PDI — re-inspection needed"}.`,
    vehicleId,
  );

  return { result, pdiId };
}

// The saved in-progress draft for a vehicle, shaped for the dialog to resume
// from. Null when there's no draft.
export type PortalPdiDraft = {
  inspector: string;
  odometer: string;
  remarks: string;
  items: { category: string; label: string; status: "PASS" | "FAIL" | "NA"; note: string }[];
  photos: string[];
  defects: { title: string; description: string; severity: string }[];
};

export async function portalGetPdiDraft(
  dealerId: string,
  vehicleId: string,
): Promise<PortalPdiDraft | null> {
  const inScope = await prisma.vehicle.findFirst({
    where: { id: vehicleId, OR: [{ dealerId }, { dealer: { parentDistributorId: dealerId } }] },
    select: { id: true },
  });
  if (!inScope) return null;
  const pdi = await prisma.pdi.findFirst({
    where: { vehicleId, status: "IN_PROGRESS" },
    orderBy: { updatedAt: "desc" },
    select: {
      inspector: true,
      odometer: true,
      remarks: true,
      items: { orderBy: { sortOrder: "asc" }, select: { category: true, label: true, status: true, note: true } },
      defects: { select: { title: true, description: true, severity: true } },
      photos: { select: { url: true } },
    },
  });
  if (!pdi) return null;
  return {
    inspector: pdi.inspector ?? "",
    odometer: pdi.odometer != null ? String(pdi.odometer) : "",
    remarks: pdi.remarks ?? "",
    items: pdi.items.map((i) => ({
      category: i.category,
      label: i.label,
      status: (i.status === "FAIL" ? "FAIL" : i.status === "NA" ? "NA" : "PASS"),
      note: i.note ?? "",
    })),
    photos: pdi.photos.map((p) => p.url),
    defects: pdi.defects.map((d) => ({ title: d.title, description: d.description ?? "", severity: d.severity })),
  };
}

// The dealer fills in the unit-specific identity that staff don't enter at bulk
// creation: EV serials, battery SoH, chassis/key, colour and RTO/insurance.
// Model, price and the warranty plan stay as the catalog / Seeka set them.
export type PortalVehicleIdentityValues = {
  color?: string | null;
  chassisNo?: string | null;
  keyNo?: string | null;
  motorSerial?: string | null;
  controllerSerial?: string | null;
  inverterSerial?: string | null;
  batterySerial?: string | null;
  bmsSerial?: string | null;
  chargerSerial?: string | null;
  batterySoH?: number | null;
  registrationNo?: string | null;
  registrationStatus?: string | null;
  rtoOffice?: string | null;
  registeredAt?: string | null;
  insurer?: string | null;
  insurancePolicyNo?: string | null;
  insuranceValidTill?: string | null;
};

export async function portalUpdateVehicleIdentity(
  dealerId: string,
  vehicleId: string,
  values: PortalVehicleIdentityValues,
  by?: string | null,
) {
  // Only the holder dealer may edit — assertOwned throws otherwise (a distributor
  // tracking a child's unit can't, since it isn't the assigned holder).
  const { label } = await assertOwned(dealerId, vehicleId);
  const veh = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { status: true, dealerId: true },
  });
  const s = (x?: string | null) => (x?.trim() ? x.trim() : null);

  await prisma.vehicle.update({
    where: { id: vehicleId },
    data: {
      color: s(values.color),
      chassisNo: s(values.chassisNo),
      keyNo: s(values.keyNo),
      motorSerial: s(values.motorSerial),
      controllerSerial: s(values.controllerSerial),
      inverterSerial: s(values.inverterSerial),
      batterySerial: s(values.batterySerial),
      bmsSerial: s(values.bmsSerial),
      chargerSerial: s(values.chargerSerial),
      batterySoH: values.batterySoH ?? null,
      registrationNo: s(values.registrationNo),
      ...(values.registrationStatus
        ? { registrationStatus: values.registrationStatus as never }
        : {}),
      rtoOffice: s(values.rtoOffice),
      registeredAt: values.registeredAt ? new Date(values.registeredAt) : null,
      insurer: s(values.insurer),
      insurancePolicyNo: s(values.insurancePolicyNo),
      insuranceValidTill: values.insuranceValidTill ? new Date(values.insuranceValidTill) : null,
    },
  });

  await prisma.vehicleEvent.create({
    data: {
      vehicleId,
      stage: (veh?.status ?? "AT_DEALER") as never,
      note: "Unit details updated",
      dealerId: veh?.dealerId ?? dealerId,
      byUser: by ?? null,
    },
  });
  await notifyStock("Vehicle details updated", `${label} — unit details updated by the dealer.`, vehicleId);
}

// Holder uploads/keeps the unit's documents (invoice, RC, insurance…).
export async function portalSetVehicleDocuments(
  dealerId: string,
  vehicleId: string,
  documents: string[],
) {
  await assertOwned(dealerId, vehicleId);
  await prisma.vehicle.update({ where: { id: vehicleId }, data: { documents } });
}

export async function portalDeliverVehicle(
  dealerId: string,
  vehicleId: string,
  values: { customerId?: string | null; customerName: string },
  by?: string | null,
) {
  const { label, dealerName } = await assertOwned(dealerId, vehicleId);
  // Can't sell a unit whose identity the dealer hasn't completed (serials,
  // battery health, chassis, colour) — enforce it server-side.
  const idn = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { color: true, chassisNo: true, motorSerial: true, batterySerial: true, batterySoH: true },
  });
  if (!idn || !vehicleIdentityComplete(idn))
    throw new Error(
      "Complete the vehicle details (serials, battery health, chassis & colour) before delivering it.",
    );
  // Accessories are fitted before the vehicle ships, and the warranty plan is
  // locked in by Seeka at allocation — so the dealer only records the buyer.
  // Both carry over: accessories from what's on the unit, the plan from the
  // vehicle (deliverVehicle keeps it when warrantyPlanId is omitted).
  const fitted = await prisma.vehicleAccessory.findMany({
    where: { vehicleId },
    select: { itemId: true, qty: true, rate: true },
  });
  await deliverVehicle(
    vehicleId,
    {
      customerId: values.customerId ?? null,
      customerName: values.customerName,
      accessories: fitted.map((a) => ({ itemId: a.itemId, qty: a.qty, rate: Number(a.rate) })),
    },
    by,
  );
  await notifyStock(
    "Vehicle delivered",
    `${dealerName} delivered ${label} to ${values.customerName}.`,
    vehicleId,
  );
}


// ── Full PDI view for the portal's read-only PDI dashboard ────────────────────
// Returns the latest inspection — the in-progress draft if one is open, else the
// finalised PDI — so the dashboard shows the same structure in both states.
export type PortalPdiView = {
  code: string;
  status: string; // IN_PROGRESS | SIGNED_OFF | FAILED | PASSED
  inProgress: boolean;
  result: "PASS" | "FAIL" | null; // null while still in progress
  inspector: string | null;
  odometer: number | null;
  remarks: string | null;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  categories: { category: string; items: { label: string; status: string; note: string | null }[] }[];
  photos: string[];
  defects: { title: string; description: string | null; severity: string; status: string }[];
  signoffs: { role: string; name: string | null; signed: boolean; signedAt: string | null }[];
  activity: { id: string; message: string; byUser: string | null; at: string }[];
};

export async function portalGetVehiclePdi(
  dealerId: string,
  vehicleId: string,
): Promise<PortalPdiView | null> {
  // Same network scope as the detail page: the dealer owns the unit, or it's a
  // distributor tracking one now at one of its dealers.
  const inScope = await prisma.vehicle.findFirst({
    where: {
      id: vehicleId,
      OR: [{ dealerId }, { dealer: { parentDistributorId: dealerId } }],
    },
    select: { id: true },
  });
  if (!inScope) return null;

  const pdi = await prisma.pdi.findFirst({
    // Draft or finalised (not a cancelled one). A vehicle has at most one live.
    where: { vehicleId, status: { not: "CANCELLED" } },
    orderBy: { createdAt: "desc" },
    select: {
      name: true,
      status: true,
      inspector: true,
      odometer: true,
      remarks: true,
      scheduledAt: true,
      startedAt: true,
      completedAt: true,
      items: {
        orderBy: { sortOrder: "asc" },
        select: { category: true, label: true, status: true, note: true },
      },
      defects: { select: { title: true, description: true, severity: true, status: true } },
      photos: { select: { url: true } },
      signoffs: { select: { role: true, name: true, signed: true, signedAt: true } },
      events: { orderBy: { at: "desc" }, select: { id: true, message: true, byUser: true, at: true } },
    },
  });
  if (!pdi) return null;

  // Group checklist items under their category, preserving sortOrder.
  const categories: { category: string; items: { label: string; status: string; note: string | null }[] }[] = [];
  for (const it of pdi.items) {
    let g = categories.find((c) => c.category === it.category);
    if (!g) {
      g = { category: it.category, items: [] };
      categories.push(g);
    }
    g.items.push({ label: it.label, status: it.status, note: it.note });
  }

  const inProgress = pdi.status === "IN_PROGRESS";
  return {
    code: pdi.name,
    status: pdi.status,
    inProgress,
    result: inProgress ? null : pdi.status === "FAILED" ? "FAIL" : "PASS",
    inspector: pdi.inspector,
    odometer: pdi.odometer,
    remarks: pdi.remarks,
    scheduledAt: pdi.scheduledAt ? pdi.scheduledAt.toISOString() : null,
    startedAt: pdi.startedAt ? pdi.startedAt.toISOString() : null,
    completedAt: pdi.completedAt ? pdi.completedAt.toISOString() : null,
    categories,
    photos: pdi.photos.map((p) => p.url),
    defects: pdi.defects.map((d) => ({
      title: d.title,
      description: d.description,
      severity: d.severity,
      status: d.status,
    })),
    signoffs: pdi.signoffs.map((s) => ({
      role: s.role,
      name: s.name,
      signed: s.signed,
      signedAt: s.signedAt ? s.signedAt.toISOString() : null,
    })),
    activity: pdi.events.map((e) => ({
      id: e.id,
      message: e.message,
      byUser: e.byUser,
      at: e.at.toISOString(),
    })),
  };
}
