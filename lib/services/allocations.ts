import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";
import { isProductionStore } from "@/features/warehouses/schema";
import { createStockEntry, submitStockEntry } from "./stock-entry";
import { visibleStoreIds } from "./production-stores";
import { MFG_REQUEST_TAG } from "./purchase-requisition";

// A direct allocation is a Super-Admin pushing materials straight into a team's
// production store, bypassing the request/approval flow a team would normally
// use. Under the hood it's a posted Material Transfer (source → team store),
// tagged referenceNo = "ALLOCATION" so it's distinguishable from other transfers.
const ALLOCATION_TAG = "ALLOCATION";
// A return is the reverse: a team sends materials back out of its store (excess,
// damaged, wrong item, or for replacement). Also a posted Material Transfer,
// tagged RETURN so it's distinct from allocations and request-grants.
const RETURN_TAG = "RETURN";

export const RETURN_REASONS = [
  "Excess / unused",
  "Damaged / defective",
  "Wrong item",
  "Replacement needed",
] as const;

// Damaged / for-replacement stock is written off — it leaves inventory for good
// (a Material Issue), it does NOT go back to a warehouse as usable stock. Good
// stock (excess / wrong item) is transferred back.
export const WRITE_OFF_REASONS: readonly string[] = [
  "Damaged / defective",
  "Replacement needed",
];
export const isWriteOffReason = (reason: string) =>
  WRITE_OFF_REASONS.includes(reason.trim());

// A return is raised as a DRAFT stock entry; Stock/Admin accepts (submits) or
// rejects (cancels) it. We surface those as friendly statuses.
const RETURN_STATUS: Record<string, string> = {
  DRAFT: "Pending",
  SUBMITTED: "Accepted",
  CANCELLED: "Rejected",
};

export type ManufacturingRequestRow = {
  id: string;
  name: string;
  status: string;
  teamName: string | null;
  storeName: string | null;
  sourceWarehouse: string;
  lineCount: number;
  requestedQty: number;
  requestedBy: string | null;
  decidedBy: string | null;
  createdAt: string;
};

