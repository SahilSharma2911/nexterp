import { completeBookingsForVehicle } from "@/lib/services/crm-sales";
import type { Prisma, VehicleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { postGL, getAccountId } from "@/lib/gl";
import { postStockLedger } from "@/lib/stock-ledger";
import { activateWarrantyOnDelivery } from "@/lib/services/warranty-registrations";
import { notify } from "@/lib/services/notifications";
import { SALE_COVERAGE } from "@/lib/services/warranty-eligibility";
import { paymentState } from "@/lib/booking-payments";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// A dealer / distributor login only sees personally-addressed or "system"
// notices — so address each of the party's users directly. Used to keep a
// dealer/distributor in the loop as a vehicle moves through its lifecycle.
async function notifyHolder(
  dealerId: string | null | undefined,
  n: { title: string; message: string; vehicleId: string },
): Promise<void> {
  if (!dealerId) return;
  const users = await prisma.user.findMany({
    where: { dealerId, disabled: false },
    select: { id: true },
  });
  for (const u of users) {
    await notify({
      area: "system",
      event: "DEALER_VEHICLE_UPDATE",
      title: n.title,
      message: n.message,
      severity: "INFO",
      entityType: "Vehicle",
      entityId: n.vehicleId,
      href: "/portal",
      recipientUserId: u.id,
    });
  }
}

// VIN + model for a notification message.
async function vehicleLabel(id: string): Promise<string> {
  const v = await prisma.vehicle.findUnique({
    where: { id },
    select: { vin: true, model: true },
  });
  return v ? `${v.model} (${v.vin})` : "A vehicle";
}
import type {
  AllocateValues,
  DeliverInput,
  PdiValues,
  VehicleLifecycle,
  VehicleScanResult,
} from "@/modules/dms/vehicles/lifecycle-schema";

// Resolve a scanned VIN (or barcode) to a vehicle summary for the scan station.
export async function vehicleByVin(
  code: string,
): Promise<VehicleScanResult | null> {
  const c = code.trim();
  if (!c) return null;
  const v = await prisma.vehicle.findFirst({
    where: { vin: { equals: c, mode: "insensitive" } },
    select: {
      id: true,
      vin: true,
      model: true,
      variant: true,
      status: true,
      imageUrl: true,
      dealer: { select: { name: true } },
    },
  });
  if (!v) return null;
  return {
    id: v.id,
    vin: v.vin,
    model: v.model,
    variant: v.variant,
    status: v.status,
    dealerName: v.dealer?.name ?? null,
    imageUrl: v.imageUrl,
  };
}

async function requireStage(id: string, stage: VehicleStatus, action: string) {
  const v = await prisma.vehicle.findUnique({
    where: { id },
    select: { id: true, status: true, warehouseId: true, dealerId: true },
  });
  if (!v) throw new Error("Vehicle not found");
  if (v.status !== stage)
    throw new Error(
      `Can't ${action} — vehicle must be at the "${stage}" stage (it's "${v.status}").`,
    );
  return v;
}

function logEvent(
  tx: Prisma.TransactionClient,
  p: {
    vehicleId: string;
    stage: VehicleStatus;
    note?: string;
    dealerId?: string | null;
    warehouseId?: string | null;
    by?: string | null;
  },
) {
  return tx.vehicleEvent.create({
    data: {
      vehicleId: p.vehicleId,
      stage: p.stage,
      note: p.note?.trim() || null,
      dealerId: p.dealerId ?? null,
      warehouseId: p.warehouseId ?? null,
      byUser: p.by ?? null,
    },
  });
}

export async function allocateVehicle(
  id: string,
  values: AllocateValues,
  by?: string | null,
) {
  await requireStage(id, "IN_STOCK", "allocate");
  // Only an active dealership can be sent stock (the picker hides the rest).
  const dealer = await prisma.dealer.findUnique({
    where: { id: values.dealerId },
    select: { disabled: true },
  });
  if (!dealer) throw new Error("Dealer not found");
  if (dealer.disabled)
    throw new Error("This dealer isn't active yet — approve and activate it first.");
  await prisma.$transaction(async (tx) => {
    await tx.vehicle.update({
      where: { id },
      data: {
        status: "ALLOCATED",
        dealerId: values.dealerId,
        // Only overwrite the attached plan when one is supplied, so re-allocating
        // doesn't wipe a plan set elsewhere.
        ...(values.warrantyPlanId !== undefined
          ? { warrantyPlanId: values.warrantyPlanId || null }
          : {}),
        ...(values.allocationBatch ? { allocationBatch: values.allocationBatch } : {}),
      },
    });
    await logEvent(tx, {
      vehicleId: id,
      stage: "ALLOCATED",
      note: values.note,
      dealerId: values.dealerId,
      by,
    });
  });
  await notifyHolder(values.dealerId, {
    title: "Vehicle allocated to you",
    message: `${await vehicleLabel(id)} has been allocated to you — it'll be dispatched shortly.`,
    vehicleId: id,
  });
}

type DispatchInfo = {
  note?: string;
  transporter?: string;
  dispatchVehicleNo?: string;
  dispatchDocketNo?: string;
  ewayBillNo?: string;
  dispatchDate?: string;
  expectedArrival?: string;
};

export async function dispatchVehicle(
  id: string,
  info: DispatchInfo | string | undefined,
  by?: string | null,
) {
  // Backward-compatible: a bare string is treated as the note.
  const d: DispatchInfo = typeof info === "string" ? { note: info } : (info ?? {});
  const s = (x?: string) => (x?.trim() ? x.trim() : null);
  const v = await requireStage(id, "ALLOCATED", "dispatch");
  // A warranty plan must be attached before the unit leaves for the dealer /
  // distributor — it's locked in at allocation and carried through to delivery.
  const veh = await prisma.vehicle.findUnique({
    where: { id },
    select: { warrantyPlanId: true },
  });
  if (!veh?.warrantyPlanId)
    throw new Error(
      "Attach a warranty plan before dispatching this vehicle to the dealer / distributor.",
    );
  // One-line logistics summary so it reads nicely on every timeline.
  const bits = [
    s(d.transporter) && `via ${s(d.transporter)}`,
    s(d.dispatchVehicleNo) && `truck ${s(d.dispatchVehicleNo)}`,
    s(d.dispatchDocketNo) && `LR ${s(d.dispatchDocketNo)}`,
    s(d.ewayBillNo) && `e-way ${s(d.ewayBillNo)}`,
    d.expectedArrival && `ETA ${d.expectedArrival}`,
  ].filter(Boolean);
  const note =
    [s(d.note), bits.length ? `Dispatched ${bits.join(" · ")}` : null]
      .filter(Boolean)
      .join(" — ") || undefined;

  await prisma.$transaction(async (tx) => {
    await tx.vehicle.update({
      where: { id },
      data: {
        status: "IN_TRANSIT",
        transporter: s(d.transporter),
        dispatchVehicleNo: s(d.dispatchVehicleNo),
        dispatchDocketNo: s(d.dispatchDocketNo),
        ewayBillNo: s(d.ewayBillNo),
        dispatchDate: d.dispatchDate ? new Date(d.dispatchDate) : new Date(),
        expectedArrival: d.expectedArrival ? new Date(d.expectedArrival) : null,
      },
    });
    await logEvent(tx, {
      vehicleId: id,
      stage: "IN_TRANSIT",
      note,
      dealerId: v.dealerId,
      by,
    });
  });
  await notifyHolder(v.dealerId, {
    title: "Vehicle in transit to you",
    message: `${await vehicleLabel(id)} has been dispatched and is on its way — confirm receipt once it arrives.`,
    vehicleId: id,
  });
}

// Dispatch every still-ALLOCATED unit in this unit's consignment batch together,
// with one set of logistics. Falls back to just this unit if it has no batch.
export async function dispatchAllocationBatch(
  vehicleId: string,
  info: DispatchInfo,
  by?: string | null,
): Promise<{ count: number }> {
  const v = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { allocationBatch: true },
  });
  const ids = v?.allocationBatch
    ? (
        await prisma.vehicle.findMany({
          where: { allocationBatch: v.allocationBatch, status: "ALLOCATED" },
          select: { id: true },
        })
      ).map((x) => x.id)
    : [vehicleId];
  // Make sure the triggering unit is included (and de-dupe).
  const unique = Array.from(new Set([vehicleId, ...ids]));
  for (const id of unique) await dispatchVehicle(id, info, by);
  return { count: unique.length };
}

