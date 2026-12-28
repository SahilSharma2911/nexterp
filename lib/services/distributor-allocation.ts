import { prisma } from "@/lib/prisma";
import { createStockEntry, submitStockEntry } from "./stock-entry";
import { getDealerStock } from "./dealer-stock";

// A distributor re-distributing its own stock to one of its dealers is, under
// the hood, a posted Material Transfer: distributor warehouse → dealer warehouse.
const DIST_ALLOC_TAG = "DIST-ALLOC";

export type DistributorChild = {
  id: string;
  code: string;
  name: string;
  city: string | null;
  warehouseId: string | null;
  itemsHeld: number; // distinct items currently in the dealer's warehouse
};

export type DistributorInfo = {
  id: string;
  name: string;
  isDistributor: boolean;
  warehouseId: string | null;
};

// The logged-in portal party, with whether it's a distributor + its own store.
export async function getDistributorInfo(
  dealerId: string,
): Promise<DistributorInfo | null> {
  const d = await prisma.dealer.findUnique({
    where: { id: dealerId },
    select: {
      id: true,
      name: true,
      partyType: true,
      warehouses: { select: { id: true }, take: 1, orderBy: { warehouseName: "asc" } },
    },
  });
  if (!d) return null;
  return {
    id: d.id,
    name: d.name,
    isDistributor: d.partyType === "DISTRIBUTOR",
    warehouseId: d.warehouses[0]?.id ?? null,
  };
}

// Dealers that sit under this distributor.
export async function distributorChildDealers(
  distributorId: string,
): Promise<DistributorChild[]> {
  const kids = await prisma.dealer.findMany({
    where: { parentDistributorId: distributorId, disabled: false },
    orderBy: { name: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      city: true,
      warehouses: { select: { id: true }, take: 1, orderBy: { warehouseName: "asc" } },
    },
  });

  // Count distinct items each child currently holds.
  const held = new Map<string, Set<string>>();
  for (const l of await getDealerStock()) {
    if (l.qty <= 0) continue;
    const set = held.get(l.dealerId) ?? new Set<string>();
    set.add(l.itemId);
    held.set(l.dealerId, set);
  }

  return kids.map((k) => ({
    id: k.id,
    code: k.code,
    name: k.name,
    city: k.city,
    warehouseId: k.warehouses[0]?.id ?? null,
    itemsHeld: held.get(k.id)?.size ?? 0,
  }));
}

// What the distributor holds in its own warehouse — the pool it can re-allocate.
export async function distributorOwnStock(distributorId: string) {
  return (await getDealerStock(distributorId))
    .filter((l) => l.qty > 0)
    .map((l) => ({
      itemId: l.itemId,
      itemCode: l.itemCode,
      itemName: l.itemName,
      uom: l.uom,
      qty: l.qty,
    }));
}

export type DistributorRequestLine = {
  itemId: string;
  itemName: string;
  uom: string;
  requestedQty: number;
  fulfilledQty: number;
  outstanding: number;
};
export type DistributorDealerRequest = {
  id: string;
  name: string;
  status: string;
  dealerId: string;
  dealerName: string;
  createdAt: string;
  lines: DistributorRequestLine[];
};

// Open requests raised by this distributor's dealers — so the distributor can
// fulfil them from its own stock instead of (or before) Seeka.
export async function distributorDealerRequests(
  distributorId: string,
): Promise<DistributorDealerRequest[]> {
  const kids = await prisma.dealer.findMany({
    where: { parentDistributorId: distributorId, disabled: false },
    select: { id: true },
  });
  const kidIds = kids.map((k) => k.id);
  if (kidIds.length === 0) return [];

  const reqs = await prisma.itemRequest.findMany({
    where: {
      dealerId: { in: kidIds },
      status: { in: ["PENDING", "APPROVED", "PARTIALLY_APPROVED"] },
    },
    orderBy: { createdAt: "desc" },
    include: {
      dealer: { select: { name: true } },
      lines: { include: { item: { select: { itemName: true, stockUom: true } } } },
    },
  });

  return reqs.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    dealerId: r.dealerId as string,
    dealerName: r.dealer?.name ?? "—",
    createdAt: r.createdAt.toISOString(),
    lines: r.lines.map((l) => ({
      itemId: l.itemId,
      itemName: l.item.itemName,
      uom: l.item.stockUom,
      requestedQty: l.requestedQty,
      fulfilledQty: l.fulfilledQty,
      outstanding: Math.max(0, l.requestedQty - l.fulfilledQty),
    })),
  }));
}