// The MANUFACTURING-channel material requests, tagged with which production team
// they're for (the target store's department). Scoped like allocations: a team
// user sees only requests into their own store; Admin/Director see all.
export async function manufacturingRequests(
  s: SessionUser | null = null,
): Promise<ManufacturingRequestRow[]> {
  const scope = await visibleStoreIds(s);
  if (scope !== null && scope.length === 0) return [];
  const rows = await prisma.itemRequest.findMany({
    where: {
      channel: "MANUFACTURING",
      ...(scope ? { targetWarehouseId: { in: scope } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: {
      id: true,
      name: true,
      status: true,
      requestedBy: true,
      decidedBy: true,
      createdAt: true,
      sourceWarehouse: { select: { warehouseName: true } },
      targetWarehouse: {
        select: {
          warehouseName: true,
          departments: { select: { name: true }, take: 1 },
        },
      },
      lines: { select: { requestedQty: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    teamName: r.targetWarehouse?.departments[0]?.name ?? null,
    storeName: r.targetWarehouse?.warehouseName ?? null,
    sourceWarehouse: r.sourceWarehouse.warehouseName,
    lineCount: r.lines.length,
    requestedQty: r.lines.reduce((sum, l) => sum + l.requestedQty, 0),
    requestedBy: r.requestedBy ?? null,
    decidedBy: r.decidedBy ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

export type AllocationTarget = {
  departmentId: string;
  departmentName: string;
  accessRole: string;
  warehouseId: string;
  warehouseName: string;
};

// The teams you can allocate to / request for: departments that own a
// production (WIP) store. With onlyMine, scoped to the session's own team(s)
// (so a production user's request form pre-selects their team).
export async function allocationTargets(
  session: SessionUser | null = null,
  onlyMine = false,
): Promise<AllocationTarget[]> {
  const depts = await prisma.department.findMany({
    where: { disabled: false, warehouseId: { not: null } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      accessRole: true,
      warehouse: {
        select: { id: true, warehouseName: true, warehouseType: true },
      },
    },
  });
  let list = depts
    .filter((d) => d.warehouse && isProductionStore(d.warehouse.warehouseType))
    .map((d) => ({
      departmentId: d.id,
      departmentName: d.name,
      accessRole: d.accessRole,
      warehouseId: d.warehouse!.id,
      warehouseName: d.warehouse!.warehouseName,
    }));
  if (onlyMine) {
    const scope = await visibleStoreIds(session);
    if (scope !== null) list = list.filter((t) => scope.includes(t.warehouseId));
  }
  return list;
}

export type AllocationInput = {
  departmentId: string;
  remarks?: string | null;
  lines: { itemId: string; qty: number; sourceWarehouseId: string }[];
};

// Post a direct allocation. Lines are grouped by source warehouse and each
// group becomes its own Material Transfer into the team store — so one
// allocation can draw materials from several warehouses at once. The stock
// engine enforces availability per transfer (throws if short).
export async function allocateToDepartment(
  input: AllocationInput,
  by?: string | null,
): Promise<{ entries: { id: string; name: string }[] }> {
  const dept = await prisma.department.findUnique({
    where: { id: input.departmentId },
    select: {
      name: true,
      warehouseId: true,
      warehouse: { select: { warehouseType: true } },
    },
  });
  if (!dept) throw new Error("Department not found");
  if (!dept.warehouseId || !isProductionStore(dept.warehouse?.warehouseType))
    throw new Error(`"${dept.name}" has no production store to allocate into`);
  const storeId = dept.warehouseId;

  const lines = input.lines.filter(
    (l) => l.itemId && Number(l.qty) > 0 && l.sourceWarehouseId,
  );
  if (lines.length === 0) throw new Error("Add at least one item with a quantity");

  // Group the lines by source warehouse → one transfer per source.
  const bySource = new Map<string, typeof lines>();
  for (const l of lines) {
    if (l.sourceWarehouseId === storeId)
      throw new Error("A source warehouse can't be the team's own store");
    const list = bySource.get(l.sourceWarehouseId) ?? [];
    list.push(l);
    bySource.set(l.sourceWarehouseId, list);
  }

  const entries: { id: string; name: string }[] = [];
  for (const [sourceWarehouseId, group] of bySource) {
    const entry = await createStockEntry(
      {
        purpose: "MATERIAL_TRANSFER",
        fromWarehouseId: sourceWarehouseId,
        toWarehouseId: storeId,
        remarks: input.remarks?.trim() || `Allocation to ${dept.name}`,
        items: group.map((l) => ({
          itemId: l.itemId,
          qty: Number(l.qty),
          basicRate: 0,
          isFinishedItem: false,
          note: `Allocation · ${dept.name}`,
          batchNo: "",
          batchExpiry: "",
          serials: "",
        })),
      },
      by,
    );
    // Tag it so the Allocations list can tell direct allocations apart from the
    // request-driven grants (which are also transfers into the store).
    await prisma.stockEntry.update({
      where: { id: entry.id },
      data: { referenceNo: ALLOCATION_TAG },
    });
    await submitStockEntry(entry.id);
    entries.push(entry);
  }
  return { entries };
}

export type ReturnInput = {
  departmentId: string;
  reason: string;
  remarks?: string | null;
  lines: { itemId: string; qty: number }[];
};

// A team returns materials out of its store. Good stock (excess / wrong item)
// goes back to each item's own default (home) warehouse — no manual pick.
// Damaged / for-replacement is written off (Material Issue) — gone for good.
export async function returnFromDepartment(
  input: ReturnInput,
  by?: string | null,
): Promise<{ entries: { id: string; name: string }[] }> {
  const dept = await prisma.department.findUnique({
    where: { id: input.departmentId },
    select: {
      name: true,
      warehouseId: true,
      warehouse: { select: { warehouseType: true } },
    },
  });
  if (!dept) throw new Error("Department not found");
  if (!dept.warehouseId || !isProductionStore(dept.warehouse?.warehouseType))
    throw new Error(`"${dept.name}" has no production store to return from`);
  const storeId = dept.warehouseId;
  const lines = input.lines.filter((l) => l.itemId && Number(l.qty) > 0);
  if (lines.length === 0) throw new Error("Add at least one item to return");

  const reason = input.reason?.trim() || "Excess / unused";
  const writeOff = isWriteOffReason(reason);
  const note = input.remarks?.trim();
  const remarks = `Return (${reason}) · ${dept.name}${note ? ` — ${note}` : ""}`;
  const toLine = (l: { itemId: string; qty: number }) => ({
    itemId: l.itemId,
    qty: Number(l.qty),
    basicRate: 0,
    isFinishedItem: false,
    note: `Return · ${dept.name}`,
    batchNo: "",
    batchExpiry: "",
    serials: "",
  });
  // Returns are raised as DRAFT — they move no stock until Stock/Admin accepts
  // them (submits the entry). Just tag it on create.
  const tag = async (entry: { id: string; name: string }) => {
    await prisma.stockEntry.update({
      where: { id: entry.id },
      data: { referenceNo: RETURN_TAG },
    });
    return entry;
  };

  // Written off → single Material Issue out of the store (no destination).
  if (writeOff) {
    const entry = await createStockEntry(
      {
        purpose: "MATERIAL_ISSUE",
        fromWarehouseId: storeId,
        toWarehouseId: null,
        remarks,
        items: lines.map(toLine),
      },
      by,
    );
    return { entries: [await tag(entry)] };
  }

  // Good stock → back to each item's own default warehouse (grouped).
  const items = await prisma.item.findMany({
    where: { id: { in: lines.map((l) => l.itemId) } },
    select: { id: true, itemCode: true, defaultWarehouseId: true },
  });
  const homeOf = new Map(items.map((i) => [i.id, i.defaultWarehouseId]));
  const codeOf = new Map(items.map((i) => [i.id, i.itemCode]));
  const byHome = new Map<string, typeof lines>();
  for (const l of lines) {
    const home = homeOf.get(l.itemId) ?? null;
    if (!home)
      throw new Error(
        `No default warehouse set for ${codeOf.get(l.itemId) ?? "an item"} — set one on the item to return it`,
      );
    if (home === storeId)
      throw new Error(
        `${codeOf.get(l.itemId)}'s home warehouse is the team's own store`,
      );
    const g = byHome.get(home) ?? [];
    g.push(l);
    byHome.set(home, g);
  }
  const entries: { id: string; name: string }[] = [];
  for (const [home, group] of byHome) {
    const entry = await createStockEntry(
      {
        purpose: "MATERIAL_TRANSFER",
        fromWarehouseId: storeId,
        toWarehouseId: home,
        remarks,
        items: group.map(toLine),
      },
      by,
    );
    entries.push(await tag(entry));
  }
  return { entries };
}

// Stock / Admin accepts a pending return — posts the stock movement (good stock
// back to its home warehouse, or a write-off for damaged / replacement).
export async function acceptReturn(
  id: string,
  opts?: { mode?: "scrap" | "replace"; note?: string },
  by?: string | null,
): Promise<{ id: string; name: string; replacement: { id: string; name: string }[] }> {
  const mode = opts?.mode ?? "scrap";
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: RETURN_TAG },
    select: {
      id: true,
      name: true,
      status: true,
      remarks: true,
      purpose: true,
      fromWarehouseId: true,
      items: { select: { itemId: true, qty: true } },
    },
  });
  if (!e) throw new Error("Return not found");
  if (e.status !== "DRAFT")
    throw new Error("This return has already been accepted or rejected");

  const writeOff = e.purpose === "MATERIAL_ISSUE";
  if (mode === "replace" && !writeOff)
    throw new Error(
      "Replacement only applies to a scrapped (damaged / replacement) return",
    );

  const reviewNote = opts?.note?.trim();
  const tag = mode === "replace" ? "Replaced" : "Accepted";
  if (reviewNote)
    await prisma.stockEntry.update({
      where: { id },
      data: { remarks: appendReviewNote(e.remarks, `${tag}: ${reviewNote}`) },
    });

  // Post the return itself — write-off (scrap) or restock to home.
  await submitStockEntry(id);

  // Replacement: send a fresh one of each item from its home (default) warehouse
  // into the team's store — so the team's holding stays the same while the
  // damaged unit leaves and main inventory drops by the replacement qty.
  let replacement: { id: string; name: string }[] = [];
  if (mode === "replace") {
    const dept = e.fromWarehouseId
      ? await prisma.department.findFirst({
          where: { warehouseId: e.fromWarehouseId },
          select: { id: true },
        })
      : null;
    if (!dept) throw new Error("Can't find the team to re-allocate the replacement to");
    const items = await prisma.item.findMany({
      where: { id: { in: e.items.map((i) => i.itemId) } },
      select: { id: true, itemCode: true, defaultWarehouseId: true },
    });
    const homeById = new Map(items.map((i) => [i.id, i.defaultWarehouseId]));
    const missing = items.filter((i) => !i.defaultWarehouseId);
    if (missing.length)
      throw new Error(
        `No home warehouse set to pull a replacement from: ${missing.map((m) => m.itemCode).join(", ")}`,
      );
    const lines = e.items.map((i) => ({
      itemId: i.itemId,
      qty: i.qty,
      sourceWarehouseId: homeById.get(i.itemId)!,
    }));
    const res = await allocateToDepartment(
      { departmentId: dept.id, remarks: `Replacement for return ${e.name}`, lines },
      by,
    );
    replacement = res.entries;
  }

  return { id: e.id, name: e.name, replacement };
}

// Stock / Admin rejects a pending return — nothing moves; the material stays in
// the team's store.
export async function rejectReturn(id: string, note?: string): Promise<void> {
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: RETURN_TAG },
    select: { id: true, status: true, remarks: true },
  });
  if (!e) throw new Error("Return not found");
  if (e.status !== "DRAFT")
    throw new Error("Only a pending return can be rejected");
  const reviewNote = note?.trim();
  await prisma.stockEntry.update({
    where: { id },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      ...(reviewNote
        ? { remarks: appendReviewNote(e.remarks, `Rejected: ${reviewNote}`) }
        : {}),
    },
  });
}

// Keep the team's original note; append the reviewer's note on its own line.
function appendReviewNote(existing: string | null, line: string): string {
  return existing ? `${existing}\n${line}` : line;
}

export type ReturnRow = {
  id: string;
  name: string;
  status: string;
  postingAt: string;
  teamName: string | null;
  destination: string | null;
  writeOff: boolean;
  reason: string | null;
  itemCount: number;
  units: number;
  totalValue: number;
  createdBy: string | null;
};

// Returns are scoped like allocations: a team sees returns OUT OF its own
// store; Admin/Director see all.
export async function listReturns(
  s: SessionUser | null = null,
): Promise<ReturnRow[]> {
  const scope = await visibleStoreIds(s);
  if (scope !== null && scope.length === 0) return [];
  const rows = await prisma.stockEntry.findMany({
    where: {
      referenceNo: RETURN_TAG,
      ...(scope ? { fromWarehouseId: { in: scope } } : {}),
    },
    orderBy: { postingAt: "desc" },
    take: 200,
    select: {
      id: true,
      name: true,
      status: true,
      postingAt: true,
      createdBy: true,
      remarks: true,
      purpose: true,
      fromWarehouse: {
        select: { departments: { select: { name: true }, take: 1 } },
      },
      toWarehouse: { select: { warehouseName: true } },
      items: { select: { qty: true, amount: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    status: RETURN_STATUS[r.status] ?? r.status,
    postingAt: r.postingAt.toISOString(),
    teamName: r.fromWarehouse?.departments[0]?.name ?? null,
    writeOff: r.purpose === "MATERIAL_ISSUE",
    // A write-off (Material Issue) has no destination — it left inventory.
    destination:
      r.purpose === "MATERIAL_ISSUE"
        ? "Written off"
        : (r.toWarehouse?.warehouseName ?? null),
    reason: r.remarks?.match(/Return \(([^)]+)\)/)?.[1] ?? null,
    itemCount: r.items.length,
    units: r.items.reduce((sum, i) => sum + i.qty, 0),
    totalValue: r.items.reduce((sum, i) => sum + Number(i.amount), 0),
    createdBy: r.createdBy ?? null,
  }));
}

export type ReturnDetail = {
  id: string;
  name: string;
  status: string;
  postingAt: string;
  teamName: string | null;
  fromStore: string | null;
  destination: string | null;
  writeOff: boolean;
  reason: string | null;
  remarks: string | null;
  createdBy: string | null;
  units: number;
  totalValue: number;
  lines: {
    itemId: string;
    itemCode: string;
    itemName: string;
    uom: string;
    qty: number;
    valuationRate: number;
    amount: number;
  }[];
};

// One return in full. Null if it's not a return or the session can't see that
// team's store.
export async function getReturn(
  s: SessionUser | null,
  id: string,
): Promise<ReturnDetail | null> {
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: RETURN_TAG },
    select: {
      id: true,
      name: true,
      status: true,
      postingAt: true,
      remarks: true,
      createdBy: true,
      purpose: true,
      fromWarehouseId: true,
      fromWarehouse: {
        select: {
          warehouseName: true,
          departments: { select: { name: true }, take: 1 },
        },
      },
      toWarehouse: { select: { warehouseName: true } },
      items: {
        select: {
          qty: true,
          valuationRate: true,
          amount: true,
          item: { select: { id: true, itemCode: true, itemName: true, stockUom: true } },
        },
      },
    },
  });
  if (!e) return null;
  const scope = await visibleStoreIds(s);
  if (scope !== null && (!e.fromWarehouseId || !scope.includes(e.fromWarehouseId)))
    return null;

  return {
    id: e.id,
    name: e.name,
    status: RETURN_STATUS[e.status] ?? e.status,
    postingAt: e.postingAt.toISOString(),
    teamName: e.fromWarehouse?.departments[0]?.name ?? null,
    fromStore: e.fromWarehouse?.warehouseName ?? null,
    writeOff: e.purpose === "MATERIAL_ISSUE",
    destination:
      e.purpose === "MATERIAL_ISSUE"
        ? "Written off"
        : (e.toWarehouse?.warehouseName ?? null),
    reason: e.remarks?.match(/Return \(([^)]+)\)/)?.[1] ?? null,
    remarks: e.remarks ?? null,
    createdBy: e.createdBy ?? null,
    units: e.items.reduce((s, i) => s + i.qty, 0),
    totalValue: e.items.reduce((s, i) => s + Number(i.amount), 0),
    lines: e.items.map((i) => ({
      itemId: i.item.id,
      itemCode: i.item.itemCode,
      itemName: i.item.itemName,
      uom: i.item.stockUom,
      qty: i.qty,
      valuationRate: Number(i.valuationRate),
      amount: Number(i.amount),
    })),
  };
}