export async function receiveVehicleAtDealer(
  id: string,
  note: string | undefined,
  by?: string | null,
) {
  const v = await requireStage(id, "IN_TRANSIT", "receive");
  // A distributor is an intermediate hop — receiving there lands the unit at
  // AT_DISTRIBUTOR (it still has to be forwarded on to one of its dealers). A
  // normal dealer is the end of the inbound journey → AT_DEALER.
  const holder = v.dealerId
    ? await prisma.dealer.findUnique({
        where: { id: v.dealerId },
        select: { partyType: true },
      })
    : null;
  const stage: VehicleStatus =
    holder?.partyType === "DISTRIBUTOR" ? "AT_DISTRIBUTOR" : "AT_DEALER";
  await prisma.$transaction(async (tx) => {
    await tx.vehicle.update({ where: { id }, data: { status: stage } });
    await logEvent(tx, { vehicleId: id, stage, note, dealerId: v.dealerId, by });
  });
}

// Distributor forwards an at-distributor unit on to one of its own dealers:
// back to ALLOCATED (now against the child dealer), then the usual dispatch →
// receive → PDI → deliver continues the journey to the final dealer.
export async function forwardVehicleToDealer(
  id: string,
  values: { dealerId: string; note?: string },
  by?: string | null,
) {
  const v = await requireStage(id, "AT_DISTRIBUTOR", "allocate to dealer");
  const child = await prisma.dealer.findFirst({
    where: { id: values.dealerId, parentDistributorId: v.dealerId ?? undefined },
    select: { id: true },
  });
  if (!child)
    throw new Error("Pick a dealer that belongs to this distributor.");
  await prisma.$transaction(async (tx) => {
    await tx.vehicle.update({
      where: { id },
      data: { status: "ALLOCATED", dealerId: values.dealerId },
    });
    await logEvent(tx, {
      vehicleId: id,
      stage: "ALLOCATED",
      note: values.note,
      dealerId: values.dealerId,
      by,
    });
  });
  await notifyHolder(values.dealerId, {
    title: "Vehicle allocated to you",
    message: `Your distributor allocated ${await vehicleLabel(id)} to you — it'll be dispatched shortly.`,
    vehicleId: id,
  });
}