// Fulfil a child dealer's request straight from the distributor's own stock:
// allocate the outstanding lines (reuses the transfer + stock checks), then
// close the request.
export async function fulfilChildRequest(
  { distributorId, requestId }: { distributorId: string; requestId: string },
  by?: string | null,
): Promise<{ id: string; name: string }> {
  const req = await prisma.itemRequest.findUnique({
    where: { id: requestId },
    include: {
      lines: true,
      dealer: { select: { parentDistributorId: true, name: true } },
    },
  });
  if (!req) throw new Error("Request not found");
  if (!req.dealerId || req.dealer?.parentDistributorId !== distributorId)
    throw new Error("That request isn't from one of your dealers.");
  if (!["PENDING", "APPROVED", "PARTIALLY_APPROVED"].includes(req.status))
    throw new Error("This request is already closed.");

  const outstanding = req.lines
    .map((l) => ({ id: l.id, itemId: l.itemId, qty: Math.max(0, l.requestedQty - l.fulfilledQty) }))
    .filter((l) => l.qty > 0);
  if (outstanding.length === 0) throw new Error("Nothing left to fulfil on this request.");

  const entry = await allocateToChildDealer(
    {
      distributorId,
      dealerId: req.dealerId,
      lines: outstanding.map((l) => ({ itemId: l.itemId, qty: l.qty })),
      remarks: `Fulfilling request ${req.name}`,
    },
    by,
  );

  await prisma.$transaction([
    ...req.lines.map((l) =>
      prisma.itemRequestLine.update({
        where: { id: l.id },
        data: { fulfilledQty: l.requestedQty },
      }),
    ),
    prisma.itemRequest.update({
      where: { id: requestId },
      data: {
        status: "FULFILLED",
        fulfilledAt: new Date(),
        fulfilmentEntryNo: entry.name,
      },
    }),
  ]);

  return entry;
}

export type DistributorVehicle = {
  id: string;
  vin: string;
  model: string;
  variant: string | null;
  color: string | null;
  status: string;
};

// VIN-tracked vehicles currently assigned to the distributor that it can pass
// on to a dealer (anything not yet delivered / in service).
export async function distributorVehicles(
  distributorId: string,
): Promise<DistributorVehicle[]> {
  const vs = await prisma.vehicle.findMany({
    where: {
      dealerId: distributorId,
      status: { notIn: ["DELIVERED", "IN_SERVICE"] },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, vin: true, model: true, variant: true, color: true, status: true },
  });
  return vs.map((v) => ({
    id: v.id,
    vin: v.vin,
    model: v.model,
    variant: v.variant,
    color: v.color,
    status: v.status,
  }));
}

// Re-allocate one VIN unit from the distributor to a child dealer. A vehicle is
// assigned logically (dealerId + status) — the unit stays in company stock until
// the dealer sells it — so this reassigns it and restarts the dealer's
// fulfilment lifecycle at ALLOCATED.
export async function allocateVehicleToChildDealer(
  {
    distributorId,
    vehicleId,
    dealerId,
  }: { distributorId: string; vehicleId: string; dealerId: string },
  by?: string | null,
): Promise<{ vin: string; dealer: string }> {
  const child = await prisma.dealer.findFirst({
    where: { id: dealerId, parentDistributorId: distributorId },
    select: { name: true },
  });
  if (!child) throw new Error("That dealer isn't part of your distribution network.");

  const v = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { dealerId: true, status: true, vin: true },
  });
  if (!v || v.dealerId !== distributorId)
    throw new Error("That vehicle isn't in your stock.");
  if (v.status === "DELIVERED" || v.status === "IN_SERVICE")
    throw new Error("This vehicle can't be re-allocated.");

  await prisma.$transaction(async (tx) => {
    await tx.vehicle.update({
      where: { id: vehicleId },
      data: { dealerId, status: "ALLOCATED" },
    });
    await tx.vehicleEvent.create({
      data: {
        vehicleId,
        stage: "ALLOCATED",
        dealerId,
        note: `Re-allocated by distributor to ${child.name}`,
        byUser: by ?? null,
      },
    });
  });

  return { vin: v.vin, dealer: child.name };
}

export type DistributorAllocationInput = {
  distributorId: string;
  dealerId: string; // must be a child of the distributor
  lines: { itemId: string; qty: number }[];
  remarks?: string | null;
};

// Move stock from the distributor's warehouse into a child dealer's warehouse.
export async function allocateToChildDealer(
  input: DistributorAllocationInput,
  by?: string | null,
): Promise<{ id: string; name: string }> {
  const child = await prisma.dealer.findFirst({
    where: { id: input.dealerId, parentDistributorId: input.distributorId },
    select: {
      name: true,
      warehouses: { select: { id: true }, take: 1, orderBy: { warehouseName: "asc" } },
    },
  });
  if (!child) throw new Error("That dealer isn't part of your distribution network.");

  const from = await prisma.warehouse.findFirst({
    where: { dealerId: input.distributorId },
    select: { id: true },
  });
  if (!from) throw new Error("Your distribution store isn't set up yet.");
  const toWarehouseId = child.warehouses[0]?.id;
  if (!toWarehouseId) throw new Error(`${child.name} has no warehouse to receive stock.`);

  const lines = input.lines.filter((l) => l.itemId && Number(l.qty) > 0);
  if (lines.length === 0) throw new Error("Add at least one item with a quantity.");

  const entry = await createStockEntry(
    {
      purpose: "MATERIAL_TRANSFER",
      fromWarehouseId: from.id,
      toWarehouseId,
      remarks: input.remarks?.trim() || `Distributor allocation to ${child.name}`,
      items: lines.map((l) => ({
        itemId: l.itemId,
        qty: Number(l.qty),
        basicRate: 0,
        isFinishedItem: false,
        note: `Distributor allocation · ${child.name}`,
        batchNo: "",
        batchExpiry: "",
        serials: "",
      })),
    },
    by,
  );
  await prisma.stockEntry.update({
    where: { id: entry.id },
    data: { referenceNo: DIST_ALLOC_TAG },
  });
  await submitStockEntry(entry.id);
  return { id: entry.id, name: entry.name };
}
