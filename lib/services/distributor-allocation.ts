import { prisma } from "@/lib/prisma";
import { createStockEntry, submitStockEntry } from "./stock-entry";
import { getDealerStock } from "./dealer-stock";
import { notify } from "./notifications";

// Notify a dealer's own portal users (they don't see area/role broadcasts).
async function notifyDealer(
  dealerId: string,
  n: { title: string; message: string; href?: string },
): Promise<void> {
  const users = await prisma.user.findMany({
    where: { dealerId, disabled: false },
    select: { id: true },
  });
  for (const u of users)
    await notify({
      area: "system",
      event: "DEALER_STOCK_UPDATE",
      title: n.title,
      message: n.message,
      severity: "INFO",
      href: n.href ?? "/portal/stock",
      recipientUserId: u.id,
    });
}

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

export type DistributorParent = {
  id: string;
  name: string;
  profile: PartyProfile;
};
export type PartyProfile = {
  code: string;
  legalName: string | null;
  gstin: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
};
export type DistributorInfo = {
  id: string;
  name: string;
  isDistributor: boolean;
  warehouseId: string | null;
  // The logged-in party's own profile (address, GST, contacts).
  profile: PartyProfile;
  // The distributor this party is a sub-dealer of (null for distributors and
  // independent dealers).
  parent: DistributorParent | null;
};

