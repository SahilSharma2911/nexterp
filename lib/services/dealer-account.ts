import { prisma } from "@/lib/prisma";

// The dealer-portal "Account" statement — a running passbook that consolidates
// everything the dealer took in (stock received from Seeka / distributor) and
// everything that went out (sold to customers, returned upstream), with a
// running balance. Incoming stock is valued at the dealer / transfer price
// (Item.dealerPrice); sales at their actual sale amount.
//
// Dealer-safe by construction: it only ever uses the dealer's own stock entries,
// their own DealerSale rows and their own vehicles — never Seeka's cost or GL.

const round2 = (n: number) => Math.round(n * 100) / 100;

export type DealerAccountEntry = {
  id: string;
  at: string;
  kind: "RECEIVED" | "SOLD" | "RETURNED";
  label: string;
  detail: string | null;
  amount: number; // signed — positive for received, negative for sold / returned
  balanceAfter: number;
};

export type DealerAccountStatement = {
  entries: DealerAccountEntry[]; // newest first
  totalReceived: number;
  totalSold: number;
  totalReturned: number;
  balance: number;
};

// Vehicle statuses that mean the unit has actually reached this holder (so it
// counts as "received") — incoming / in-transit units don't count yet.
const RECEIVED_VEHICLE_STATUSES = ["AT_DEALER", "PDI_DONE", "DELIVERED", "AT_DISTRIBUTOR"] as const;

