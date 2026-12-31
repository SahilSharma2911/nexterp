import type { VehicleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { listDealerReturns } from "./dealer-returns";
import { ALLOCATION_PURPOSE_LABELS } from "@/features/allocation-trade/schema";
import { getItemById } from "./items";
import type { Item } from "@/features/items/schema";

// Dealer distribution — visibility of stock held in dealer warehouses (mapped via
// Warehouse.dealerId in Phase 2). Allocations/returns to dealers are stock
// transfers to/from these warehouses; this module reads the resulting balances.

export type DealerStockLine = {
  id: string;
  dealerId: string;
  dealerCode: string;
  dealerName: string;
  warehouseId: string;
  warehouse: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  itemGroup: string | null;
  isVehicle: boolean; // finished-good (vehicle) vs part/accessory
  uom: string;
  qty: number; // on hand (physical)
  availableQty: number; // on hand minus reserved / held — what can actually move
  stockValue: number;
};

export type DealerStockSummaryRow = {
  dealerId: string;
  dealerCode: string;
  dealerName: string;
  warehouses: number;
  items: number;
  totalQty: number;
  stockValue: number;
};

// One row of allocation history — a stock transfer to a dealer (ALLOCATE) or
// back from one (RETURN). Covers both the Allocate/Return form and dealer
// item-request fulfilments (both post a MATERIAL_TRANSFER to a dealer warehouse).
export type DealerAllocationRow = {
  id: string;
  ref: string; // stock-entry or request name
  at: string;
  direction: "ALLOCATE" | "RETURN";
  dealerId: string | null;
  dealerName: string | null;
  counterparty: string | null; // the company warehouse side
  items: number;
  itemsLabel: string; // "Helmet +2 more"
  qty: number;
  value: number;
  status: string;
  // "movement" = posted stock transfer; "request" = an allocation still awaiting
  // approval/fulfilment (links to the request, not a stock entry).
  kind: "movement" | "request";
  remarks: string | null;
};

export type DealerAllocationDetail = {
  id: string;
  ref: string;
  at: string;
  direction: "ALLOCATE" | "RETURN";
  dealerId: string | null;
  dealerName: string | null;
  dealerLogoUrl: string | null;
  dealerBannerUrl: string | null;
  dealerWarehouse: string | null;
  counterparty: string | null;
  status: string;
  remarks: string | null;
  totalQty: number;
  totalValue: number;
  lines: {
    itemId: string;
    itemCode: string;
    itemName: string;
    uom: string;
    qty: number;
    rate: number;
    amount: number;
  }[];
};

export async function getDealerAllocation(
  id: string,
): Promise<DealerAllocationDetail | null> {
  const se = await prisma.stockEntry.findUnique({
    where: { id },
    include: {
      items: {
        include: { item: { select: { itemCode: true, itemName: true, stockUom: true } } },
      },
      fromWarehouse: { select: { warehouseName: true, dealerId: true, dealer: { select: { name: true, logoUrl: true, bannerUrl: true } } } },
      toWarehouse: { select: { warehouseName: true, dealerId: true, dealer: { select: { name: true, logoUrl: true, bannerUrl: true } } } },
    },
  });
  if (!se || se.purpose !== "MATERIAL_TRANSFER") return null;
  const toDealer = !!se.toWarehouse?.dealerId;
  const dealerWh = toDealer ? se.toWarehouse : se.fromWarehouse;
  const companyWh = toDealer ? se.fromWarehouse : se.toWarehouse;
  if (!dealerWh?.dealerId) return null; // not a dealer allocation
  const lines = se.items.map((d) => ({
    itemId: d.itemId,
    itemCode: d.item.itemCode,
    itemName: d.item.itemName,
    uom: d.item.stockUom,
    qty: d.qty,
    rate: Number(d.valuationRate ?? 0),
    amount: Number(d.amount),
  }));
  return {
    id: se.id,
    ref: se.name,
    at: se.postingAt.toISOString(),
    direction: toDealer ? "ALLOCATE" : "RETURN",
    dealerId: dealerWh.dealerId,
    dealerName: dealerWh.dealer?.name ?? null,
    dealerLogoUrl: dealerWh.dealer?.logoUrl ?? null,
    dealerBannerUrl: dealerWh.dealer?.bannerUrl ?? null,
    dealerWarehouse: dealerWh.warehouseName,
    counterparty: companyWh?.warehouseName ?? null,
    status: se.status,
    remarks: se.remarks ?? null,
    totalQty: lines.reduce((s, l) => s + l.qty, 0),
    totalValue: lines.reduce((s, l) => s + l.amount, 0),
    lines,
  };
}

export async function listDealerAllocations(
  dealerId?: string,
): Promise<DealerAllocationRow[]> {
  // Allocation requests shown through their WHOLE lifecycle — pending → approved
  // → in transit (fulfilled, not received) → received. Keyed by the request (IR-)
  // so the row never "changes identity" to a stock entry when it's fulfilled.
  const allocReqs = await prisma.itemRequest.findMany({
    where: {
      status: { in: ["PENDING", "APPROVED", "PARTIALLY_APPROVED", "FULFILLED"] },
      channel: { in: ["DEALER", "DISTRIBUTOR"] },
      purpose: { in: ALLOCATION_PURPOSE_LABELS },
      ...(dealerId ? { dealerId } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      dealer: { select: { name: true } },
      sourceWarehouse: { select: { warehouseName: true } },
      lines: { select: { requestedQty: true, item: { select: { itemName: true } } } },
    },
  });
  // The stock entries created by fulfilling these requests — excluded from the
  // movement rows below so each allocation appears once (as its IR- row).
  const requestEntryNos = new Set(
    allocReqs.map((r) => r.fulfilmentEntryNo).filter(Boolean) as string[],
  );
  const openRows: DealerAllocationRow[] = allocReqs.map((r) => {
    const first = r.lines[0];
    // Derive the lifecycle status shown to staff (mirrors the dealer side).
    const status =
      r.status === "FULFILLED"
        ? r.receivedAt
          ? "RECEIVED"
          : "IN_TRANSIT"
        : r.status;
    return {
      id: r.id,
      ref: r.name,
      at: r.createdAt.toISOString(),
      direction: "ALLOCATE",
      dealerId: r.dealerId,
      dealerName: r.dealer?.name ?? null,
      counterparty: r.sourceWarehouse?.warehouseName ?? null,
      items: r.lines.length,
      itemsLabel: first
        ? `${first.item.itemName}${r.lines.length > 1 ? ` +${r.lines.length - 1} more` : ""}`
        : "—",
      qty: r.lines.reduce((s, l) => s + l.requestedQty, 0),
      value: 0,
      status,
      kind: "request",
      remarks: r.remarks ?? null,
    };
  });

  const rows = await prisma.stockEntry.findMany({
    where: {
      purpose: "MATERIAL_TRANSFER",
      OR: [
        { toWarehouse: { dealerId: { not: null } } },
        { fromWarehouse: { dealerId: { not: null } } },
      ],
    },
    orderBy: { postingAt: "desc" },
    take: 300,
    include: {
      items: {
        select: { qty: true, amount: true, item: { select: { itemCode: true, itemName: true } } },
      },
      fromWarehouse: { select: { warehouseName: true, dealerId: true, dealer: { select: { name: true } } } },
      toWarehouse: { select: { warehouseName: true, dealerId: true, dealer: { select: { name: true } } } },
    },
  });

  const movementRows = rows
    // Drop the stock entries that are just the fulfilment of an allocation
    // request — those already appear as their IR- row above (no duplicates).
    .filter((se) => !requestEntryNos.has(se.name))
    .map((se): DealerAllocationRow => {
      const toDealer = !!se.toWarehouse?.dealerId;
      const dealerWh = toDealer ? se.toWarehouse : se.fromWarehouse;
      const companyWh = toDealer ? se.fromWarehouse : se.toWarehouse;
      const first = se.items[0];
      const itemsLabel = first
        ? `${first.item.itemName}${se.items.length > 1 ? ` +${se.items.length - 1} more` : ""}`
        : "—";
      return {
        id: se.id,
        ref: se.name,
        at: se.postingAt.toISOString(),
        direction: toDealer ? "ALLOCATE" : "RETURN",
        dealerId: dealerWh?.dealerId ?? null,
        dealerName: dealerWh?.dealer?.name ?? null,
        counterparty: companyWh?.warehouseName ?? null,
        items: se.items.length,
        itemsLabel,
        qty: se.items.reduce((s, d) => s + d.qty, 0),
        value: se.items.reduce((s, d) => s + Number(d.amount), 0),
        status: se.status,
        kind: "movement",
        remarks: se.remarks ?? null,
      };
    })
    .filter((r) => !dealerId || r.dealerId === dealerId);

  // Open allocation requests first (pending work), then posted movements.
  return [...openRows, ...movementRows];
}

async function dealerBins() {
  return prisma.bin.findMany({
    where: { warehouse: { dealerId: { not: null } } },
    include: {
      item: {
        select: {
          itemCode: true,
          itemName: true,
          stockUom: true,
          operationalType: true,
          itemGroup: true,
        },
      },
      warehouse: {
        select: {
          warehouseName: true,
          dealerId: true,
          dealer: { select: { code: true, name: true } },
        },
      },
    },
  });
}

// Stock lines held across all dealer warehouses (optionally one dealer).
export async function getDealerStock(
  dealerId?: string,
): Promise<DealerStockLine[]> {
  const bins = await dealerBins();
  return bins
    .filter((b) => b.warehouse.dealerId && b.warehouse.dealer)
    .filter((b) => !dealerId || b.warehouse.dealerId === dealerId)
    .map((b) => ({
      id: b.id,
      dealerId: b.warehouse.dealerId as string,
      dealerCode: b.warehouse.dealer!.code,
      dealerName: b.warehouse.dealer!.name,
      warehouseId: b.warehouseId,
      warehouse: b.warehouse.warehouseName,
      itemId: b.itemId,
      itemCode: b.item.itemCode,
      itemName: b.item.itemName,
      itemGroup: b.item.itemGroup,
      isVehicle: b.item.operationalType === "FINISHED_GOOD",
      uom: b.item.stockUom,
      qty: b.actualQty,
      availableQty: Math.max(0, b.actualQty - b.reservedQty - b.heldQty),
      stockValue: Number(b.stockValue),
    }))
    .sort(
      (a, b) =>
        a.dealerName.localeCompare(b.dealerName) ||
        a.itemCode.localeCompare(b.itemCode),
    );
}

// Dealer-facing detail for one of their vehicles — lifecycle + the info that
// matters to them (identity, powertrain, RTO/insurance, warranty). No internal
// cost / valuation is surfaced.
export type DealerVehicleDetail = {
  id: string;
  vin: string;
  chassisNo: string | null;
  keyNo: string | null;
  model: string;
  variant: string | null;
  color: string | null;
  imageUrl: string | null;
  status: string;
  held: boolean;
  mfgDate: string | null;
  batterySoH: number | null;
  motorSerial: string | null;
  controllerSerial: string | null;
  inverterSerial: string | null;
  batterySerial: string | null;
  bmsSerial: string | null;
  chargerSerial: string | null;
  rtoRequired: boolean;
  registrationNo: string | null;
  registrationStatus: string;
  rtoOffice: string | null;
  insurer: string | null;
  insurancePolicyNo: string | null;
  insuranceValidTill: string | null;
  // Dispatch / logistics (same info the staff page shows).
  transporter: string | null;
  dispatchVehicleNo: string | null;
  dispatchDocketNo: string | null;
  ewayBillNo: string | null;
  dispatchDate: string | null;
  expectedArrival: string | null;
  documents: string[];
  warrantyPlanId: string | null;
  warrantyPlanName: string | null;
  // The attached plan's intended coverage (shown before delivery).
  warranty: {
    planName: string;
    description: string | null;
    coverages: {
      component: string;
      months: number;
      kmLimit: number | null;
      soHThreshold: number | null;
      transferable: boolean;
    }[];
  } | null;
  // The issued certificate + real coverage (shown once delivered/registered).
  warrantyRegistration: {
    id: string;
    certNo: string;
    deliveryDate: string;
    coverages: {
      component: string;
      startDate: string;
      months: number;
      kmLimit: number | null;
      soHThreshold: number | null;
    }[];
  } | null;
  // Retail / selling price shown in the header (never internal cost).
  sellingRate: number;
  // Delivery (set once the dealer delivers it to a customer via the portal).
  customerName: string | null;
  deliveredAt: string | null;
  // Whether the dealer has filled the unit's required identity (serials, battery
  // health, chassis, colour). Must be true before the unit can be delivered.
  detailsComplete: boolean;
  // True only when the viewer is the vehicle's *current* holder (can act on it).
  // False when a distributor is merely tracking a unit now at one of its dealers.
  isHolder: boolean;
  holderName: string | null; // who holds it now (for the tracking banner)
  // Whether this unit was routed through a distributor (shows the full two-leg
  // journey), and whether it has already reached/passed the distributor.
  viaDistributor: boolean;
  pastDistributor: boolean;
  timeline: {
    id: string;
    stage: string;
    note: string | null;
    at: string;
    byUser: string | null;
  }[];
};

// The unit identity the dealer must fill before a vehicle can be sold. Model /
// price / plan come from Seeka; these are per-unit and the dealer's job.
export function vehicleIdentityComplete(v: {
  color: string | null;
  chassisNo: string | null;
  motorSerial: string | null;
  batterySerial: string | null;
  batterySoH: number | null;
}): boolean {
  return (
    !!v.color?.trim() &&
    !!v.chassisNo?.trim() &&
    !!v.motorSerial?.trim() &&
    !!v.batterySerial?.trim() &&
    v.batterySoH != null
  );
}

export async function getDealerVehicleDetail(
  dealerId: string,
  vehicleId: string,
): Promise<DealerVehicleDetail | null> {
  // Scoped: a dealer / distributor sees a vehicle assigned to it, OR — for a
  // distributor — one it allocated on to one of its own dealers (so it can keep
  // tracking it). Both are within the caller's network.
  const v = await prisma.vehicle.findFirst({
    where: {
      id: vehicleId,
      OR: [{ dealerId }, { dealer: { parentDistributorId: dealerId } }],
    },
    select: {
      id: true,
      vin: true,
      chassisNo: true,
      keyNo: true,
      model: true,
      variant: true,
      color: true,
      imageUrl: true,
      status: true,
      mfgDate: true,
      batterySoH: true,
      motorSerial: true,
      controllerSerial: true,
      inverterSerial: true,
      batterySerial: true,
      bmsSerial: true,
      chargerSerial: true,
      registrationNo: true,
      registrationStatus: true,
      rtoOffice: true,
      insurer: true,
      insurancePolicyNo: true,
      insuranceValidTill: true,
      transporter: true,
      dispatchVehicleNo: true,
      dispatchDocketNo: true,
      ewayBillNo: true,
      dispatchDate: true,
      expectedArrival: true,
      documents: true,
      sellingRate: true,
      customerName: true,
      deliveredAt: true,
      dealerId: true,
      dealer: { select: { name: true } },
      item: { select: { rtoRequired: true } },
      warrantyPlanId: true,
      warrantyPlan: {
        select: {
          name: true,
          description: true,
          coverages: {
            select: {
              component: true,
              months: true,
              kmLimit: true,
              soHThreshold: true,
              transferable: true,
            },
          },
        },
      },
      events: { orderBy: { at: "desc" }, select: { id: true, stage: true, note: true, at: true, byUser: true } },
    },
  });
  if (!v) return null;

  // Once delivered, the vehicle has an issued warranty certificate with real
  // coverage (start dates + expiry). Before that, we show the plan's intended
  // coverage instead.
  const reg = await prisma.warrantyRegistration.findFirst({
    where: { vehicleId, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      certNo: true,
      deliveryDate: true,
      coverages: {
        select: { component: true, startDate: true, months: true, kmLimit: true, soHThreshold: true },
      },
    },
  });

  return {
    id: v.id,
    vin: v.vin,
    chassisNo: v.chassisNo,
    keyNo: v.keyNo,
    model: v.model,
    variant: v.variant,
    color: v.color,
    imageUrl: v.imageUrl,
    status: v.status,
    held: HELD_STAGES.includes(v.status),
    mfgDate: v.mfgDate ? v.mfgDate.toISOString() : null,
    batterySoH: v.batterySoH,
    motorSerial: v.motorSerial,
    controllerSerial: v.controllerSerial,
    inverterSerial: v.inverterSerial,
    batterySerial: v.batterySerial,
    bmsSerial: v.bmsSerial,
    chargerSerial: v.chargerSerial,
    rtoRequired: v.item?.rtoRequired ?? true,
    registrationNo: v.registrationNo,
    registrationStatus: v.registrationStatus,
    rtoOffice: v.rtoOffice,
    insurer: v.insurer,
    insurancePolicyNo: v.insurancePolicyNo,
    insuranceValidTill: v.insuranceValidTill ? v.insuranceValidTill.toISOString() : null,
    transporter: v.transporter,
    dispatchVehicleNo: v.dispatchVehicleNo,
    dispatchDocketNo: v.dispatchDocketNo,
    ewayBillNo: v.ewayBillNo,
    dispatchDate: v.dispatchDate ? v.dispatchDate.toISOString() : null,
    expectedArrival: v.expectedArrival ? v.expectedArrival.toISOString() : null,
    documents: v.documents ?? [],
    warrantyPlanId: v.warrantyPlanId,
    warrantyPlanName: v.warrantyPlan?.name ?? null,
    warranty: v.warrantyPlan
      ? {
          planName: v.warrantyPlan.name,
          description: v.warrantyPlan.description,
          coverages: v.warrantyPlan.coverages.map((c) => ({
            component: c.component,
            months: c.months,
            kmLimit: c.kmLimit,
            soHThreshold: c.soHThreshold,
            transferable: c.transferable,
          })),
        }
      : null,
    warrantyRegistration: reg
      ? {
          id: reg.id,
          certNo: reg.certNo,
          deliveryDate: reg.deliveryDate.toISOString(),
          coverages: reg.coverages.map((c) => ({
            component: c.component,
            startDate: c.startDate.toISOString(),
            months: c.months,
            kmLimit: c.kmLimit,
            soHThreshold: c.soHThreshold,
          })),
        }
      : null,
    // Retail / selling price (shown to the dealer) — never the internal cost.
    sellingRate: Number(v.sellingRate ?? 0),
    customerName: v.customerName,
    deliveredAt: v.deliveredAt ? v.deliveredAt.toISOString() : null,
    detailsComplete: vehicleIdentityComplete(v),
    isHolder: v.dealerId === dealerId,
    holderName: v.dealer?.name ?? null,
    viaDistributor:
      v.status === "AT_DISTRIBUTOR" ||
      v.events.some((e) => e.stage === "AT_DISTRIBUTOR"),
    pastDistributor:
      v.status !== "AT_DISTRIBUTOR" &&
      v.events.some((e) => e.stage === "AT_DISTRIBUTOR"),
    timeline: v.events.map((e) => ({
      id: e.id,
      stage: e.stage,
      note: e.note,
      at: e.at.toISOString(),
      byUser: e.byUser,
    })),
  };
}

// A finished good is a unique physical unit — same model, different VIN/serials —
// so a dealer's vehicles are shown as individual units, not an aggregated qty.
export type DealerVehicleUnit = {
  id: string;
  vin: string;
  model: string;
  variant: string | null;
  color: string | null;
  imageUrl: string | null;
  status: string;
  batterySoH: number | null;
  // Held = physically with the dealer/distributor now; incoming = on the way.
  held: boolean;
};

const HELD_STAGES: VehicleStatus[] = ["AT_DEALER", "AT_DISTRIBUTOR", "PDI_DONE", "IN_SERVICE"];
const INCOMING_STAGES: VehicleStatus[] = ["ALLOCATED", "IN_TRANSIT"];

// A dealer's / distributor's finished-good units (not yet sold). Covers both
// what they hold and what's incoming so the portal can show each unique VIN.
export async function getDealerVehicleUnits(
  dealerId: string,
): Promise<DealerVehicleUnit[]> {
  const rows = await prisma.vehicle.findMany({
    where: {
      dealerId,
      status: { in: [...HELD_STAGES, ...INCOMING_STAGES] },
    },
    orderBy: [{ model: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      vin: true,
      model: true,
      variant: true,
      color: true,
      imageUrl: true,
      status: true,
      batterySoH: true,
    },
  });
  return rows.map((v) => ({
    id: v.id,
    vin: v.vin,
    model: v.model,
    variant: v.variant,
    color: v.color,
    imageUrl: v.imageUrl,
    status: v.status,
    batterySoH: v.batterySoH,
    held: HELD_STAGES.includes(v.status),
  }));
}

// A vehicle a distributor allocated down to one of its dealers — so the
// distributor can keep tracking it after it left their own stock.
export type ChildDealerVehicle = DealerVehicleUnit & {
  dealerId: string;
  dealerName: string;
};

// Vehicles currently at the distributor's dealers (not yet sold). Optionally
// scoped to one child dealer. Lets the distributor track units it sent on.
export async function getChildDealerVehicles(
  distributorId: string,
  dealerId?: string,
): Promise<ChildDealerVehicle[]> {
  const rows = await prisma.vehicle.findMany({
    where: {
      status: { in: [...HELD_STAGES, ...INCOMING_STAGES] },
      dealer: dealerId
        ? { id: dealerId, parentDistributorId: distributorId }
        : { parentDistributorId: distributorId },
    },
    orderBy: [{ model: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      vin: true,
      model: true,
      variant: true,
      color: true,
      imageUrl: true,
      status: true,
      batterySoH: true,
      dealerId: true,
      dealer: { select: { name: true } },
    },
  });
  return rows.map((v) => ({
    id: v.id,
    vin: v.vin,
    model: v.model,
    variant: v.variant,
    color: v.color,
    imageUrl: v.imageUrl,
    status: v.status,
    batterySoH: v.batterySoH,
    held: HELD_STAGES.includes(v.status),
    dealerId: v.dealerId as string,
    dealerName: v.dealer?.name ?? "—",
  }));
}

// What a dealer already holds and has on order, keyed by itemId — so the
// request form can warn "you already hold N, M on the way" before they
// re-request the same thing.
export type DealerItemPosition = { held: number; onOrder: number };

export async function getDealerItemPositions(
  dealerId: string,
): Promise<Record<string, DealerItemPosition>> {
  const pos: Record<string, DealerItemPosition> = {};
  const bump = (itemId: string, patch: Partial<DealerItemPosition>) => {
    const cur = pos[itemId] ?? { held: 0, onOrder: 0 };
    pos[itemId] = {
      held: cur.held + (patch.held ?? 0),
      onOrder: cur.onOrder + (patch.onOrder ?? 0),
    };
  };

  // On hand in the dealer's own warehouse(s).
  for (const l of await getDealerStock(dealerId)) bump(l.itemId, { held: l.qty });

  // Outstanding on open requests (requested but not yet fulfilled).
  const openLines = await prisma.itemRequestLine.findMany({
    where: {
      request: {
        dealerId,
        status: { in: ["PENDING", "APPROVED", "PARTIALLY_APPROVED"] },
      },
    },
    select: { itemId: true, requestedQty: true, fulfilledQty: true },
  });
  for (const l of openLines) {
    const outstanding = Math.max(0, l.requestedQty - l.fulfilledQty);
    if (outstanding > 0) bump(l.itemId, { onOrder: outstanding });
  }
  return pos;
}

// Per-dealer rollup: warehouses, distinct items, qty and value.
export async function getDealerStockSummary(): Promise<DealerStockSummaryRow[]> {
  const bins = await dealerBins();
  const byDealer = new Map<
    string,
    {
      code: string;
      name: string;
      warehouses: Set<string>;
      items: Set<string>;
      totalQty: number;
      stockValue: number;
    }
  >();

  for (const b of bins) {
    const id = b.warehouse.dealerId;
    if (!id || !b.warehouse.dealer) continue;
    const cur =
      byDealer.get(id) ??
      {
        code: b.warehouse.dealer.code,
        name: b.warehouse.dealer.name,
        warehouses: new Set<string>(),
        items: new Set<string>(),
        totalQty: 0,
        stockValue: 0,
      };
    cur.warehouses.add(b.warehouseId);
    cur.items.add(b.itemId);
    cur.totalQty += b.actualQty;
    cur.stockValue += Number(b.stockValue);
    byDealer.set(id, cur);
  }

  return Array.from(byDealer.entries())
    .map(([dealerId, v]) => ({
      dealerId,
      dealerCode: v.code,
      dealerName: v.name,
      warehouses: v.warehouses.size,
      items: v.items.size,
      totalQty: v.totalQty,
      stockValue: v.stockValue,
    }))
    .sort((a, b) => b.stockValue - a.stockValue);
}

// ---------------------------------------------------------------------------
// Overview — one cockpit over the whole dealer / distributor Distribution flow:
// stock allocated out to dealers, the requests coming in, returns coming back,
// and what's currently held in the field. Headline KPIs, a 6-month value trend,
// top dealers, and a mixed recent-activity feed.
// ---------------------------------------------------------------------------

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;

export type DealerOverviewRecent = {
  kind: "allocation" | "request" | "return";
  id: string;
  name: string;
  dealer: string | null;
  when: string;
  label: string;
  href: string;
  tone: "blue" | "amber" | "emerald" | "rose" | "slate";
};

export type DealerDistributionOverview = {
  alloc: {
    count: number;
    units: number;
    value: number;
    thisMonthValue: number;
    momDeltaPct: number | null;
  };
  req: {
    total: number;
    open: number;
    done: number;
    fulfilmentRate: number | null;
  };
  ret: {
    total: number;
    pending: number;
    accepted: number;
    rejected: number;
    units: number;
    value: number;
  };
  onHand: { dealers: number; items: number; units: number; value: number };
  allocSeries: { name: string; value: number }[];
  topDealers: { name: string; value: number; units: number }[];
  recent: DealerOverviewRecent[];
};

const REQ_OPEN = new Set(["PENDING", "APPROVED", "PARTIALLY_APPROVED"]);
const REQ_DONE = new Set(["FULFILLED"]);

export async function dealerDistributionOverview(): Promise<DealerDistributionOverview> {
  const now = new Date();
  const [allocs, returns, summary, requests] = await Promise.all([
    listDealerAllocations(),
    listDealerReturns(),
    getDealerStockSummary(),
    prisma.itemRequest.findMany({
      where: { channel: { in: ["DEALER", "DISTRIBUTOR"] } },
      orderBy: { createdAt: "desc" },
      take: 400,
      select: {
        id: true,
        name: true,
        status: true,
        createdAt: true,
        dealer: { select: { name: true } },
      },
    }),
  ]);

  // 6-month allocation-value buckets, ending with the current month.
  const buckets: { key: string; name: string; value: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({ key: monthKey(d), name: MONTHS[d.getMonth()], value: 0 });
  }
  const bucketOf = new Map(buckets.map((b, i) => [b.key, i]));
  const thisKey = monthKey(new Date(now.getFullYear(), now.getMonth(), 1));
  const lastKey = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));

  const outbound = allocs.filter((a) => a.direction === "ALLOCATE");
  const dealerAgg = new Map<string, { value: number; units: number }>();
  let allocUnits = 0, allocValue = 0, thisMonthValue = 0, lastMonthValue = 0;
  for (const a of outbound) {
    allocUnits += a.qty;
    allocValue += a.value;
    const k = monthKey(new Date(a.at));
    const bi = bucketOf.get(k);
    if (bi != null) buckets[bi].value += a.value;
    if (k === thisKey) thisMonthValue += a.value;
    if (k === lastKey) lastMonthValue += a.value;
    const name = a.dealerName ?? "—";
    const d = dealerAgg.get(name) ?? { value: 0, units: 0 };
    d.value += a.value; d.units += a.qty; dealerAgg.set(name, d);
  }
  const momDeltaPct =
    lastMonthValue > 0
      ? Math.round(((thisMonthValue - lastMonthValue) / lastMonthValue) * 100)
      : null;

  const reqOpen = requests.filter((r) => REQ_OPEN.has(r.status)).length;
  const reqDone = requests.filter((r) => REQ_DONE.has(r.status)).length;
  const reqDecided = requests.filter(
    (r) => REQ_DONE.has(r.status) || r.status === "REJECTED",
  ).length;

  const retPending = returns.filter((r) => r.status === "Pending").length;
  const retAccepted = returns.filter((r) => r.status === "Accepted").length;
  const retRejected = returns.filter((r) => r.status === "Rejected").length;

  // Mixed recent feed — newest allocations, requests and returns interleaved.
  const recent: DealerOverviewRecent[] = [
    ...outbound.slice(0, 6).map((a): DealerOverviewRecent => ({
      kind: "allocation",
      id: a.id,
      name: a.ref,
      dealer: a.dealerName,
      when: a.at,
      label: `Allocated ${a.itemsLabel}`,
      href: `/stock/allocation/${a.id}`,
      tone: "blue",
    })),
    ...requests.slice(0, 6).map((r): DealerOverviewRecent => ({
      kind: "request",
      id: r.id,
      name: r.name,
      dealer: r.dealer?.name ?? null,
      when: r.createdAt.toISOString(),
      label: `Request · ${r.status.toLowerCase().replace(/_/g, " ")}`,
      href: `/stock/item-requests/${r.id}`,
      tone: r.status === "FULFILLED" ? "emerald" : r.status === "REJECTED" ? "rose" : "amber",
    })),
    ...returns.slice(0, 6).map((r): DealerOverviewRecent => ({
      kind: "return",
      id: r.id,
      name: r.name,
      dealer: r.dealerName,
      when: r.postingAt,
      label: `Return · ${r.reason ?? r.status}`,
      href: `/stock/item-requests/returns/${r.id}`,
      tone: r.status === "Pending" ? "amber" : r.status === "Rejected" ? "rose" : "emerald",
    })),
  ]
    .sort((a, b) => +new Date(b.when) - +new Date(a.when))
    .slice(0, 8);

  return {
    alloc: {
      count: outbound.length,
      units: allocUnits,
      value: allocValue,
      thisMonthValue,
      momDeltaPct,
    },
    req: {
      total: requests.length,
      open: reqOpen,
      done: reqDone,
      fulfilmentRate: reqDecided ? Math.round((reqDone / reqDecided) * 100) : null,
    },
    ret: {
      total: returns.length,
      pending: retPending,
      accepted: retAccepted,
      rejected: retRejected,
      units: returns.reduce((s, r) => s + r.units, 0),
      value: returns.reduce((s, r) => s + r.totalValue, 0),
    },
    onHand: {
      dealers: summary.length,
      items: summary.reduce((s, r) => s + r.items, 0),
      units: summary.reduce((s, r) => s + r.totalQty, 0),
      value: summary.reduce((s, r) => s + r.stockValue, 0),
    },
    allocSeries: buckets.map((b) => ({ name: b.name, value: b.value })),
    topDealers: [...dealerAgg.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6),
    recent,
  };
}

// ── Dealer stock item detail ────────────────────────────────────────────────
export type DealerStockMovement = {
  id: string;
  at: string;
  // Dealer-facing activity — never the internal voucher type / number.
  label: string;
  qty: number; // +in / -out
  balanceAfter: number; // the dealer's own on-hand after this movement
};

// Translate an internal stock-ledger row into a plain, dealer-facing activity.
// Hides Seeka's voucher types ("Stock Entry", "Material Transfer") and numbers.
function dealerMovementLabel(voucherType: string, inbound: boolean): string {
  const vt = voucherType.toLowerCase();
  if (inbound) return "Stock received";
  if (vt.includes("delivery") || vt.includes("vehicle") || vt.includes("invoice") || vt.includes("sale"))
    return "Sold / delivered";
  if (vt.includes("return")) return "Returned";
  if (vt.includes("transfer")) return "Returned to Seeka";
  return "Stock issued";
}
export type StockHolder = {
  name: string; // "My stock" for self, else the dealer's name
  qty: number;
  isSelf: boolean;
};
export type DealerStockItemDetail = {
  item: Item;
  warehouse: string | null;
  qty: number;
  stockValue: number;
  avgRate: number;
  movements: DealerStockMovement[];
  // Where this item sits across the viewer's network — their own hand plus each
  // of their dealers (only populated for a distributor). Answers "who holds it".
  holders: StockHolder[];
};

// One item the dealer holds — catalogue info, current holding and full movement
// history (allocations in, returns out…) in the dealer's own warehouse(s).
// Scoped: returns null if the dealer doesn't hold / has never held the item.
export async function getDealerStockItemDetail(
  dealerId: string,
  itemId: string,
): Promise<DealerStockItemDetail | null> {
  const whs = await prisma.warehouse.findMany({
    where: { dealerId },
    select: { id: true, warehouseName: true },
  });
  if (whs.length === 0) return null;
  const whIds = whs.map((w) => w.id);

  const item = await getItemById(itemId);
  if (!item) return null;

  const line = (await getDealerStock(dealerId)).find((l) => l.itemId === itemId);

  const ledger = await prisma.stockLedgerEntry.findMany({
    where: { itemId, warehouseId: { in: whIds } },
    orderBy: { postingAt: "desc" },
    take: 100,
  });
  // No holding and no history → the dealer has nothing to do with this item.
  if (!line && ledger.length === 0) return null;

  const movements: DealerStockMovement[] = ledger.map((l) => ({
    id: l.id,
    at: l.postingAt.toISOString(),
    label: dealerMovementLabel(l.voucherType, l.actualQty >= 0),
    qty: l.actualQty,
    balanceAfter: l.qtyAfterTransaction,
  }));

  const qty = line?.qty ?? 0;
  const stockValue = line?.stockValue ?? 0;

  // Who holds this item across the viewer's network — the viewer's own hand,
  // plus each of its dealers (for a distributor). Lets a distributor see whether
  // stock is still with them or already allocated to a specific dealer.
  const holders: StockHolder[] = [];
  if (qty > 0) holders.push({ name: "My stock", qty, isSelf: true });
  const children = await prisma.dealer.findMany({
    where: { parentDistributorId: dealerId, disabled: false },
    select: { id: true, name: true },
  });
  if (children.length > 0) {
    const childIds = new Set(children.map((c) => c.id));
    const allStock = await getDealerStock();
    for (const c of children) {
      const l = allStock.find(
        (s) => s.dealerId === c.id && s.itemId === itemId && childIds.has(c.id),
      );
      if (l && l.qty > 0)
        holders.push({ name: c.name, qty: l.qty, isSelf: false });
    }
  }

  return {
    item,
    warehouse: line?.warehouse ?? whs[0]?.warehouseName ?? null,
    qty,
    stockValue,
    avgRate: qty > 0 ? stockValue / qty : 0,
    movements,
    holders,
  };
}
