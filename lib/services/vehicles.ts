import type { Prisma, VehicleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { postStockLedger } from "@/lib/stock-ledger";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import { warrantyExpiry } from "@/lib/services/warranty-eligibility";
import { COMPONENT_LABELS } from "@/modules/dms/warranties/schema";
import {
  VEHICLE_STATUSES,
  VEHICLE_STATUS_LABELS,
  emptyVehicle,
  type Vehicle,
  type VehicleAnalytics,
  type VehicleFormValues,
  type VehicleRelated,
} from "@/modules/dms/vehicles/schema";

const SORTABLE = ["vin", "model", "status", "batterySoH", "createdAt"] as const;

type Row = Prisma.VehicleGetPayload<{
  include: {
    dealer: { select: { name: true } };
    warrantyPlan: { select: { name: true } };
    item: { select: { itemName: true; rtoRequired: true } };
  };
}>;

const WITH_DEALER = {
  dealer: { select: { name: true } },
  warrantyPlan: { select: { name: true } },
  item: { select: { itemName: true, rtoRequired: true } },
} as const;

// Resolve core Warehouse names for a set of ids. The DMS module references the
// core by id only; it never imports core Warehouse models into its own types.
async function warehouseNames(
  ids: (string | null)[],
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  if (!unique.length) return new Map();
  const rows = await prisma.warehouse.findMany({
    where: { id: { in: unique } },
    select: { id: true, warehouseName: true },
  });
  return new Map(rows.map((r) => [r.id, r.warehouseName]));
}

function toItem(r: Row, wh: Map<string, string>): Vehicle {
  return {
    id: r.id,
    vin: r.vin,
    chassisNo: r.chassisNo,
    keyNo: r.keyNo,
    itemId: r.itemId,
    itemName: r.item?.itemName ?? null,
    model: r.model,
    variant: r.variant,
    color: r.color,
    motorSerial: r.motorSerial,
    controllerSerial: r.controllerSerial,
    inverterSerial: r.inverterSerial,
    batterySerial: r.batterySerial,
    bmsSerial: r.bmsSerial,
    chargerSerial: r.chargerSerial,
    batterySoH: r.batterySoH,
    status: r.status,
    mfgDate: r.mfgDate ? r.mfgDate.toISOString() : null,
    purchaseRate: Number(r.purchaseRate),
    sellingRate: Number(r.sellingRate),
    warehouseId: r.warehouseId,
    warehouse: r.warehouseId ? (wh.get(r.warehouseId) ?? null) : null,
    dealerId: r.dealerId,
    dealer: r.dealer?.name ?? null,
    allocationBatch: r.allocationBatch,
    imageUrl: r.imageUrl,
    registrationNo: r.registrationNo,
    registrationStatus: r.registrationStatus,
    rtoOffice: r.rtoOffice,
    registeredAt: r.registeredAt ? r.registeredAt.toISOString() : null,
    insurer: r.insurer,
    insurancePolicyNo: r.insurancePolicyNo,
    insuranceValidTill: r.insuranceValidTill ? r.insuranceValidTill.toISOString() : null,
    transporter: r.transporter,
    dispatchVehicleNo: r.dispatchVehicleNo,
    dispatchDocketNo: r.dispatchDocketNo,
    ewayBillNo: r.ewayBillNo,
    dispatchDate: r.dispatchDate ? r.dispatchDate.toISOString() : null,
    expectedArrival: r.expectedArrival ? r.expectedArrival.toISOString() : null,
    documents: r.documents ?? [],
    rtoRequired: r.item?.rtoRequired ?? true,
    warrantyPlanId: r.warrantyPlanId,
    warrantyPlanName: r.warrantyPlan?.name ?? null,
    remarks: r.remarks,
  };
}

function toData(v: VehicleFormValues) {
  const dealerId = v.dealerId || null;
  // Keep dealer assignment and lifecycle stage consistent: a vehicle with a
  // dealer is at least ALLOCATED; a plain IN_STOCK vehicle has no dealer. Only
  // the IN_STOCK↔ALLOCATED boundary is adjusted — later stages are left alone.
  let status = v.status as VehicleStatus;
  if (dealerId && status === "IN_STOCK") status = "ALLOCATED";
  else if (!dealerId && status === "ALLOCATED") status = "IN_STOCK";
  return {
    vin: v.vin.trim(),
    chassisNo: v.chassisNo?.trim() || null,
    keyNo: v.keyNo?.trim() || null,
    itemId: v.itemId || null,
    model: v.model.trim(),
    variant: v.variant?.trim() || null,
    color: v.color?.trim() || null,
    motorSerial: v.motorSerial?.trim() || null,
    controllerSerial: v.controllerSerial?.trim() || null,
    inverterSerial: v.inverterSerial?.trim() || null,
    batterySerial: v.batterySerial?.trim() || null,
    bmsSerial: v.bmsSerial?.trim() || null,
    chargerSerial: v.chargerSerial?.trim() || null,
    batterySoH: v.batterySoH ?? null,
    status,
    mfgDate: v.mfgDate ? new Date(v.mfgDate) : null,
    purchaseRate: v.purchaseRate,
    sellingRate: v.sellingRate,
    warehouseId: v.warehouseId || null,
    dealerId,
    imageUrl: v.imageUrl?.trim() || null,
    registrationNo: v.registrationNo?.trim() || null,
    registrationStatus: v.registrationStatus,
    rtoOffice: v.rtoOffice?.trim() || null,
    registeredAt: v.registeredAt ? new Date(v.registeredAt) : null,
    insurer: v.insurer?.trim() || null,
    insurancePolicyNo: v.insurancePolicyNo?.trim() || null,
    insuranceValidTill: v.insuranceValidTill ? new Date(v.insuranceValidTill) : null,
    remarks: v.remarks?.trim() || null,
  };
}

// A vehicle counts in its model item's stock while it is linked to an item,
// sits in a warehouse, and hasn't been delivered to a customer. This posts the
// +1 (into stock) / -1 (out on delivery) movements so the item's on-hand qty
// and value track vehicles automatically. Idempotent via Vehicle.stockPosted,
// so each unit posts in once and out once (legacy units never mis-decrement).
type StockState = {
  itemId: string | null;
  warehouseId: string | null;
  status: VehicleStatus;
  purchaseRate: number;
  stockPosted: boolean;
};

async function syncVehicleStock(
  tx: Prisma.TransactionClient,
  vehicleId: string,
  vin: string,
  before: StockState | null,
  after: StockState,
): Promise<boolean> {
  const onBooks = (s: StockState) =>
    !!s.itemId && !!s.warehouseId && s.status !== "DELIVERED";
  const wasPosted = before?.stockPosted ?? false;
  const shouldBeIn = onBooks(after);
  const voucher = { voucherType: "Vehicle", voucherNo: vin, postingAt: new Date() };

  // Leaving the books (delivered / unlinked): reverse the earlier +1.
  if (wasPosted && (!shouldBeIn || before!.itemId !== after.itemId || before!.warehouseId !== after.warehouseId)) {
    if (before?.itemId && before?.warehouseId) {
      await postStockLedger(tx, {
        itemId: before.itemId,
        warehouseId: before.warehouseId,
        actualQty: -1,
        allowNegative: true,
        ...voucher,
      });
    }
  }
  // Entering the books (received / linked): post +1 at the unit's cost.
  const needsIn = shouldBeIn && (!wasPosted || before!.itemId !== after.itemId || before!.warehouseId !== after.warehouseId);
  if (needsIn) {
    await postStockLedger(tx, {
      itemId: after.itemId!,
      warehouseId: after.warehouseId!,
      actualQty: 1,
      incomingRate: after.purchaseRate,
      ...voucher,
    });
  }

  const nowPosted = shouldBeIn;
  if (nowPosted !== wasPosted) {
    await tx.vehicle.update({ where: { id: vehicleId }, data: { stockPosted: nowPosted } });
  }
  return nowPosted;
}

export async function listVehicles(
  p: ListParams,
  filters: { status?: string; dealerId?: string; itemId?: string; batch?: string },
): Promise<ListResponse<Vehicle>> {
  const where: Prisma.VehicleWhereInput = {};
  if (filters.status && filters.status !== "all") {
    where.status = filters.status as VehicleStatus;
  }
  if (filters.dealerId) {
    where.dealerId = filters.dealerId;
  }
  if (filters.itemId) {
    where.itemId = filters.itemId;
  }
  if (filters.batch) {
    where.allocationBatch = filters.batch;
  }
  if (p.search) {
    where.OR = [
      { vin: { contains: p.search, mode: "insensitive" } },
      { model: { contains: p.search, mode: "insensitive" } },
      { batterySerial: { contains: p.search, mode: "insensitive" } },
      { motorSerial: { contains: p.search, mode: "insensitive" } },
    ];
  }
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });

  const [rows, total] = await Promise.all([
    prisma.vehicle.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: WITH_DEALER,
    }),
    prisma.vehicle.count({ where }),
  ]);

  const wh = await warehouseNames(rows.map((r) => r.warehouseId));
  return {
    rows: rows.map((r) => toItem(r, wh)),
    total,
    page: p.page,
    limit: p.limit,
  };
}