// Records the PDI; only a full pass advances the vehicle to PDI_DONE.
export async function recordPdi(
  id: string,
  values: PdiValues,
  by?: string | null,
): Promise<{ result: "PASS" | "FAIL" }> {
  const v = await requireStage(id, "AT_DEALER", "run PDI");
  const passed = values.items.every((i) => i.ok);
  await prisma.$transaction(async (tx) => {
    await tx.vehicleInspection.create({
      data: {
        vehicleId: id,
        inspector: values.inspector?.trim() || by || null,
        result: passed ? "PASS" : "FAIL",
        note: values.note?.trim() || null,
        items: {
          create: values.items.map((i) => ({
            label: i.label,
            ok: i.ok,
            note: i.note?.trim() || null,
          })),
        },
      },
    });
    if (passed) {
      await tx.vehicle.update({ where: { id }, data: { status: "PDI_DONE" } });
      await logEvent(tx, {
        vehicleId: id,
        stage: "PDI_DONE",
        note: "PDI passed",
        dealerId: v.dealerId,
        by,
      });
    } else {
      await logEvent(tx, {
        vehicleId: id,
        stage: "AT_DEALER",
        note: "PDI failed — re-inspection required",
        dealerId: v.dealerId,
        by,
      });
    }
  });
  return { result: passed ? "PASS" : "FAIL" };
}

// Revenue accounts for a sale: prefer the dedicated one, fall back to "Sales".
async function incomeAccountId(
  tx: Prisma.TransactionClient,
  preferred: string,
): Promise<string> {
  const a =
    (await tx.account.findFirst({ where: { accountName: preferred } })) ??
    (await tx.account.findFirst({ where: { accountName: "Sales" } }));
  if (!a)
    throw new Error(
      `No "${preferred}" or "Sales" account — seed the chart of accounts first`,
    );
  return a.id;
}