export type AllocationRow = {
  id: string;
  name: string;
  postingAt: string;
  departmentName: string | null;
  fromWarehouse: string | null;
  toWarehouse: string | null;
  itemCount: number;
  units: number;
  totalValue: number;
  createdBy: string | null;
};

// All direct allocations, newest first. Scoped like the production stores:
// Admin/Director see every allocation; a team user sees only the ones into
// their own store (their history).
export async function listAllocations(
  s: SessionUser | null = null,
): Promise<AllocationRow[]> {
  const scope = await visibleStoreIds(s);
  if (scope !== null && scope.length === 0) return [];
  const rows = await prisma.stockEntry.findMany({
    where: {
      purpose: "MATERIAL_TRANSFER",
      referenceNo: ALLOCATION_TAG,
      ...(scope ? { toWarehouseId: { in: scope } } : {}),
    },
    orderBy: { postingAt: "desc" },
    take: 200,
    select: {
      id: true,
      name: true,
      postingAt: true,
      createdBy: true,
      fromWarehouse: { select: { warehouseName: true } },
      toWarehouse: {
        select: {
          warehouseName: true,
          departments: { select: { name: true }, take: 1 },
        },
      },
      items: { select: { qty: true, amount: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    postingAt: r.postingAt.toISOString(),
    departmentName: r.toWarehouse?.departments[0]?.name ?? null,
    fromWarehouse: r.fromWarehouse?.warehouseName ?? null,
    toWarehouse: r.toWarehouse?.warehouseName ?? null,
    itemCount: r.items.length,
    units: r.items.reduce((sum, i) => sum + i.qty, 0),
    // A transfer books its value on the outgoing leg, so sum the line amounts
    // (what actually moved) rather than totalIncomingValue (0 for transfers).
    totalValue: r.items.reduce((sum, i) => sum + Number(i.amount), 0),
    createdBy: r.createdBy ?? null,
  }));
}

export type AllocationAnalytics = {
  total: number;
  units: number;
  totalValue: number;
  teams: number;
  thisMonthValue: number;
  thisMonthCount: number;
  momDeltaPct: number | null;
  avgValue: number;
  series: { name: string; value: number }[];
  topTeams: { name: string; value: number; units: number }[];
  topItems: { name: string; qty: number; value: number }[];
};

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;

// The analytics cockpit: headline KPIs, a 6-month value trend, and the teams /
// materials that moved the most — scoped to what the session may see.
export async function allocationAnalytics(
  s: SessionUser | null = null,
): Promise<AllocationAnalytics> {
  const scope = await visibleStoreIds(s);
  const empty: AllocationAnalytics = {
    total: 0, units: 0, totalValue: 0, teams: 0,
    thisMonthValue: 0, thisMonthCount: 0, momDeltaPct: null, avgValue: 0,
    series: [], topTeams: [], topItems: [],
  };
  if (scope !== null && scope.length === 0) return empty;

  const entries = await prisma.stockEntry.findMany({
    where: {
      purpose: "MATERIAL_TRANSFER",
      referenceNo: ALLOCATION_TAG,
      ...(scope ? { toWarehouseId: { in: scope } } : {}),
    },
    orderBy: { postingAt: "desc" },
    take: 2000,
    select: {
      postingAt: true,
      toWarehouse: {
        select: { departments: { select: { name: true }, take: 1 } },
      },
      items: {
        select: { qty: true, amount: true, item: { select: { itemName: true } } },
      },
    },
  });

  const now = new Date();
  // 6-month buckets ending with the current month.
  const buckets: { key: string; name: string; value: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({ key: monthKey(d), name: MONTHS[d.getMonth()], value: 0 });
  }
  const bucketOf = new Map(buckets.map((b, i) => [b.key, i]));
  const thisKey = monthKey(new Date(now.getFullYear(), now.getMonth(), 1));
  const lastKey = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));

  const teamAgg = new Map<string, { value: number; units: number }>();
  const itemAgg = new Map<string, { qty: number; value: number }>();
  let total = 0, units = 0, totalValue = 0;
  let thisMonthValue = 0, thisMonthCount = 0, lastMonthValue = 0;
  const teams = new Set<string>();

  for (const e of entries) {
    const val = e.items.reduce((s, i) => s + Number(i.amount), 0);
    const qty = e.items.reduce((s, i) => s + i.qty, 0);
    const teamName = e.toWarehouse?.departments[0]?.name ?? "—";
    total += 1;
    units += qty;
    totalValue += val;
    teams.add(teamName);

    const k = monthKey(new Date(e.postingAt.getFullYear(), e.postingAt.getMonth(), 1));
    const bi = bucketOf.get(k);
    if (bi != null) buckets[bi].value += val;
    if (k === thisKey) { thisMonthValue += val; thisMonthCount += 1; }
    if (k === lastKey) lastMonthValue += val;

    const t = teamAgg.get(teamName) ?? { value: 0, units: 0 };
    t.value += val; t.units += qty; teamAgg.set(teamName, t);
    for (const i of e.items) {
      const a = itemAgg.get(i.item.itemName) ?? { qty: 0, value: 0 };
      a.qty += i.qty; a.value += Number(i.amount);
      itemAgg.set(i.item.itemName, a);
    }
  }

  const momDeltaPct =
    lastMonthValue > 0
      ? Math.round(((thisMonthValue - lastMonthValue) / lastMonthValue) * 100)
      : null;

  const topTeams = [...teamAgg.entries()]
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
  const topItems = [...itemAgg.entries()]
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  return {
    total,
    units,
    totalValue,
    teams: teams.size,
    thisMonthValue,
    thisMonthCount,
    momDeltaPct,
    avgValue: total ? Math.round(totalValue / total) : 0,
    series: buckets.map((b) => ({ name: b.name, value: b.value })),
    topTeams,
    topItems,
  };
}