export async function vehicleOptions() {
  return prisma.vehicle.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, vin: true, model: true },
    take: 500,
  });
}

// Vehicles that can actually receive a warranty registration. A warranty is for
// a sold finished vehicle (a VIN unit) — never a stock item or spare part — and
// it starts at delivery, so only show units that have reached the customer-facing
// stage and don't already carry an ACTIVE registration.
const WARRANTY_ELIGIBLE_STATUSES = [
  "AT_DEALER",
  "PDI_DONE",
  "DELIVERED",
  "IN_SERVICE",
] as const;

export async function warrantyEligibleVehicleOptions() {
  const rows = await prisma.vehicle.findMany({
    where: {
      status: { in: WARRANTY_ELIGIBLE_STATUSES as unknown as VehicleStatus[] },
      // No existing active warranty registration — avoid double-covering a unit.
      warrantyRegs: { none: { status: "ACTIVE" } },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, vin: true, model: true, status: true, customerName: true },
    take: 500,
  });
  return rows.map((r) => ({
    id: r.id,
    vin: r.vin,
    model: r.model,
    status: r.status,
    customerName: r.customerName,
  }));
}

// Vehicles that CURRENTLY carry warranty coverage — i.e. sold units with an
// active registration. This is the right set for an eligibility check (you
// check a warranty that exists), as opposed to warrantyEligibleVehicleOptions
// which lists units still waiting to be registered.
export async function warrantyCoveredVehicleOptions() {
  const rows = await prisma.vehicle.findMany({
    where: { warrantyRegs: { some: { status: "ACTIVE" } } },
    orderBy: { deliveredAt: "desc" },
    select: { id: true, vin: true, model: true, status: true, customerName: true },
    take: 500,
  });
  return rows.map((r) => ({
    id: r.id,
    vin: r.vin,
    model: r.model,
    status: r.status,
    customerName: r.customerName,
  }));
}