export async function deliverVehicle(
  id: string,
  values: DeliverInput,
  by?: string | null,
) {
  const v = await requireStage(id, "PDI_DONE", "deliver");
  // A vehicle sold through a CRM booking can't go out until the buyer's KYC is
  // complete (documents uploaded on the booking). Direct ERP sales have no booking.
  const pendingKyc = await prisma.booking.findFirst({
    where: { vehicleId: id, status: { notIn: ["CANCELLED", "COMPLETED"] }, kycStatus: { not: "VERIFIED" } },
    select: { name: true },
  });
  if (pendingKyc)
    throw new Error(`Can't deliver — complete the buyer's KYC on booking ${pendingKyc.name} first (upload the ID and address proof and mark it complete).`);
  // …and until its Payment & finance step is done as staff marked it (status,
  // loan, DO), unless a dealer owner / manager allowed delivery with a reason.
  const open = await prisma.booking.findMany({
    where: { vehicleId: id, status: { notIn: ["CANCELLED", "COMPLETED"] } },
    select: {
      name: true, amount: true, paymentMode: true, paymentStatus: true, financeStatus: true, loanAmount: true,
      doNumber: true, paymentOverrideAt: true,
      payments: { where: { voidedAt: null }, select: { payer: true, kind: true, amount: true } },
    },
  });
  for (const b of open) {
    const block = paymentState(b).deliveryBlock;
    if (block) throw new Error(`Can't deliver — booking ${b.name}: ${block}. A dealer owner / manager can allow delivery on the booking page.`);
  }
  const customer = values.customerName.trim();
  const accessories = (values.accessories ?? []).map((a) => ({
    itemId: a.itemId,
    qty: a.qty,
    rate: a.rate,
    amount: round2(a.qty * a.rate),
  }));
  const accTotal = round2(accessories.reduce((s, a) => s + a.amount, 0));

  await prisma.$transaction(async (tx) => {
    const veh = await tx.vehicle.findUnique({
      where: { id },
      select: {
        vin: true,
        sellingRate: true,
        itemId: true,
        warehouseId: true,
        stockPosted: true,
      },
    });
    const price = Number(veh?.sellingRate ?? 0);

    // Pre-fit accessories (added before delivery) are replaced by the final
    // delivered list — stock + GL happen once here, at the sale.
    await tx.vehicleAccessory.deleteMany({ where: { vehicleId: id } });

    await tx.vehicle.update({
      where: { id },
      data: {
        status: "DELIVERED",
        customerId: values.customerId || null,
        customerName: customer,
        deliveredAt: new Date(),
        // Lock in the warranty plan chosen at the sale — the post-commit
        // auto-register reads this to issue the certificate. Only overwrite when
        // supplied (internal/legacy callers may omit and fall back to factory).
        ...(values.warrantyPlanId
          ? { warrantyPlanId: values.warrantyPlanId }
          : {}),
        accessories: { create: accessories },
      },
    });

    // The vehicle itself leaves company stock at delivery — reverse the +1 that
    // was posted when it entered stock, so the model item's value drops by one.
    if (veh?.stockPosted && veh.itemId && veh.warehouseId) {
      await postStockLedger(tx, {
        itemId: veh.itemId,
        warehouseId: veh.warehouseId,
        actualQty: -1,
        allowNegative: true,
        voucherType: "Vehicle",
        voucherNo: veh.vin,
        postingAt: new Date(),
      });
      await tx.vehicle.update({ where: { id }, data: { stockPosted: false } });
    }

    // Issue the accessories from the vehicle's warehouse (core stock ledger).
    if (accessories.length && v.warehouseId) {
      for (const a of accessories) {
        await postStockLedger(tx, {
          itemId: a.itemId,
          warehouseId: v.warehouseId,
          actualQty: -a.qty,
          voucherType: "Vehicle Delivery",
          voucherNo: veh!.vin,
          postingAt: new Date(),
        });
      }
    }

    // Post the sale to the GL: Debtors Dr total / Vehicle Sales + Accessory
    // Sales Cr — same revenue-posting pattern as Job Cards.
    const total = round2(price + accTotal);
    if (total > 0) {
      const debtors = await getAccountId(tx, "Debtors");
      const lines: { accountId: string; debit?: number; credit?: number }[] = [
        { accountId: debtors, debit: total },
      ];
      if (price > 0)
        lines.push({ accountId: await incomeAccountId(tx, "Vehicle Sales"), credit: price });
      if (accTotal > 0)
        lines.push({ accountId: await incomeAccountId(tx, "Accessory Sales"), credit: accTotal });
      await postGL(tx, {
        lines,
        voucherType: "Vehicle Delivery",
        voucherNo: veh!.vin,
        postingAt: new Date(),
        againstParty: customer,
      });
    }

    await logEvent(tx, {
      vehicleId: id,
      stage: "DELIVERED",
      note:
        values.note ||
        (total > 0
          ? `Handed over to ${customer} · sale posted to the ledger`
          : `Handed over to ${customer}`),
      dealerId: v.dealerId,
      by,
    });
  });

  // Warranty: honour the global auto-register setting — issue the attached
  // plan's certificate, or activate default coverage, or (manual mode) leave it
  // for staff. Best-effort: the sale is already committed above.
  await activateWarrantyOnDelivery(id).catch(() => {});

  // CRM: the booking this vehicle was allocated to completes and its lead
  // converts (idempotent; never fails the delivery itself).
  await completeBookingsForVehicle(id).catch(() => {});
}