// ---------------------------------------------------------------------------
// Overview — one cockpit over all three Distribution flows (allocations out,
// requests in, returns back). Consolidates the headline numbers, 6-month
// trends, top teams / return reasons, a mixed recent-activity feed, and — for
// an unscoped (Admin / Director) viewer — a department-by-department rollup.
// ---------------------------------------------------------------------------

export type OverviewRecent = {
  kind: "allocation" | "request" | "return";
  id: string;
  name: string;
  team: string | null;
  when: string;
  label: string;
  href: string;
  tone: "blue" | "amber" | "emerald" | "rose" | "slate";
};

export type DistributionOverview = {
  isAdmin: boolean;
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
    procurement: number;
    internal: number;
    fulfilmentRate: number | null;
  };
  ret: {
    total: number;
    pending: number;
    accepted: number;
    rejected: number;
    units: number;
    value: number;
    writeOffValue: number;
    restockValue: number;
    acceptanceRate: number | null;
  };
  allocSeries: { name: string; value: number }[];
  reqSeries: { name: string; value: number }[];
  retSeries: { name: string; value: number }[];
  topTeams: { name: string; value: number }[];
  returnReasons: { name: string; value: number }[];
  byDepartment: {
    name: string;
    allocValue: number;
    reqOpen: number;
    reqTotal: number;
    retValue: number;
    writeOffValue: number;
  }[];
  recent: OverviewRecent[];
};