// Free-form key/value specs — keep only rows with a label, in entry order.
function specCreate(v: VehicleFormValues) {
  return v.specifications
    .filter((s) => s.label.trim())
    .map((s, i) => ({
      label: s.label.trim(),
      value: s.value.trim(),
      sortOrder: i,
    }));
}

export async function getVehicleById(id: string): Promise<Vehicle | null> {
  const r = await prisma.vehicle.findUnique({
    where: { id },
    include: {
      ...WITH_DEALER,
      specifications: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!r) return null;
  const wh = await warehouseNames([r.warehouseId]);
  const [regCount, coverCount] = await Promise.all([
    prisma.warrantyRegistration.count({ where: { vehicleId: id, status: "ACTIVE" } }),
    prisma.warranty.count({ where: { vehicleId: id, status: "ACTIVE" } }),
  ]);
  return {
    ...toItem(r, wh),
    warrantyRegistered: regCount > 0,
    warrantyCovered: coverCount > 0,
    specifications: r.specifications.map((s) => ({
      label: s.label,
      value: s.value,
    })),
  };
}

// Stages at which registering a unit draws it from the finished-good pool.
// A unit created directly downstream (register an already-shipped/sold unit) is
// a historical back-fill and does NOT consume current stock.
const CONSUME_STAGES = new Set<VehicleStatus>(["IN_STOCK", "ALLOCATED"]);

// On-hand quantity of a finished good (optionally at one warehouse).
async function finishedGoodOnHand(
  tx: Prisma.TransactionClient,
  itemId: string,
  warehouseId?: string | null,
): Promise<number> {
  const agg = await tx.bin.aggregate({
    _sum: { actualQty: true },
    where: warehouseId ? { itemId, warehouseId } : { itemId },
  });
  return Number(agg._sum.actualQty ?? 0);
}

// Resolve the store a unit is drawn from: its own warehouse, else the item's
// home warehouse.
async function resolveSourceWarehouse(
  tx: Prisma.TransactionClient,
  itemId: string,
  warehouseId: string | null,
): Promise<string | null> {
  if (warehouseId) return warehouseId;
  const it = await tx.item.findUnique({
    where: { id: itemId },
    select: { defaultWarehouseId: true },
  });
  return it?.defaultWarehouseId ?? null;
}

export async function createVehicle(
  values: VehicleFormValues,
): Promise<Vehicle> {
  const vin = values.vin.trim();
  const dupe = await prisma.vehicle.findUnique({ where: { vin } });
  if (dupe) throw new Error(`A vehicle with VIN "${vin}" already exists`);
  const data = toData(values);
  const consumes = !!data.itemId && CONSUME_STAGES.has(data.status);
  const r = await prisma.$transaction(async (tx) => {
    // A new unit at a stocked stage is drawn from the finished-good pool:
    // require stock (cap) and consume one, so vehicles can never exceed what
    // was actually produced.
    let srcWh: string | null = data.warehouseId;
    if (consumes) {
      srcWh = await resolveSourceWarehouse(tx, data.itemId!, data.warehouseId);
      if (!srcWh)
        throw new Error(
          `Set a home/source warehouse on "${data.model}" before registering units from it.`,
        );
      const onHand = await finishedGoodOnHand(tx, data.itemId!, srcWh);
      if (onHand < 1)
        throw new Error(
          `No finished-good stock of "${data.model}" in its store — build more via a Work Order first (on hand: ${onHand}).`,
        );
    }
    const created = await tx.vehicle.create({
      data: { ...data, warehouseId: consumes ? srcWh : data.warehouseId, specifications: { create: specCreate(values) } },
      include: WITH_DEALER,
    });
    if (consumes) {
      await postStockLedger(tx, {
        itemId: data.itemId!,
        warehouseId: srcWh!,
        actualQty: -1,
        voucherType: "Vehicle",
        voucherNo: created.vin,
        postingAt: new Date(),
      });
      await tx.vehicle.update({ where: { id: created.id }, data: { stockPosted: true } });
      created.stockPosted = true;
    }
    return created;
  });
  const wh = await warehouseNames([r.warehouseId]);
  return toItem(r, wh);
}

// Bulk-register finished-good units. Staff picks one or more models + a qty;
// each unit gets an auto VIN and only the catalog details (model, rates, home
// warehouse) — the dealer fills in the unit-specific identity (serials, battery
// SoH, RTO) later. Returns the created unit ids so the caller can allocate them.
export async function bulkCreateVehicles(
  input: {
    // Warranty plan is per line (per model) — different models can differ.
    lines: { itemId: string; qty: number; color?: string | null; warrantyPlanId?: string | null }[];
  },
  _by?: string | null,
): Promise<{ created: number; units: { id: string; vin: string; model: string }[] }> {
  const lines = input.lines.filter((l) => l.itemId && Math.floor(Number(l.qty)) > 0);
  if (lines.length === 0) throw new Error("Add at least one model with a quantity.");

  const ids = [...new Set(lines.map((l) => l.itemId))];
  const items = await prisma.item.findMany({
    where: { id: { in: ids } },
    select: { id: true, itemName: true, valuationRate: true, salesRate: true, defaultWarehouseId: true },
  });
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const l of lines)
    if (!byId.has(l.itemId)) throw new Error("Pick a valid finished good for every line.");

  // Cap: you can't register more units than were produced. Sum requested qty
  // per model and verify against its on-hand finished-good stock up front, so a
  // short line fails before any unit is created.
  const reqByItem = new Map<string, number>();
  for (const l of lines)
    reqByItem.set(l.itemId, (reqByItem.get(l.itemId) ?? 0) + Math.floor(Number(l.qty)));
  for (const [itemId, want] of reqByItem) {
    const it = byId.get(itemId)!;
    const wh = it.defaultWarehouseId;
    const onHand = wh ? await finishedGoodOnHand(prisma as unknown as Prisma.TransactionClient, itemId, wh) : 0;
    if (want > onHand)
      throw new Error(
        `Only ${onHand} unit(s) of "${it.itemName}" are in stock, but ${want} requested — build more via a Work Order first.`,
      );
  }

  const yy = String(new Date().getFullYear()).slice(-2);
  let seq = await prisma.vehicle.count();
  const units: { id: string; vin: string; model: string }[] = [];

  for (const l of lines) {
    const it = byId.get(l.itemId)!;
    const qty = Math.floor(Number(l.qty));
    for (let k = 0; k < qty; k++) {
      // Next free sequential VIN (skip any that already exist).
      let vin = "";
      for (;;) {
        seq++;
        vin = `MD9EV${yy}A${String(seq).padStart(5, "0")}`;
        const taken = await prisma.vehicle.findUnique({ where: { vin }, select: { id: true } });
        if (!taken) break;
      }
      const v = await createVehicle({
        ...emptyVehicle,
        vin,
        itemId: it.id,
        model: it.itemName,
        color: l.color?.trim() || "",
        purchaseRate: Number(it.valuationRate) || 0,
        sellingRate: Number(it.salesRate) || 0,
        warehouseId: it.defaultWarehouseId ?? "",
        status: "IN_STOCK",
      });
      // Attach this line's warranty plan up front (the delivery auto-register +
      // the dispatch guard both read it). createVehicle's form shape doesn't
      // carry it, so set it directly.
      if (l.warrantyPlanId)
        await prisma.vehicle.update({
          where: { id: v.id },
          data: { warrantyPlanId: l.warrantyPlanId },
        });
      units.push({ id: v.id, vin, model: it.itemName });
    }
  }
  return { created: units.length, units };
}

export async function updateVehicle(
  id: string,
  values: VehicleFormValues,
): Promise<Vehicle> {
  const existing = await prisma.vehicle.findUnique({ where: { id } });
  if (!existing) throw new Error("Vehicle not found");
  const vin = values.vin.trim();
  if (vin !== existing.vin) {
    const dupe = await prisma.vehicle.findUnique({ where: { vin } });
    if (dupe) throw new Error(`A vehicle with VIN "${vin}" already exists`);
  }
  const data = toData(values);
  const r = await prisma.$transaction(async (tx) => {
    await tx.vehicleSpecification.deleteMany({ where: { vehicleId: id } });
    const updated = await tx.vehicle.update({
      where: { id },
      data: { ...data, specifications: { create: specCreate(values) } },
      include: WITH_DEALER,
    });
    // Editing a unit's details never moves finished-good stock — the unit was
    // consumed once at registration (and restored only on delete).
    return updated;
  });
  const wh = await warehouseNames([r.warehouseId]);
  return toItem(r, wh);
}

// A vehicle's full DMS history across modules — service, warranty, subsidy.
export async function getVehicleRelated(id: string): Promise<VehicleRelated> {
  const [jobCards, warranties, subsidyClaims, veh] = await Promise.all([
    prisma.jobCard.findMany({
      where: { vehicleId: id },
      orderBy: { serviceDate: "desc" },
      take: 20,
      select: { id: true, name: true, status: true, serviceDate: true, total: true },
    }),
    prisma.warranty.findMany({
      where: { vehicleId: id },
      orderBy: { startDate: "desc" },
      select: {
        id: true,
        component: true,
        status: true,
        startDate: true,
        months: true,
      },
    }),
    prisma.subsidyClaim.findMany({
      where: { vehicleId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { scheme: { select: { code: true } } },
    }),
    prisma.vehicle.findUnique({ where: { id }, select: { warrantyPlanId: true } }),
  ]);

  // Before delivery there's no registration yet — if a plan is attached, show its
  // intended coverage so the vehicle doesn't read as "no warranty".
  const plannedCoverages =
    warranties.length === 0 && veh?.warrantyPlanId
      ? (
          await prisma.warrantyPlanCoverage.findMany({
            where: { planId: veh.warrantyPlanId },
            orderBy: { component: "asc" },
            select: { component: true, months: true, kmLimit: true },
          })
        ).map((c) => ({
          component: COMPONENT_LABELS[c.component],
          months: c.months,
          kmLimit: c.kmLimit,
        }))
      : [];

  const now = new Date();
  return {
    jobCards: jobCards.map((j) => ({
      id: j.id,
      name: j.name,
      status: j.status,
      serviceDate: j.serviceDate.toISOString(),
      total: Number(j.total),
    })),
    warranties: warranties.map((w) => {
      const exp = warrantyExpiry(w.startDate, w.months);
      return {
        id: w.id,
        component: COMPONENT_LABELS[w.component],
        status: w.status,
        expiryDate: exp.toISOString(),
        active: w.status === "ACTIVE" && now <= exp,
      };
    }),
    plannedCoverages,
    subsidyClaims: subsidyClaims.map((s) => ({
      id: s.id,
      name: s.name,
      scheme: s.scheme.code,
      status: s.status,
      claimAmount: Number(s.claimAmount),
    })),
  };
}

// Next consignment / allocation-batch reference, e.g. BATCH-2026-0007.
export async function nextAllocationBatch(): Promise<string> {
  const year = new Date().getFullYear();
  const existing = await prisma.vehicle.findMany({
    where: { allocationBatch: { not: null } },
    distinct: ["allocationBatch"],
    select: { allocationBatch: true },
  });
  return `BATCH-${year}-${String(existing.length + 1).padStart(4, "0")}`;
}

// Replace the vehicle's uploaded document list (URLs from the uploader).
export async function setVehicleDocuments(id: string, documents: string[]): Promise<void> {
  await prisma.vehicle.update({ where: { id }, data: { documents } });
}

export type PackingSlipData = {
  vin: string;
  model: string;
  variant: string | null;
  color: string | null;
  chassisNo: string | null;
  motorSerial: string | null;
  batterySerial: string | null;
  dispatchedAt: string | null;
  expectedArrival: string | null;
  transporter: string | null;
  dispatchVehicleNo: string | null;
  dispatchDocketNo: string | null;
  ewayBillNo: string | null;
  dealer: { name: string; code: string; gstin: string | null; address: string[] } | null;
  accessories: { name: string; qty: number }[];
};

// Data for a vehicle's packing slip / dispatch challan — the document that
// travels with the unit to the dealer. Rendered as a printable page.
export async function getVehiclePackingSlip(id: string): Promise<PackingSlipData | null> {
  const v = await prisma.vehicle.findUnique({
    where: { id },
    select: {
      vin: true,
      model: true,
      variant: true,
      color: true,
      chassisNo: true,
      motorSerial: true,
      batterySerial: true,
      transporter: true,
      dispatchVehicleNo: true,
      dispatchDocketNo: true,
      ewayBillNo: true,
      dispatchDate: true,
      expectedArrival: true,
      dealer: {
        select: {
          name: true,
          code: true,
          gstin: true,
          addressLine1: true,
          addressLine2: true,
          city: true,
          state: true,
          postalCode: true,
        },
      },
    },
  });
  if (!v) return null;

  const accs = await prisma.vehicleAccessory.findMany({
    where: { vehicleId: id },
    select: { itemId: true, qty: true },
  });
  const items = accs.length
    ? await prisma.item.findMany({
        where: { id: { in: accs.map((a) => a.itemId) } },
        select: { id: true, itemName: true },
      })
    : [];
  const nameOf = new Map(items.map((i) => [i.id, i.itemName]));

  const d = v.dealer;
  const address = d
    ? ([
        d.addressLine1,
        d.addressLine2,
        [d.city, d.state, d.postalCode].filter(Boolean).join(", "),
      ]
        .map((x) => x?.trim())
        .filter(Boolean) as string[])
    : [];

  return {
    vin: v.vin,
    model: v.model,
    variant: v.variant,
    color: v.color,
    chassisNo: v.chassisNo,
    motorSerial: v.motorSerial,
    batterySerial: v.batterySerial,
    dispatchedAt: v.dispatchDate ? v.dispatchDate.toISOString() : null,
    expectedArrival: v.expectedArrival ? v.expectedArrival.toISOString() : null,
    transporter: v.transporter,
    dispatchVehicleNo: v.dispatchVehicleNo,
    dispatchDocketNo: v.dispatchDocketNo,
    ewayBillNo: v.ewayBillNo,
    dealer: d ? { name: d.name, code: d.code, gstin: d.gstin, address } : null,
    accessories: accs.map((a) => ({ name: nameOf.get(a.itemId) ?? "Accessory", qty: a.qty })),
  };
}

export async function deleteVehicle(id: string): Promise<void> {
  const [jobs, warranties, subsidies, recalls] = await Promise.all([
    prisma.jobCard.count({ where: { vehicleId: id } }),
    prisma.warranty.count({ where: { vehicleId: id } }),
    prisma.subsidyClaim.count({ where: { vehicleId: id } }),
    prisma.recallItem.count({ where: { vehicleId: id } }),
  ]);
  if (jobs + warranties + subsidies + recalls > 0)
    throw new Error(
      "Can't delete — this vehicle has job cards, warranties, subsidy claims or recall records. Reassign or remove them first.",
    );
  const v = await prisma.vehicle.findUnique({
    where: { id },
    select: { vin: true, itemId: true, warehouseId: true, stockPosted: true, purchaseRate: true },
  });
  await prisma.$transaction(async (tx) => {
    // If this unit had consumed a finished good at registration, return it to
    // stock so the produced pool stays balanced.
    if (v?.stockPosted && v.itemId && v.warehouseId) {
      await postStockLedger(tx, {
        itemId: v.itemId,
        warehouseId: v.warehouseId,
        actualQty: 1,
        incomingRate: Number(v.purchaseRate),
        allowNegative: true,
        voucherType: "Vehicle",
        voucherNo: v.vin,
        postingAt: new Date(),
      });
    }
    await tx.vehicle.delete({ where: { id } });
  });
}

// Six-month delivery trend: counts of vehicles delivered per calendar month.
function deliveriesByMonth(
  rows: { deliveredAt: Date | null }[],
): { name: string; value: number }[] {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return {
      key: `${d.getFullYear()}-${d.getMonth()}`,
      name: d.toLocaleString("en-US", { month: "short" }),
    };
  });
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (!r.deliveredAt) continue;
    const d = r.deliveredAt;
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return months.map((m) => ({ name: m.name, value: counts.get(m.key) ?? 0 }));
}