// Fit an accessory onto a vehicle at any stage before delivery. Recorded on the
// vehicle only — stock is issued and revenue posted later, at delivery.
// Pre-fit accessories are a Seeka-side planning list, only editable while the
// unit is still in our hands. Once it's dispatched (IN_TRANSIT onward) it has
// left — the dealer finalises and bills accessories at delivery — so staff can
// no longer change the list. Mutating it post-dispatch would silently alter what
// gets billed and stock-issued at delivery, so this is a hard server guard.
function assertAccessoriesEditable(status: VehicleStatus) {
  if (status !== "IN_STOCK" && status !== "ALLOCATED")
    throw new Error(
      "Accessories can only be changed before dispatch — the dealer finalises them at delivery.",
    );
}

export async function addVehicleAccessory(
  id: string,
  v: { itemId: string; qty: number; rate: number },
) {
  const veh = await prisma.vehicle.findUnique({
    where: { id },
    select: { status: true },
  });
  if (!veh) throw new Error("Vehicle not found");
  assertAccessoriesEditable(veh.status);
  await prisma.vehicleAccessory.create({
    data: {
      vehicleId: id,
      itemId: v.itemId,
      qty: v.qty,
      rate: v.rate,
      amount: round2(v.qty * v.rate),
    },
  });
}

export async function removeVehicleAccessory(id: string, accessoryId: string) {
  const veh = await prisma.vehicle.findUnique({
    where: { id },
    select: { status: true },
  });
  if (!veh) throw new Error("Vehicle not found");
  assertAccessoriesEditable(veh.status);
  await prisma.vehicleAccessory.deleteMany({
    where: { id: accessoryId, vehicleId: id },
  });
}