// The logged-in portal party: whether it's a distributor, its own store, its
// own profile, and — if it's a sub-dealer — who its distributor is.
export async function getDistributorInfo(
  dealerId: string,
): Promise<DistributorInfo | null> {
  const d = await prisma.dealer.findUnique({
    where: { id: dealerId },
    select: {
      id: true,
      name: true,
      code: true,
      partyType: true,
      legalName: true,
      gstin: true,
      contactPerson: true,
      phone: true,
      email: true,
      addressLine1: true,
      addressLine2: true,
      city: true,
      state: true,
      postalCode: true,
      country: true,
      warehouses: { select: { id: true }, take: 1, orderBy: { warehouseName: "asc" } },
      parentDistributor: {
        select: {
          id: true,
          name: true,
          code: true,
          legalName: true,
          gstin: true,
          contactPerson: true,
          phone: true,
          email: true,
          addressLine1: true,
          addressLine2: true,
          city: true,
          state: true,
          postalCode: true,
          country: true,
        },
      },
    },
  });
  if (!d) return null;
  const toProfile = (x: {
    code: string;
    legalName: string | null;
    gstin: string | null;
    contactPerson: string | null;
    phone: string | null;
    email: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    country: string | null;
  }): PartyProfile => ({
    code: x.code,
    legalName: x.legalName,
    gstin: x.gstin,
    contactPerson: x.contactPerson,
    phone: x.phone,
    email: x.email,
    addressLine1: x.addressLine1,
    addressLine2: x.addressLine2,
    city: x.city,
    state: x.state,
    postalCode: x.postalCode,
    country: x.country,
  });
  return {
    id: d.id,
    name: d.name,
    isDistributor: d.partyType === "DISTRIBUTOR",
    warehouseId: d.warehouses[0]?.id ?? null,
    profile: toProfile(d),
    parent: d.parentDistributor
      ? {
          id: d.parentDistributor.id,
          name: d.parentDistributor.name,
          profile: toProfile(d.parentDistributor),
        }
      : null,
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
export type OutgoingAllocation = {
  id: string;
  name: string;
  dealerName: string;
  itemsLabel: string;
  qty: number;
  status: string; // IN_TRANSIT / RECEIVED / etc.
  at: string;
};

// Allocations this distributor has made to its dealers (the DA-… records), with
// the lifecycle status (in transit until the dealer confirms, then received).
export async function distributorOutgoingAllocations(
  distributorId: string,
): Promise<OutgoingAllocation[]> {
  const kids = await prisma.dealer.findMany({
    where: { parentDistributorId: distributorId, disabled: false },
    select: { id: true, name: true },
  });
  if (kids.length === 0) return [];
  const nameById = new Map(kids.map((k) => [k.id, k.name]));

  const reqs = await prisma.itemRequest.findMany({
    where: { dealerId: { in: kids.map((k) => k.id) }, name: { startsWith: "DA-" } },
    orderBy: { createdAt: "desc" },
    include: {
      lines: { select: { requestedQty: true, item: { select: { itemName: true } } } },
    },
  });

  return reqs.map((r) => {
    const first = r.lines[0];
    const status =
      r.status === "FULFILLED"
        ? r.receivedAt
          ? "RECEIVED"
          : "IN_TRANSIT"
        : r.status;
    return {
      id: r.id,
      name: r.name,
      dealerName: nameById.get(r.dealerId as string) ?? "—",
      itemsLabel: first
        ? `${first.item.itemName}${r.lines.length > 1 ? ` +${r.lines.length - 1} more` : ""}`
        : "—",
      qty: r.lines.reduce((s, l) => s + l.requestedQty, 0),
      status,
      at: r.createdAt.toISOString(),
    };
  });
}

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

export type ChildDealerDetail = {
  id: string;
  code: string;
  name: string;
  legalName: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  gstin: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  stock: {
    itemId: string;
    itemCode: string;
    itemName: string;
    uom: string;
    qty: number;
    stockValue: number;
  }[];
  requests: DistributorDealerRequest[];
  totalUnits: number;
  stockValue: number;
};

// One of the distributor's child dealers, with its stock + open requests.
// Scoped: returns null if the dealer isn't a child of this distributor.
export async function getChildDealerDetail(
  distributorId: string,
  dealerId: string,
): Promise<ChildDealerDetail | null> {
  const d = await prisma.dealer.findFirst({
    where: { id: dealerId, parentDistributorId: distributorId },
    select: {
      id: true,
      code: true,
      name: true,
      legalName: true,
      city: true,
      state: true,
      country: true,
      postalCode: true,
      addressLine1: true,
      addressLine2: true,
      gstin: true,
      contactPerson: true,
      phone: true,
      email: true,
    },
  });
  if (!d) return null;

  const stock = (await getDealerStock(dealerId))
    .filter((l) => l.qty > 0)
    .map((l) => ({
      itemId: l.itemId,
      itemCode: l.itemCode,
      itemName: l.itemName,
      uom: l.uom,
      qty: l.qty,
      stockValue: l.stockValue,
    }));

  const requests = (await distributorDealerRequests(distributorId)).filter(
    (r) => r.dealerId === dealerId,
  );

  return {
    ...d,
    stock,
    requests,
    totalUnits: stock.reduce((s, l) => s + l.qty, 0),
    stockValue: stock.reduce((s, l) => s + l.stockValue, 0),
  };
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

  await notifyDealer(dealerId, {
    title: `Vehicle allocated · ${v.vin}`,
    message: `Your distributor allocated vehicle ${v.vin} to you. See My Stock.`,
    href: "/portal/stock",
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

  // Track the allocation as a lifecycle record so the dealer sees it "in transit"
  // and confirms receipt — reusing the dealer-portal handshake. Stock already
  // moved via the transfer above; this record is purely the acknowledgement.
  const reqName = entry.name.replace(/^SE-/, "DA-");
  const req = await prisma.itemRequest.create({
    data: {
      name: reqName,
      channel: "DEALER",
      status: "FULFILLED",
      dealerId: input.dealerId,
      sourceWarehouseId: from.id,
      targetWarehouseId: toWarehouseId,
      purpose: "Sell to dealer / distributor",
      requestedBy: by ?? null,
      fulfilledAt: new Date(),
      fulfilmentEntryNo: entry.name,
      remarks: input.remarks?.trim() || `Distributor allocation to ${child.name}`,
      lines: {
        create: lines.map((l) => ({
          itemId: l.itemId,
          requestedQty: Number(l.qty),
          approvedQty: Number(l.qty),
          fulfilledQty: Number(l.qty),
        })),
      },
    },
  });

  await notifyDealer(input.dealerId, {
    title: `Stock allocated · ${req.name}`,
    message: `Your distributor allocated stock to you — in transit. Confirm receipt once it arrives.`,
    href: `/portal/requests/${req.id}`,
  });
  return { id: entry.id, name: req.name };
}