export async function getDealerAccountStatement(
  dealerId: string,
): Promise<DealerAccountStatement> {
  type Raw = {
    at: Date;
    kind: DealerAccountEntry["kind"];
    label: string;
    detail: string | null;
    amount: number;
  };
  const raw: Raw[] = [];

  // ── Parts & accessories: stock entries touching the dealer's warehouses ──────
  const ses = await prisma.stockEntry.findMany({
    where: {
      status: "SUBMITTED",
      purpose: { in: ["MATERIAL_TRANSFER", "MATERIAL_ISSUE"] },
      OR: [{ toWarehouse: { dealerId } }, { fromWarehouse: { dealerId } }],
    },
    orderBy: { postingAt: "asc" },
    include: {
      items: { select: { itemId: true, qty: true } },
      fromWarehouse: { select: { dealerId: true, dealer: { select: { name: true } } } },
      toWarehouse: { select: { dealerId: true, dealer: { select: { name: true } } } },
    },
  });

  // Dealer / transfer price + type for every item that moved.
  const seItemIds = [...new Set(ses.flatMap((s) => s.items.map((i) => i.itemId)))];
  const items = seItemIds.length
    ? await prisma.item.findMany({
        where: { id: { in: seItemIds } },
        select: { id: true, dealerPrice: true, operationalType: true },
      })
    : [];
  const priceOf = new Map(items.map((i) => [i.id, Number(i.dealerPrice)]));
  const typeOf = new Map(items.map((i) => [i.id, i.operationalType]));

  for (const se of ses) {
    const inbound = se.toWarehouse?.dealerId === dealerId;
    const outbound = se.fromWarehouse?.dealerId === dealerId;
    if (inbound === outbound) continue; // self-transfer or unrelated — skip
    // Value non-vehicle lines only; vehicles are accounted via the vehicle table.
    const value = se.items.reduce(
      (s, l) =>
        typeOf.get(l.itemId) === "FINISHED_GOOD"
          ? s
          : s + l.qty * (priceOf.get(l.itemId) ?? 0),
      0,
    );
    if (value <= 0) continue;
    if (inbound) {
      const from = se.fromWarehouse?.dealer?.name ?? "Seeka";
      raw.push({
        at: se.postingAt,
        kind: "RECEIVED",
        label: `Received from ${from}`,
        detail: se.name,
        amount: round2(value),
      });
    } else {
      const toName = se.toWarehouse?.dealer?.name ?? "Seeka";
      raw.push({
        at: se.postingAt,
        kind: "RETURNED",
        label: se.toWarehouse?.dealerId ? `Sent to ${toName}` : `Returned to ${se.toWarehouseId ? toName : "write-off"}`,
        detail: se.name,
        amount: -round2(value),
      });
    }
  }

  // ── Parts & accessories sold to customers (counter sales) ────────────────────
  const sales = await prisma.dealerSale.findMany({
    where: { dealerId },
    orderBy: { soldAt: "asc" },
  });
  const saleItemIds = [...new Set(sales.map((s) => s.itemId))];
  const saleItems = saleItemIds.length
    ? await prisma.item.findMany({
        where: { id: { in: saleItemIds } },
        select: { id: true, itemName: true },
      })
    : [];
  const nameOf = new Map(saleItems.map((i) => [i.id, i.itemName]));
  for (const s of sales) {
    raw.push({
      at: s.soldAt,
      kind: "SOLD",
      label: `Sold to ${s.customerName}`,
      detail: nameOf.get(s.itemId) ?? null,
      amount: -round2(Number(s.amount)),
    });
  }

  // ── Vehicles: received from Seeka / distributor, and delivered to customers ──
  const vehicles = await prisma.vehicle.findMany({
    where: { dealerId, status: { in: [...RECEIVED_VEHICLE_STATUSES] } },
    select: {
      id: true,
      model: true,
      variant: true,
      vin: true,
      purchaseRate: true,
      sellingRate: true,
      status: true,
      deliveredAt: true,
      customerName: true,
      createdAt: true,
    },
  });
  const vids = vehicles.map((v) => v.id);
  // First event at this dealer ≈ when the unit was received here.
  const recvEvents = vids.length
    ? await prisma.vehicleEvent.findMany({
        where: { vehicleId: { in: vids }, dealerId },
        orderBy: { at: "asc" },
        select: { vehicleId: true, at: true },
      })
    : [];
  const recvAt = new Map<string, Date>();
  for (const e of recvEvents) if (!recvAt.has(e.vehicleId)) recvAt.set(e.vehicleId, e.at);
  // Accessories billed on each delivered vehicle add to the sale value.
  const accs = vids.length
    ? await prisma.vehicleAccessory.findMany({
        where: { vehicleId: { in: vids } },
        select: { vehicleId: true, amount: true },
      })
    : [];
  const accByVeh = new Map<string, number>();
  for (const a of accs)
    accByVeh.set(a.vehicleId, (accByVeh.get(a.vehicleId) ?? 0) + Number(a.amount));

  for (const v of vehicles) {
    const desc = `${v.model}${v.variant ? ` · ${v.variant}` : ""} · ${v.vin}`;
    const purchase = Number(v.purchaseRate);
    if (purchase > 0) {
      raw.push({
        at: recvAt.get(v.id) ?? v.createdAt,
        kind: "RECEIVED",
        label: "Received vehicle",
        detail: desc,
        amount: round2(purchase),
      });
    }
    if (v.status === "DELIVERED" && v.deliveredAt) {
      const amt = round2(Number(v.sellingRate) + (accByVeh.get(v.id) ?? 0));
      if (amt > 0)
        raw.push({
          at: v.deliveredAt,
          kind: "SOLD",
          label: `Delivered to ${v.customerName ?? "customer"}`,
          detail: desc,
          amount: -amt,
        });
    }
  }

  // ── Chronological running balance (oldest → newest), shown newest first ──────
  raw.sort((a, b) => +a.at - +b.at);
  let bal = 0;
  const entries: DealerAccountEntry[] = raw.map((e, i) => {
    bal = round2(bal + e.amount);
    return {
      id: String(i),
      at: e.at.toISOString(),
      kind: e.kind,
      label: e.label,
      detail: e.detail,
      amount: e.amount,
      balanceAfter: bal,
    };
  });

  const totalReceived = round2(
    entries.filter((e) => e.kind === "RECEIVED").reduce((s, e) => s + e.amount, 0),
  );
  const totalSold = round2(
    entries.filter((e) => e.kind === "SOLD").reduce((s, e) => s - e.amount, 0),
  );
  const totalReturned = round2(
    entries.filter((e) => e.kind === "RETURNED").reduce((s, e) => s - e.amount, 0),
  );

  entries.reverse();
  return { entries, totalReceived, totalSold, totalReturned, balance: bal };
}
