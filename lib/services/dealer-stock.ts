import { prisma } from "@/lib/prisma";
import { listDealerReturns } from "./dealer-returns";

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
  qty: number;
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
  // Allocations still in the pipeline — raised from the allocation/sale form but
  // not yet fulfilled (pending approval / approved). Shown with their status so
  // the whole lifecycle lives on this tab, not buried under generic Requests.
  const openReqs = await prisma.itemRequest.findMany({
    where: {
      status: { in: ["PENDING", "APPROVED", "PARTIALLY_APPROVED"] },
      channel: { in: ["DEALER", "DISTRIBUTOR"] },
      purpose: { in: ["Sell to dealer", "Allocate to dealer"] },
      ...(dealerId ? { dealerId } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      dealer: { select: { name: true } },
      sourceWarehouse: { select: { warehouseName: true } },
      lines: { select: { requestedQty: true, item: { select: { itemName: true } } } },
    },
  });
  const openRows: DealerAllocationRow[] = openReqs.map((r) => {
    const first = r.lines[0];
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
      status: r.status,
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
      stockValue: Number(b.stockValue),
    }))
    .sort(
      (a, b) =>
        a.dealerName.localeCompare(b.dealerName) ||
        a.itemCode.localeCompare(b.itemCode),
    );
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