// Management insights for the Vehicles list header.
export async function vehicleAnalytics(): Promise<VehicleAnalytics> {
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5, 1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const AGING_THRESHOLD = 60; // days a unit may sit before it's "aging"

  const [grouped, inv, del, soh, deliveredRows, events, inStockUnits, warehouses] =
    await Promise.all([
      prisma.vehicle.groupBy({ by: ["status"], _count: true }),
      prisma.vehicle.aggregate({
        _sum: { purchaseRate: true },
        where: { status: { not: "DELIVERED" } },
      }),
      prisma.vehicle.aggregate({
        _sum: { sellingRate: true },
        where: { status: "DELIVERED" },
      }),
      prisma.vehicle.aggregate({ _avg: { batterySoH: true } }),
      prisma.vehicle.findMany({
        where: { deliveredAt: { gte: sixMonthsAgo } },
        select: { deliveredAt: true },
      }),
      prisma.vehicleEvent.findMany({
        orderBy: { at: "desc" },
        take: 8,
        include: {
          vehicle: { select: { vin: true, model: true, imageUrl: true } },
        },
      }),
      // FIFO queue — in-stock units oldest first (createdAt ≈ received date).
      prisma.vehicle.findMany({
        where: { status: "IN_STOCK" },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          vin: true,
          model: true,
          variant: true,
          warehouseId: true,
          createdAt: true,
        },
      }),
      prisma.warehouse.findMany({ select: { id: true, warehouseName: true } }),
    ]);

  const now = Date.now();
  const ageDays = (d: Date) => Math.floor((now - d.getTime()) / 86_400_000);
  const whName = new Map(warehouses.map((w) => [w.id, w.warehouseName]));
  const ages = inStockUnits.map((v) => ageDays(v.createdAt));
  const oldestDays = ages.length ? Math.max(...ages) : 0;
  const avgAgeDays = ages.length
    ? Math.round(ages.reduce((s, a) => s + a, 0) / ages.length)
    : 0;
  const agingCount = ages.filter((a) => a > AGING_THRESHOLD).length;
  const fifoQueue = inStockUnits.slice(0, 8).map((v) => ({
    id: v.id,
    vin: v.vin,
    model: v.model,
    variant: v.variant,
    warehouse: v.warehouseId ? (whName.get(v.warehouseId) ?? null) : null,
    daysInStock: ageDays(v.createdAt),
  }));

  const countFor = (s: VehicleStatus) =>
    grouped.find((g) => g.status === s)?._count ?? 0;
  const total = grouped.reduce((n, g) => n + g._count, 0);
  const delivered = countFor("DELIVERED");
  const inStock = countFor("IN_STOCK");
  const pipelineStages: VehicleStatus[] = [
    "ALLOCATED",
    "IN_TRANSIT",
    "AT_DISTRIBUTOR",
    "AT_DEALER",
    "PDI_DONE",
  ];
  const inPipeline = pipelineStages.reduce((n, s) => n + countFor(s), 0);

  return {
    total,
    inStock,
    inPipeline,
    delivered,
    inventoryValue: Number(inv._sum.purchaseRate ?? 0),
    deliveredValue: Number(del._sum.sellingRate ?? 0),
    avgSoH: soh._avg.batterySoH != null ? Number(soh._avg.batterySoH) : null,
    byStage: VEHICLE_STATUSES.map((s) => ({
      name: VEHICLE_STATUS_LABELS[s],
      value: countFor(s),
    })),
    deliveriesByMonth: deliveriesByMonth(deliveredRows),
    recentActivity: events.map((e) => ({
      id: e.id,
      vehicleId: e.vehicleId,
      vin: e.vehicle.vin,
      model: e.vehicle.model,
      imageUrl: e.vehicle.imageUrl,
      stage: e.stage,
      note: e.note,
      byUser: e.byUser,
      at: e.at.toISOString(),
    })),
    oldestDays,
    avgAgeDays,
    agingThreshold: AGING_THRESHOLD,
    agingCount,
    fifoQueue,
  };
}
