import { prisma } from "@/lib/prisma";
import { notify } from "@/lib/services/notifications";
import {
  receiveVehicleAtDealer,
  deliverVehicle,
  dispatchVehicle,
} from "@/lib/services/vehicle-lifecycle";
import { allocateVehicleToChildDealer } from "@/lib/services/distributor-allocation";
import {
  PDI_CATEGORIES,
  type DeliverInput,
  type PdiV2Values,
} from "@/modules/dms/vehicles/lifecycle-schema";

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
export async function portalRunPdi(
  dealerId: string,
  vehicleId: string,
  values: PdiV2Values,
  by?: string | null,
): Promise<{ result: "PASS" | "FAIL"; pdiId: string }> {
  const { label } = await assertOwned(dealerId, vehicleId);
  // Must be at the dealer to run PDI.
  const veh = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { status: true, vin: true, dealerId: true },
  });
  if (veh?.status !== "AT_DEALER")
    throw new Error(`Can't run PDI — the vehicle must be at your showroom (it's "${veh?.status}").`);

  const items = values.items ?? [];
  if (items.length === 0) throw new Error("Add at least one checklist item.");
  const failed = items.some((i) => i.status === "FAIL");
  const result: "PASS" | "FAIL" = failed ? "FAIL" : "PASS";

  const catOrder = (c: string) => PDI_CATEGORIES.indexOf(c as (typeof PDI_CATEGORIES)[number]);

  const pdiId = await prisma.$transaction(async (tx) => {
    const year = new Date().getFullYear();
    const count = await tx.pdi.count({ where: { name: { startsWith: `PDI-${year}-` } } });
    const name = `PDI-${year}-${String(count + 1).padStart(5, "0")}`;

    const pdi = await tx.pdi.create({
      data: {
        name,
        vehicleId,
        status: result === "PASS" ? "SIGNED_OFF" : "FAILED",
        inspector: values.inspector?.trim() || by || null,
        odometer: values.odometer ?? null,
        remarks: values.remarks?.trim() || null,
        startedAt: new Date(),
        completedAt: new Date(),
        items: {
          create: items.map((i, idx) => ({
            category: i.category,
            label: i.label,
            status: i.status,
            note: i.note?.trim() || null,
            sortOrder: catOrder(i.category) * 100 + idx,
          })),
        },
        photos: {
          create: (values.photos ?? []).map((url) => ({ url })),
        },
        defects: {
          create: (values.defects ?? []).map((d) => ({
            title: d.title.trim(),
            description: d.description?.trim() || null,
            severity: d.severity,
          })),
        },
        // One-shot dealer PDI — the inspector is the sole sign-off.
        signoffs: {
          create: {
            role: "TECHNICIAN",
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
      },
      select: { id: true },
    });

    // Advance the vehicle on a pass; a fail keeps it at the dealer for re-work.
    if (result === "PASS") {
      await tx.vehicle.update({ where: { id: vehicleId }, data: { status: "PDI_DONE" } });
      await tx.vehicleEvent.create({
        data: {
          vehicleId,
          stage: "PDI_DONE",
          note: `PDI ${name} passed`,
          dealerId: veh.dealerId,
          byUser: by ?? null,
        },
      });
    } else {
      await tx.vehicleEvent.create({
        data: {
          vehicleId,
          stage: "AT_DEALER",
          note: `PDI ${name} failed — re-inspection required`,
          dealerId: veh.dealerId,
          byUser: by ?? null,
        },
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

export async function portalDeliverVehicle(
  dealerId: string,
  vehicleId: string,
  values: DeliverInput,
  by?: string | null,
) {
  const { label, dealerName } = await assertOwned(dealerId, vehicleId);
  await deliverVehicle(vehicleId, values, by);
  await notifyStock(
    "Vehicle delivered",
    `${dealerName} delivered ${label} to ${values.customerName}.`,
    vehicleId,
  );
}

// ── Options for the portal deliver dialog (scoped where it matters) ───────────
export type PortalDeliverOptions = {
  warrantyPlans: { id: string; name: string; code: string }[];
  customers: { id: string; customerName: string }[];
  accessories: { id: string; itemCode: string; itemName: string; valuationRate: number }[];
};

export async function portalDeliverOptions(
  dealerId: string,
): Promise<PortalDeliverOptions> {
  const [plans, customers, accessories] = await Promise.all([
    prisma.warrantyPlan.findMany({
      where: { active: true },
      orderBy: { code: "asc" },
      select: { id: true, name: true, code: true },
    }),
    // A dealer sees only its own customers.
    prisma.customer.findMany({
      where: { dealerId, disabled: false },
      orderBy: { customerName: "asc" },
      select: { id: true, customerName: true },
    }),
    prisma.item.findMany({
      where: { canBeAccessory: true },
      orderBy: { itemCode: "asc" },
      select: { id: true, itemCode: true, itemName: true, valuationRate: true },
    }),
  ]);
  return {
    warrantyPlans: plans,
    customers,
    accessories: accessories.map((a) => ({
      id: a.id,
      itemCode: a.itemCode,
      itemName: a.itemName,
      valuationRate: Number(a.valuationRate),
    })),
  };
}