export async function getVehicleLifecycle(
  id: string,
): Promise<VehicleLifecycle | null> {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    select: {
      status: true,
      model: true,
      createdAt: true,
      warrantyPlanId: true,
      dealerId: true,
      allocationBatch: true,
      dealer: { select: { id: true, name: true, partyType: true } },
    },
  });
  if (!vehicle) return null;

  // Consignment: other units from the same allocation batch still ALLOCATED
  // (ready to ship together). Lets the dispatch modal offer "dispatch all".
  const batchAllocatedCount = vehicle.allocationBatch
    ? await prisma.vehicle.count({
        where: { allocationBatch: vehicle.allocationBatch, status: "ALLOCATED" },
      })
    : 0;

  // FIFO signal for this unit: how many in-stock units of the same model were
  // received before it (so the allocate screen can flag an out-of-order pick
  // instead of just printing the rule as a tip).
  let fifo: { olderInStock: number; isOldest: boolean } | null = null;
  let suggestedDealer: { id: string; name: string; requestName: string; priority: number } | null =
    null;
  if (vehicle.status === "IN_STOCK") {
    const olderInStock = await prisma.vehicle.count({
      where: {
        status: "IN_STOCK",
        model: vehicle.model,
        createdAt: { lt: vehicle.createdAt },
      },
    });
    fifo = { olderInStock, isOldest: olderInStock === 0 };

    // Who's waiting for this model? Suggest the top open request (same order as
    // the FIFO engine: highest priority, then oldest request).
    const req = await prisma.allocationRequest.findFirst({
      where: { model: vehicle.model, status: { in: ["PENDING", "PARTIAL"] } },
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
      select: { name: true, priority: true, dealer: { select: { id: true, name: true } } },
    });
    if (req?.dealer) {
      suggestedDealer = {
        id: req.dealer.id,
        name: req.dealer.name,
        requestName: req.name,
        priority: req.priority,
      };
    }
  }

  const [events, inspections, accRows] = await Promise.all([
    prisma.vehicleEvent.findMany({
      where: { vehicleId: id },
      orderBy: { at: "desc" },
    }),
    prisma.vehicleInspection.findMany({
      where: { vehicleId: id },
      orderBy: { createdAt: "desc" },
      include: { items: true },
    }),
    prisma.vehicleAccessory.findMany({ where: { vehicleId: id } }),
  ]);

  // Resolve accessory item codes/names (loose ref to core Item).
  const accItemIds = [...new Set(accRows.map((a) => a.itemId))];
  const items = accItemIds.length
    ? await prisma.item.findMany({
        where: { id: { in: accItemIds } },
        select: { id: true, itemCode: true, itemName: true },
      })
    : [];
  const itemMap = new Map(items.map((i) => [i.id, i]));

  // Resolve dealer + warehouse names referenced by the events.
  const dealerIds = [...new Set(events.map((e) => e.dealerId).filter(Boolean))] as string[];
  const whIds = [...new Set(events.map((e) => e.warehouseId).filter(Boolean))] as string[];
  const [dealers, warehouses] = await Promise.all([
    dealerIds.length
      ? prisma.dealer.findMany({ where: { id: { in: dealerIds } }, select: { id: true, name: true } })
      : [],
    whIds.length
      ? prisma.warehouse.findMany({ where: { id: { in: whIds } }, select: { id: true, warehouseName: true } })
      : [],
  ]);
  const dealerMap = new Map(dealers.map((d) => [d.id, d.name]));
  const whMap = new Map(warehouses.map((w) => [w.id, w.warehouseName]));

  // Distributor-hop awareness: a unit is "via distributor" if it's held by one
  // now or has passed through one. pastDistributor positions the second leg of
  // the stepper. When currently at a distributor, surface its child dealers so
  // the panel can offer "Allocate to dealer".
  const currentIsDistributor = vehicle.dealer?.partyType === "DISTRIBUTOR";
  const distEvent = events.find((e) => e.stage === "AT_DISTRIBUTOR");
  const pastDistributor = !!distEvent;
  const viaDistributor = currentIsDistributor || pastDistributor;
  const distributorName = currentIsDistributor
    ? (vehicle.dealer?.name ?? null)
    : distEvent?.dealerId
      ? (dealerMap.get(distEvent.dealerId) ?? null)
      : null;
  const childDealers =
    currentIsDistributor && vehicle.dealerId
      ? (
          await prisma.dealer.findMany({
            where: { parentDistributorId: vehicle.dealerId, disabled: false },
            orderBy: { name: "asc" },
            select: { id: true, name: true },
          })
        ).map((d) => ({ id: d.id, name: d.name }))
      : [];

  return {
    stage: vehicle.status,
    dealerName: vehicle.dealer?.name ?? null,
    warrantyPlanId: vehicle.warrantyPlanId,
    allocationBatch: vehicle.allocationBatch,
    batchAllocatedCount,
    viaDistributor,
    pastDistributor,
    distributorName,
    childDealers,
    fifo,
    suggestedDealer,
    timeline: events.map((e) => ({
      id: e.id,
      stage: e.stage,
      note: e.note,
      dealer: e.dealerId ? (dealerMap.get(e.dealerId) ?? null) : null,
      warehouse: e.warehouseId ? (whMap.get(e.warehouseId) ?? null) : null,
      byUser: e.byUser,
      at: e.at.toISOString(),
    })),
    inspections: inspections.map((ins) => ({
      id: ins.id,
      inspector: ins.inspector,
      result: ins.result,
      note: ins.note,
      createdAt: ins.createdAt.toISOString(),
      items: ins.items.map((it) => ({ label: it.label, ok: it.ok, note: it.note })),
    })),
    accessories: accRows.map((a) => ({
      id: a.id,
      itemId: a.itemId,
      itemCode: itemMap.get(a.itemId)?.itemCode ?? "—",
      itemName: itemMap.get(a.itemId)?.itemName ?? "",
      qty: a.qty,
      rate: Number(a.rate),
      amount: Number(a.amount),
    })),
  };
}