const REQ_DONE = new Set(["FULFILLED", "ORDERED"]);
const REQ_DEAD = new Set(["REJECTED", "CANCELLED"]);

function sixMonthBuckets(now: Date) {
  const b: { key: string; name: string; value: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    b.push({ key: monthKey(d), name: MONTHS[d.getMonth()], value: 0 });
  }
  return b;
}
const addToBucket = (
  buckets: { key: string; value: number }[],
  idx: Map<string, number>,
  d: Date,
  v: number,
) => {
  const k = monthKey(new Date(d.getFullYear(), d.getMonth(), 1));
  const i = idx.get(k);
  if (i != null) buckets[i].value += v;
};

type DeptAgg = {
  allocValue: number;
  reqOpen: number;
  reqTotal: number;
  retValue: number;
  writeOffValue: number;
};
const emptyDept = (): DeptAgg => ({
  allocValue: 0,
  reqOpen: 0,
  reqTotal: 0,
  retValue: 0,
  writeOffValue: 0,
});

export async function distributionOverview(
  s: SessionUser | null = null,
): Promise<DistributionOverview> {
  const scope = await visibleStoreIds(s);
  const isAdmin = scope === null;

  const base: DistributionOverview = {
    isAdmin,
    alloc: { count: 0, units: 0, value: 0, thisMonthValue: 0, momDeltaPct: null },
    req: { total: 0, open: 0, done: 0, procurement: 0, internal: 0, fulfilmentRate: null },
    ret: {
      total: 0, pending: 0, accepted: 0, rejected: 0, units: 0,
      value: 0, writeOffValue: 0, restockValue: 0, acceptanceRate: null,
    },
    allocSeries: [], reqSeries: [], retSeries: [],
    topTeams: [], returnReasons: [], byDepartment: [], recent: [],
  };
  if (scope !== null && scope.length === 0) return base;

  const [allocEntries, retEntries, internalReqs, procReqs] = await Promise.all([
    prisma.stockEntry.findMany({
      where: {
        purpose: "MATERIAL_TRANSFER",
        referenceNo: ALLOCATION_TAG,
        ...(scope ? { toWarehouseId: { in: scope } } : {}),
      },
      orderBy: { postingAt: "desc" },
      take: 2000,
      select: {
        id: true, name: true, postingAt: true,
        toWarehouse: { select: { departments: { select: { name: true }, take: 1 } } },
        items: { select: { qty: true, amount: true } },
      },
    }),
    prisma.stockEntry.findMany({
      where: {
        referenceNo: RETURN_TAG,
        ...(scope ? { fromWarehouseId: { in: scope } } : {}),
      },
      orderBy: { postingAt: "desc" },
      take: 2000,
      select: {
        id: true, name: true, status: true, postingAt: true, purpose: true, remarks: true,
        fromWarehouse: { select: { departments: { select: { name: true }, take: 1 } } },
        items: { select: { qty: true, amount: true } },
      },
    }),
    prisma.itemRequest.findMany({
      where: {
        channel: "MANUFACTURING",
        ...(scope ? { targetWarehouseId: { in: scope } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 2000,
      select: {
        id: true, name: true, status: true, createdAt: true,
        targetWarehouse: { select: { departments: { select: { name: true }, take: 1 } } },
      },
    }),
    prisma.purchaseRequisition.findMany({
      where: {
        remarks: { startsWith: MFG_REQUEST_TAG },
        ...(scope ? { warehouseId: { in: scope } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 2000,
      select: {
        id: true, name: true, status: true, createdAt: true,
        warehouse: { select: { departments: { select: { name: true }, take: 1 } } },
      },
    }),
  ]);

  const now = new Date();
  const thisKey = monthKey(new Date(now.getFullYear(), now.getMonth(), 1));
  const lastKey = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const allocSeries = sixMonthBuckets(now);
  const reqSeries = sixMonthBuckets(now);
  const retSeries = sixMonthBuckets(now);
  const idx = new Map(allocSeries.map((b, i) => [b.key, i]));

  const depts = new Map<string, DeptAgg>();
  const teamAgg = new Map<string, number>();
  const reasonAgg = new Map<string, number>();
  const recent: OverviewRecent[] = [];
  const deptFor = (name: string) => {
    const d = depts.get(name) ?? emptyDept();
    depts.set(name, d);
    return d;
  };

  // --- Allocations ---
  let thisMonthValue = 0, lastMonthValue = 0;
  for (const e of allocEntries) {
    const val = e.items.reduce((s, i) => s + Number(i.amount), 0);
    const qty = e.items.reduce((s, i) => s + i.qty, 0);
    const team = e.toWarehouse?.departments[0]?.name ?? "—";
    base.alloc.count += 1;
    base.alloc.units += qty;
    base.alloc.value += val;
    addToBucket(allocSeries, idx, e.postingAt, val);
    const k = monthKey(new Date(e.postingAt.getFullYear(), e.postingAt.getMonth(), 1));
    if (k === thisKey) thisMonthValue += val;
    if (k === lastKey) lastMonthValue += val;
    teamAgg.set(team, (teamAgg.get(team) ?? 0) + val);
    deptFor(team).allocValue += val;
    if (recent.length < 400)
      recent.push({
        kind: "allocation", id: e.id, name: e.name, team,
        when: e.postingAt.toISOString(),
        label: `Allocated ${fmtShortMoney(val)} to ${team}`,
        href: `/manufacturing/allocations/${e.id}`, tone: "blue",
      });
  }
  base.alloc.thisMonthValue = thisMonthValue;
  base.alloc.momDeltaPct =
    lastMonthValue > 0
      ? Math.round(((thisMonthValue - lastMonthValue) / lastMonthValue) * 100)
      : null;

  // --- Returns ---
  for (const e of retEntries) {
    const val = e.items.reduce((s, i) => s + Number(i.amount), 0);
    const qty = e.items.reduce((s, i) => s + i.qty, 0);
    const team = e.fromWarehouse?.departments[0]?.name ?? "—";
    const writeOff = e.purpose === "MATERIAL_ISSUE";
    const reason = e.remarks?.match(/Return \(([^)]+)\)/)?.[1] ?? "Other";
    base.ret.total += 1;
    base.ret.units += qty;
    base.ret.value += val;
    addToBucket(retSeries, idx, e.postingAt, val);
    reasonAgg.set(reason, (reasonAgg.get(reason) ?? 0) + val);
    const d = deptFor(team);
    d.retValue += val;
    if (e.status === "DRAFT") base.ret.pending += 1;
    else if (e.status === "SUBMITTED") {
      base.ret.accepted += 1;
      if (writeOff) { base.ret.writeOffValue += val; d.writeOffValue += val; }
      else base.ret.restockValue += val;
    } else if (e.status === "CANCELLED") base.ret.rejected += 1;
    if (recent.length < 400)
      recent.push({
        kind: "return", id: e.id, name: e.name, team,
        when: e.postingAt.toISOString(),
        label: `${team} returned ${fmtShortMoney(val)}${writeOff ? " (write-off)" : ""} — ${RETURN_STATUS[e.status] ?? e.status}`,
        href: `/manufacturing/allocations/returns/${e.id}`,
        tone: writeOff ? "rose" : e.status === "DRAFT" ? "amber" : "slate",
      });
  }
  const decided = base.ret.accepted + base.ret.rejected;
  base.ret.acceptanceRate = decided > 0 ? Math.round((base.ret.accepted / decided) * 100) : null;

  // --- Requests (procurement + internal) ---
  const countReq = (
    rows: { id: string; name: string; status: string; createdAt: Date; team: string | null }[],
    kind: "procurement" | "internal",
  ) => {
    for (const r of rows) {
      const team = r.team ?? "—";
      base.req.total += 1;
      if (kind === "procurement") base.req.procurement += 1;
      else base.req.internal += 1;
      const open = !REQ_DONE.has(r.status) && !REQ_DEAD.has(r.status);
      if (REQ_DONE.has(r.status)) base.req.done += 1;
      if (open) base.req.open += 1;
      addToBucket(reqSeries, idx, r.createdAt, 1);
      const d = deptFor(team);
      d.reqTotal += 1;
      if (open) d.reqOpen += 1;
      if (recent.length < 400)
        recent.push({
          kind: "request", id: r.id, name: r.name, team,
          when: r.createdAt.toISOString(),
          label: `${team} requested materials (${kind === "procurement" ? "procurement" : "internal"}) — ${r.status.replace(/_/g, " ").toLowerCase()}`,
          href:
            kind === "procurement"
              ? `/manufacturing/allocations/requisitions/${r.id}`
              : `/manufacturing/allocations/requests/${r.id}`,
          tone: open ? "amber" : REQ_DONE.has(r.status) ? "emerald" : "slate",
        });
    }
  };
  countReq(
    procReqs.map((r) => ({
      id: r.id, name: r.name, status: r.status, createdAt: r.createdAt,
      team: r.warehouse?.departments[0]?.name ?? null,
    })),
    "procurement",
  );
  countReq(
    internalReqs.map((r) => ({
      id: r.id, name: r.name, status: r.status, createdAt: r.createdAt,
      team: r.targetWarehouse?.departments[0]?.name ?? null,
    })),
    "internal",
  );
  base.req.fulfilmentRate =
    base.req.total > 0 ? Math.round((base.req.done / base.req.total) * 100) : null;

  base.allocSeries = allocSeries.map((b) => ({ name: b.name, value: b.value }));
  base.reqSeries = reqSeries.map((b) => ({ name: b.name, value: b.value }));
  base.retSeries = retSeries.map((b) => ({ name: b.name, value: b.value }));
  base.topTeams = [...teamAgg.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);
  base.returnReasons = [...reasonAgg.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  base.byDepartment = [...depts.entries()]
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.allocValue - a.allocValue);
  base.recent = recent
    .sort((a, b) => b.when.localeCompare(a.when))
    .slice(0, 10);
  return base;
}

// Compact money for feed/label text (₹1.2L etc.) — kept server-side to avoid a
// client format dependency in the service.
function fmtShortMoney(n: number): string {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(1)}Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1)}L`;
  if (n >= 1e3) return `₹${(n / 1e3).toFixed(0)}k`;
  return `₹${Math.round(n)}`;
}

export type AllocationLine = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  qty: number;
  valuationRate: number;
  amount: number;
};

export type AllocationDetail = {
  id: string;
  name: string;
  postingAt: string;
  departmentName: string | null;
  fromWarehouse: string | null;
  toWarehouse: string | null;
  remarks: string | null;
  createdBy: string | null;
  units: number;
  totalValue: number;
  lines: AllocationLine[];
};

// One allocation in full — its line items and values. Null if the id isn't an
// allocation or the session can't see that team's store.
export async function getAllocation(
  s: SessionUser | null,
  id: string,
): Promise<AllocationDetail | null> {
  const e = await prisma.stockEntry.findFirst({
    where: { id, purpose: "MATERIAL_TRANSFER", referenceNo: ALLOCATION_TAG },
    select: {
      id: true,
      name: true,
      postingAt: true,
      remarks: true,
      createdBy: true,
      toWarehouseId: true,
      fromWarehouse: { select: { warehouseName: true } },
      toWarehouse: {
        select: {
          warehouseName: true,
          departments: { select: { name: true }, take: 1 },
        },
      },
      items: {
        select: {
          qty: true,
          valuationRate: true,
          amount: true,
          item: { select: { id: true, itemCode: true, itemName: true, stockUom: true } },
        },
      },
    },
  });
  if (!e) return null;
  const scope = await visibleStoreIds(s);
  if (scope !== null && (!e.toWarehouseId || !scope.includes(e.toWarehouseId)))
    return null;

  return {
    id: e.id,
    name: e.name,
    postingAt: e.postingAt.toISOString(),
    departmentName: e.toWarehouse?.departments[0]?.name ?? null,
    fromWarehouse: e.fromWarehouse?.warehouseName ?? null,
    toWarehouse: e.toWarehouse?.warehouseName ?? null,
    remarks: e.remarks ?? null,
    createdBy: e.createdBy ?? null,
    units: e.items.reduce((sum, i) => sum + i.qty, 0),
    totalValue: e.items.reduce((sum, i) => sum + Number(i.amount), 0),
    lines: e.items.map((i) => ({
      itemId: i.item.id,
      itemCode: i.item.itemCode,
      itemName: i.item.itemName,
      uom: i.item.stockUom,
      qty: i.qty,
      valuationRate: Number(i.valuationRate),
      amount: Number(i.amount),
    })),
  };
}
