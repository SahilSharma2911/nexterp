import { prisma } from "@/lib/prisma";
import { notify } from "@/lib/services/notifications";
import { createStockEntry, submitStockEntry } from "./stock-entry";
import {
  RETURN_REASONS,
  WRITE_OFF_REASONS,
  isWriteOffReason,
} from "./allocations";

// Dealer / distributor returns — the mirror of the manufacturing return flow,
// but out of a DEALER warehouse instead of a production store. A dealer sends
// stock back (excess, wrong item, damaged, or for replacement); Stock / Admin
// reviews each and either scraps it (gone from inventory) or, for a damaged /
// replacement return, scraps it AND re-allocates a fresh one back to the dealer
// from main stock. Nothing moves until the return is accepted.
//
// Tagged with a DISTINCT referenceNo so these never mix with manufacturing
// returns (which share the same MATERIAL_ISSUE / MATERIAL_TRANSFER purposes but
// move out of production stores, not dealer warehouses).
const DEALER_RETURN_TAG = "DEALER_RETURN";
// A child-dealer return addressed to its distributor first. The distributor is
// escalate-only: they review, then forward it to Seeka (which flips the tag back
// to DEALER_RETURN so it lands on the staff Returns tab). Both tags are "dealer
// returns"; the tag only says who reviews it right now.
const DEALER_RETURN_DIST_TAG = "DEALER_RETURN_DIST";
const RETURN_TAGS = [DEALER_RETURN_TAG, DEALER_RETURN_DIST_TAG];

export { RETURN_REASONS, WRITE_OFF_REASONS, isWriteOffReason };

// DRAFT = awaiting review, SUBMITTED = accepted (posted), CANCELLED = rejected.
const RETURN_STATUS: Record<string, string> = {
  DRAFT: "Pending",
  SUBMITTED: "Accepted",
  CANCELLED: "Rejected",
};

export type DealerReturnInput = {
  dealerWarehouseId: string;
  reason: string;
  remarks?: string | null;
  lines: { itemId: string; qty: number }[];
  // Who reviews this return first — defaults to Seeka (DEALER_RETURN). A child
  // dealer returning to its distributor passes DEALER_RETURN_DIST.
  routeTag?: string;
  // Stamped into remarks so the distributor still owns the thread after the tag
  // flips to DEALER_RETURN on escalation (e.g. "[dist:<distributorId>]").
  routeNote?: string | null;
};

// Raise a dealer return as a DRAFT. Good stock (excess / wrong item) is routed
// back to each item's own home warehouse; damaged / for-replacement stock is
// written off (a Material Issue out of the dealer warehouse). No stock moves
// until Stock / Admin accepts it.
// Portal entry: a dealer raises a return from their own stock. Resolves their
// warehouse, guards that they actually hold the quantity, then raises the return
// (DRAFT) for Seeka / the distributor to review (scrap or replace).
export async function createPortalDealerReturn(
  dealerId: string,
  input: {
    reason: string;
    remarks?: string | null;
    lines: { itemId: string; qty: number }[];
    // "distributor" routes to the dealer's parent distributor (if it has one);
    // "seeka" (default) goes straight to the factory.
    target?: "seeka" | "distributor";
  },
  by?: string | null,
): Promise<{ entries: { id: string; name: string }[] }> {
  const dealer = await prisma.dealer.findUnique({
    where: { id: dealerId },
    select: { parentDistributorId: true, warehouses: { select: { id: true }, take: 1 } },
  });
  const wh = dealer?.warehouses[0];
  if (!wh) throw new Error("Your dealership has no warehouse set up.");

  const lines = input.lines.filter((l) => l.itemId && Number(l.qty) > 0);
  if (lines.length === 0) throw new Error("Add at least one item to return.");

  // Guard: only parts & accessories are returnable here — a finished good is a
  // unique VIN-tracked unit, handled through its own lifecycle, not this
  // quantity-based return flow.
  const fg = await prisma.item.findMany({
    where: {
      id: { in: lines.map((l) => l.itemId) },
      operationalType: "FINISHED_GOOD",
    },
    select: { itemName: true },
  });
  if (fg.length)
    throw new Error(
      `${fg.map((f) => f.itemName).join(", ")} is a finished good — vehicles can't be returned through this flow.`,
    );

  // Guard: can't return more than you have *available* (physical minus reserved
  // / held — stock promised elsewhere or in transit can't be sent back).
  const bins = await prisma.bin.findMany({
    where: { warehouseId: wh.id, itemId: { in: lines.map((l) => l.itemId) } },
    select: {
      itemId: true,
      actualQty: true,
      reservedQty: true,
      heldQty: true,
      item: { select: { itemName: true } },
    },
  });
  const avail = new Map<string, { qty: number; name: string }>();
  for (const b of bins) {
    const cur = avail.get(b.itemId) ?? { qty: 0, name: b.item.itemName };
    avail.set(b.itemId, {
      qty: cur.qty + Math.max(0, b.actualQty - b.reservedQty - b.heldQty),
      name: b.item.itemName,
    });
  }
  for (const l of lines) {
    const h = avail.get(l.itemId);
    if (!h || l.qty > h.qty)
      throw new Error(
        `You only have ${h?.qty ?? 0} of ${h?.name ?? "that item"} available — can't return ${l.qty}.`,
      );
  }

  // Route to the distributor only when asked AND the dealer actually has one.
  const toDistributor = input.target === "distributor" && !!dealer?.parentDistributorId;
  const routeTag = toDistributor ? DEALER_RETURN_DIST_TAG : DEALER_RETURN_TAG;

  return createDealerReturn(
    {
      dealerWarehouseId: wh.id,
      reason: input.reason,
      remarks: input.remarks,
      lines,
      routeTag,
      routeNote: toDistributor ? `[dist:${dealer!.parentDistributorId}]` : null,
    },
    by,
  );
}

export async function createDealerReturn(
  input: DealerReturnInput,
  by?: string | null,
): Promise<{ entries: { id: string; name: string }[] }> {
  const wh = await prisma.warehouse.findUnique({
    where: { id: input.dealerWarehouseId },
    select: {
      id: true,
      warehouseName: true,
      dealerId: true,
      dealer: { select: { name: true, parentDistributorId: true } },
    },
  });
  if (!wh) throw new Error("Dealer warehouse not found");
  if (!wh.dealerId)
    throw new Error(`"${wh.warehouseName}" is not a dealer / distributor store`);
  const dealerWhId = wh.id;
  const dealerName = wh.dealer?.name ?? wh.warehouseName;

  const lines = input.lines.filter((l) => l.itemId && Number(l.qty) > 0);
  if (lines.length === 0) throw new Error("Add at least one item to return");

  const reason = input.reason?.trim() || "Excess / unused";
  const writeOff = isWriteOffReason(reason);
  const note = input.remarks?.trim();
  const marker = input.routeNote?.trim();
  const remarks =
    `Return (${reason}) · ${dealerName}${note ? ` — ${note}` : ""}` +
    (marker ? ` ${marker}` : "");
  const toLine = (l: { itemId: string; qty: number }) => ({
    itemId: l.itemId,
    qty: Number(l.qty),
    basicRate: 0,
    isFinishedItem: false,
    note: `Return · ${dealerName}`,
    batchNo: "",
    batchExpiry: "",
    serials: "",
  });
  const routeTag = input.routeTag === DEALER_RETURN_DIST_TAG
    ? DEALER_RETURN_DIST_TAG
    : DEALER_RETURN_TAG;
  const tag = async (entry: { id: string; name: string }) => {
    await prisma.stockEntry.update({
      where: { id: entry.id },
      data: { referenceNo: routeTag },
    });
    return entry;
  };

  // A new return pings whoever reviews it first: the distributor (if routed to
  // them) or the Seeka stock team.
  const notifyRaised = async (entry: { id: string; name: string }) => {
    const units = lines.reduce((s, l) => s + Number(l.qty), 0);
    if (routeTag === DEALER_RETURN_DIST_TAG && wh.dealer?.parentDistributorId) {
      await notifyPartyUsers(wh.dealer.parentDistributorId, {
        title: "New return from your dealer",
        message: `${dealerName} raised ${entry.name} (${units} unit${units === 1 ? "" : "s"}, ${reason}) for your review.`,
        entityId: entry.id,
        href: "/portal/requests?tab=dealerreturns",
      });
    } else {
      await notifyStockReturn({
        title: "New dealer return",
        message: `${dealerName} returned ${units} unit${units === 1 ? "" : "s"} (${reason}) — ${entry.name} is awaiting review.`,
        entityId: entry.id,
      });
    }
  };

  // Written off → one Material Issue out of the dealer warehouse (no destination).
  if (writeOff) {
    const entry = await createStockEntry(
      {
        purpose: "MATERIAL_ISSUE",
        fromWarehouseId: dealerWhId,
        toWarehouseId: null,
        remarks,
        items: lines.map(toLine),
      },
      by,
    );
    const tagged = await tag(entry);
    await notifyRaised(tagged);
    return { entries: [tagged] };
  }

  // Good stock → back to each item's own default warehouse (grouped per home).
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
    if (home === dealerWhId)
      throw new Error(`${codeOf.get(l.itemId)}'s home warehouse is the dealer store`);
    const g = byHome.get(home) ?? [];
    g.push(l);
    byHome.set(home, g);
  }
  const entries: { id: string; name: string }[] = [];
  for (const [home, group] of byHome) {
    const entry = await createStockEntry(
      {
        purpose: "MATERIAL_TRANSFER",
        fromWarehouseId: dealerWhId,
        toWarehouseId: home,
        remarks,
        items: group.map(toLine),
      },
      by,
    );
    entries.push(await tag(entry));
  }
  if (entries[0]) await notifyRaised(entries[0]);
  return { entries };
}

// Keep the original note; append the reviewer's note on its own line.
function appendReviewNote(existing: string | null, line: string): string {
  return existing ? `${existing}\n${line}` : line;
}

// ── Notifications ────────────────────────────────────────────────────────────
// Staff / Admin see area broadcasts; a return addressed to Seeka pings the
// stock area with an ACTION so it shows on the bell + the Returns tab.
async function notifyStockReturn(n: { title: string; message: string; entityId: string }) {
  await notify({
    area: "stock",
    event: "DEALER_RETURN_RAISED",
    title: n.title,
    message: n.message,
    severity: "ACTION",
    entityType: "StockEntry",
    entityId: n.entityId,
    href: "/stock/item-requests?tab=returns",
  });
}

// A dealer / distributor login only sees personally-addressed or "system"
// notices — so address each of the party's users directly.
async function notifyPartyUsers(
  dealerId: string | null | undefined,
  n: { title: string; message: string; entityId: string; href: string },
) {
  if (!dealerId) return;
  const users = await prisma.user.findMany({
    where: { dealerId, disabled: false },
    select: { id: true },
  });
  for (const u of users) {
    await notify({
      area: "system",
      event: "DEALER_RETURN_UPDATE",
      title: n.title,
      message: n.message,
      severity: "INFO",
      entityType: "StockEntry",
      entityId: n.entityId,
      href: n.href,
      recipientUserId: u.id,
    });
  }
}

// Hide the internal routing markers (dist / rpl / rpl2 / fwd / ret) from text.
function stripRouteMarker(remarks: string | null): string | null {
  if (!remarks) return remarks;
  return remarks.replace(/\s*\[(?:dist|rpl2|rpl|fwd|ret):[^\]]+\]/g, "").trim() || null;
}

// The replacement allocation linked to a return (if it was accepted as "replace").
// [rpl:…] = first hop (to the distributor, or straight to the dealer for a
// direct return). [rpl2:…] = second hop (distributor → dealer) once forwarded.
function parseReplacementId(remarks: string | null): string | null {
  return remarks?.match(/\[rpl:([^\]]+)\]/)?.[1] ?? null;
}
function parseReplacement2Id(remarks: string | null): string | null {
  return remarks?.match(/\[rpl2:([^\]]+)\]/)?.[1] ?? null;
}
function parseDistId(remarks: string | null): string | null {
  return remarks?.match(/\[dist:([^\]]+)\]/)?.[1] ?? null;
}
function parseForwardDealerId(remarks: string | null): string | null {
  return remarks?.match(/\[fwd:([^\]]+)\]/)?.[1] ?? null;
}

// Stock / Admin accepts a pending dealer return — posts the stock movement.
// "replace" (damaged / replacement only) also sends a fresh one of each item
// from its home warehouse back into the dealer's store, so the dealer's holding
// stays level while the damaged unit leaves and main stock drops.
export async function acceptDealerReturn(
  id: string,
  opts?: { mode?: "scrap" | "replace"; note?: string },
  by?: string | null,
): Promise<{ id: string; name: string; replacement: { id: string; name: string }[] }> {
  const mode = opts?.mode ?? "scrap";
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: DEALER_RETURN_TAG },
    select: {
      id: true,
      name: true,
      status: true,
      remarks: true,
      purpose: true,
      fromWarehouseId: true,
      fromWarehouse: { select: { dealerId: true, dealer: { select: { name: true } } } },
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
  // Track the return's remarks in memory so later appends (the replacement link)
  // build on the reviewer's note instead of clobbering it.
  let running = e.remarks;
  if (reviewNote) {
    running = appendReviewNote(running, `${tag}: ${reviewNote}`);
    await prisma.stockEntry.update({ where: { id }, data: { remarks: running } });
  }

  // Post the return itself — write-off (scrap) or restock to home.
  await submitStockEntry(id);

  // Replacement: a fresh unit of each item from its home warehouse. If the
  // return came UP through a distributor, the replacement goes BACK the same way
  // — Seeka → distributor (who confirms receipt, then forwards to the dealer).
  // Otherwise it ships straight to the dealer.
  let replacement: { id: string; name: string }[] = [];
  let replacementReqId: string | null = null;
  if (mode === "replace") {
    if (!e.fromWarehouseId)
      throw new Error("Can't find the dealer store to re-allocate the replacement to");
    const childDealerId = e.fromWarehouse?.dealerId ?? null;
    const distId = parseDistId(e.remarks);

    // Pick the first-hop destination: the distributor's store (if routed via a
    // distributor) or the dealer's own store.
    let destWhId = e.fromWarehouseId;
    let destDealerId = childDealerId;
    let viaDistributor = false;
    if (distId) {
      const distWh = await prisma.warehouse.findFirst({
        where: { dealerId: distId },
        select: { id: true },
      });
      if (distWh) {
        destWhId = distWh.id;
        destDealerId = distId;
        viaDistributor = true;
      }
    }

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
    const byHome = new Map<string, { itemId: string; qty: number }[]>();
    for (const i of e.items) {
      const home = homeById.get(i.itemId)!;
      const g = byHome.get(home) ?? [];
      g.push({ itemId: i.itemId, qty: i.qty });
      byHome.set(home, g);
    }
    let firstHome: string | null = null;
    for (const [home, group] of byHome) {
      firstHome = firstHome ?? home;
      const entry = await createStockEntry(
        {
          purpose: "MATERIAL_TRANSFER",
          fromWarehouseId: home,
          toWarehouseId: destWhId,
          remarks: `Replacement for return ${e.name}`,
          items: group.map((l) => ({
            itemId: l.itemId,
            qty: l.qty,
            basicRate: 0,
            isFinishedItem: false,
            note: `Replacement · return ${e.name}`,
            batchNo: "",
            batchExpiry: "",
            serials: "",
          })),
        },
        by,
      );
      await submitStockEntry(entry.id);
      replacement.push({ id: entry.id, name: entry.name });
    }

    // Record the first hop as a FULFILLED allocation so the receiving party — an
    // outsider — gets the in-transit → confirm-receipt handshake. A distributor
    // hop also carries [ret:…][fwd:…] so it can be forwarded on to the dealer.
    if (replacement[0] && destDealerId) {
      const reqName = replacement[0].name.replace(/^SE-/, "RPL-");
      const req = await prisma.itemRequest.create({
        data: {
          name: reqName,
          channel: "DEALER",
          status: "FULFILLED",
          dealerId: destDealerId,
          sourceWarehouseId: firstHome ?? destWhId,
          targetWarehouseId: destWhId,
          purpose: "Sell to dealer / distributor",
          requestedBy: by ?? null,
          fulfilledAt: new Date(),
          fulfilmentEntryNo: replacement.map((r) => r.name).join(", "),
          remarks:
            `Replacement for return ${e.name}` +
            (viaDistributor ? ` [ret:${e.id}][fwd:${childDealerId}]` : ""),
          lines: {
            create: e.items.map((i) => ({
              itemId: i.itemId,
              requestedQty: i.qty,
              approvedQty: i.qty,
              fulfilledQty: i.qty,
            })),
          },
        },
        select: { id: true, name: true },
      });
      replacementReqId = req.id;
      // Stamp the return itself: [rpl:…] links the first hop; [fwd:…] marks that
      // it must still be forwarded on to the child dealer (drives viaDistributor).
      running = appendReviewNote(
        running,
        viaDistributor
          ? `Replacement ${req.name} dispatched to the distributor — in transit [rpl:${req.id}][fwd:${childDealerId}]`
          : `Replacement ${req.name} dispatched — in transit [rpl:${req.id}]`,
      );
      await prisma.stockEntry.update({ where: { id }, data: { remarks: running } });

      // Notify whoever receives the first hop.
      if (viaDistributor) {
        await notifyPartyUsers(destDealerId, {
          title: "Replacement to forward on",
          message: `A replacement (${req.name}) for ${e.fromWarehouse?.dealer?.name ?? "your dealer"}'s return is in transit to you. Confirm receipt, then forward it to the dealer.`,
          entityId: e.id,
          href: `/portal/requests/dealer-returns/${e.id}`,
        });
      }
    }
  }

  // Let the dealer know the outcome. For a direct replacement, point them at the
  // in-transit allocation to confirm; for a via-distributor one, the dealer is
  // notified later when the distributor forwards it on.
  const viaDist = mode === "replace" && !!parseDistId(e.remarks) && !!replacementReqId;
  await notifyPartyUsers(e.fromWarehouse?.dealerId, {
    title: mode === "replace" ? "Return accepted — replacement on the way" : "Return accepted",
    message:
      mode === "replace"
        ? viaDist
          ? `${e.name} was accepted — a replacement is being sent via your distributor and will reach you shortly.`
          : `${e.name} was accepted and a fresh replacement is in transit to your warehouse. Confirm receipt once it arrives.`
        : `${e.name} was accepted${writeOff ? " and scrapped" : " and restocked"}.`,
    entityId: viaDist ? e.id : (replacementReqId ?? e.id),
    href:
      !viaDist && replacementReqId
        ? `/portal/requests/${replacementReqId}`
        : "/portal/requests?tab=returns",
  });

  return { id: e.id, name: e.name, replacement };
}

// Stock / Admin rejects a pending dealer return — nothing moves.
export async function rejectDealerReturn(id: string, note?: string): Promise<void> {
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: DEALER_RETURN_TAG },
    select: {
      id: true,
      name: true,
      status: true,
      remarks: true,
      fromWarehouse: { select: { dealerId: true } },
    },
  });
  if (!e) throw new Error("Return not found");
  if (e.status !== "DRAFT") throw new Error("Only a pending return can be rejected");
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
  await notifyPartyUsers(e.fromWarehouse?.dealerId, {
    title: "Return rejected",
    message: `${e.name} was not approved${reviewNote ? ` — ${reviewNote}` : ""}. The stock stays with you.`,
    entityId: e.id,
    href: "/portal/requests?tab=returns",
  });
}

// ── Distributor review (escalate-only) ──────────────────────────────────────
// A child dealer's return sits with its distributor first. The distributor
// can't scrap/replace it — they either escalate it up to Seeka (tag flips to
// DEALER_RETURN so it lands on the staff tab) or decline it back to the dealer.

export type DistributorReturnStage =
  | "AWAITING_YOU"
  | "ESCALATED"
  | "REPLACING_TO_DIST" // Seeka → distributor, in transit
  | "AT_DISTRIBUTOR" // distributor received it, must forward to the dealer
  | "REPLACING_TO_DEALER" // distributor → dealer (or Seeka → dealer direct), in transit
  | "COMPLETE" // dealer received the replacement
  | "RESOLVED" // scrapped / restocked, no replacement
  | "DECLINED";

// Full replacement lifecycle for a return, resolved from its remark markers.
type ReplacementInfo = {
  viaDistributor: boolean;
  hop1: { id: string; name: string; receivedAt: Date | null } | null;
  hop2: { id: string; name: string; receivedAt: Date | null } | null;
};

async function loadReplacement(remarks: string | null): Promise<ReplacementInfo | null> {
  const hop1Id = parseReplacementId(remarks);
  if (!hop1Id) return null;
  const hop2Id = parseReplacement2Id(remarks);
  const ids = [hop1Id, hop2Id].filter((x): x is string => !!x);
  const reqs = await prisma.itemRequest.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, receivedAt: true },
  });
  const byId = new Map(reqs.map((r) => [r.id, r]));
  return {
    viaDistributor: !!parseForwardDealerId(remarks),
    hop1: byId.get(hop1Id) ?? null,
    hop2: hop2Id ? (byId.get(hop2Id) ?? null) : null,
  };
}

export type DistributorReturnRow = {
  id: string;
  name: string;
  status: string; // Pending / Accepted / Rejected (underlying stock-entry state)
  stage: DistributorReturnStage;
  postingAt: string;
  dealerName: string | null;
  reason: string | null;
  writeOff: boolean;
  units: number;
  createdBy: string | null;
};

const DIST_STAGE: Record<string, string> = {
  AWAITING_YOU: "Awaiting your review",
  ESCALATED: "Escalated to Seeka",
  REPLACING_TO_DIST: "Replacement incoming to you",
  AT_DISTRIBUTOR: "Received — forward to dealer",
  REPLACING_TO_DEALER: "Replacement in transit to dealer",
  COMPLETE: "Replacement received",
  RESOLVED: "Resolved by Seeka",
  DECLINED: "Declined",
};
export { DIST_STAGE };

// Work out the stage a return is at, given its status/tag and the replacement
// lifecycle (two hops when it was routed via a distributor).
function returnStage(
  status: string,
  referenceNo: string,
  repl: ReplacementInfo | null,
): DistributorReturnStage {
  if (status === "CANCELLED") return "DECLINED";
  if (status === "SUBMITTED") {
    if (!repl) return "RESOLVED";
    if (repl.viaDistributor) {
      if (!repl.hop1?.receivedAt) return "REPLACING_TO_DIST";
      if (!repl.hop2) return "AT_DISTRIBUTOR";
      return repl.hop2.receivedAt ? "COMPLETE" : "REPLACING_TO_DEALER";
    }
    // Direct: Seeka → dealer, one hop.
    return repl.hop1?.receivedAt ? "COMPLETE" : "REPLACING_TO_DEALER";
  }
  return referenceNo === DEALER_RETURN_DIST_TAG ? "AWAITING_YOU" : "ESCALATED";
}

// Returns the child-dealer returns routed to this distributor — both the ones
// awaiting escalation and the history of ones already forwarded/closed.
export async function listDistributorDealerReturns(
  distributorId: string,
): Promise<DistributorReturnRow[]> {
  const rows = await prisma.stockEntry.findMany({
    where: {
      referenceNo: { in: RETURN_TAGS },
      remarks: { contains: "[dist:" + distributorId + "]" },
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
      referenceNo: true,
      fromWarehouse: { select: { dealer: { select: { name: true } } } },
      items: { select: { qty: true } },
    },
  });
  // Batch-load every linked replacement request (both hops) to resolve the stage.
  const rplIds = rows.flatMap((r) =>
    [parseReplacementId(r.remarks), parseReplacement2Id(r.remarks)].filter(
      (x): x is string => !!x,
    ),
  );
  const rpls = rplIds.length
    ? await prisma.itemRequest.findMany({
        where: { id: { in: rplIds } },
        select: { id: true, name: true, receivedAt: true },
      })
    : [];
  const rplById = new Map(rpls.map((x) => [x.id, x]));
  const replOf = (remarks: string | null): ReplacementInfo | null => {
    const h1 = parseReplacementId(remarks);
    if (!h1) return null;
    const h2 = parseReplacement2Id(remarks);
    return {
      viaDistributor: !!parseForwardDealerId(remarks),
      hop1: rplById.get(h1) ?? null,
      hop2: h2 ? (rplById.get(h2) ?? null) : null,
    };
  };
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    status: RETURN_STATUS[r.status] ?? r.status,
    stage: returnStage(r.status, r.referenceNo ?? "", replOf(r.remarks)),
    postingAt: r.postingAt.toISOString(),
    dealerName: r.fromWarehouse?.dealer?.name ?? null,
    reason: r.remarks?.match(/Return \(([^)]+)\)/)?.[1] ?? null,
    writeOff: r.purpose === "MATERIAL_ISSUE",
    units: r.items.reduce((s, i) => s + i.qty, 0),
    createdBy: r.createdBy ?? null,
  }));
}

// One child-dealer return, scoped to the distributor who owns the thread. Used
// by the distributor's return detail page; carries the stage + whether it's
// still actionable so the page can show Escalate / Decline.
export type DistributorReturnDetail = {
  id: string;
  name: string;
  stage: DistributorReturnStage;
  status: string;
  dealerName: string | null;
  reason: string | null;
  writeOff: boolean;
  note: string | null;
  createdBy: string | null;
  postingAt: string;
  units: number;
  lines: { itemCode: string; itemName: string; uom: string; qty: number }[];
  events: string[];
  actionable: boolean; // true only while awaiting the distributor's review
  // Set once Seeka accepted the return as a replace — the two-hop handshake back
  // to the dealer (Seeka → distributor → dealer).
  replacement: {
    stage: DistributorReturnStage;
    // The incoming hop the distributor must confirm receipt of (null once done).
    confirmRequestId: string | null;
    // True when the distributor has received it and must forward it on.
    canForward: boolean;
    hop1Name: string | null;
    hop2Name: string | null;
    dealerReceived: boolean;
  } | null;
};

export async function getDistributorDealerReturn(
  distributorId: string,
  id: string,
): Promise<DistributorReturnDetail | null> {
  const e = await prisma.stockEntry.findFirst({
    where: {
      id,
      referenceNo: { in: RETURN_TAGS },
      remarks: { contains: "[dist:" + distributorId + "]" },
    },
    select: {
      id: true,
      name: true,
      status: true,
      postingAt: true,
      createdBy: true,
      remarks: true,
      purpose: true,
      referenceNo: true,
      fromWarehouse: { select: { dealer: { select: { name: true } } } },
      items: {
        select: {
          qty: true,
          item: { select: { itemCode: true, itemName: true, stockUom: true } },
        },
      },
    },
  });
  if (!e) return null;

  const repl = await loadReplacement(e.remarks);
  const stage = returnStage(e.status, e.referenceNo ?? "", repl);

  const clean = stripRouteMarker(e.remarks) ?? "";
  const parts = clean.split("\n");
  const note = parts[0]?.match(/—\s*(.+)$/)?.[1]?.trim() ?? null;
  const events = parts.slice(1).map((l) => l.trim()).filter(Boolean);
  if (repl?.hop2?.receivedAt)
    events.push(`Replacement ${repl.hop2.name} received by the dealer`);

  return {
    id: e.id,
    name: e.name,
    stage,
    status: RETURN_STATUS[e.status] ?? e.status,
    dealerName: e.fromWarehouse?.dealer?.name ?? null,
    reason: e.remarks?.match(/Return \(([^)]+)\)/)?.[1] ?? null,
    writeOff: e.purpose === "MATERIAL_ISSUE",
    note,
    createdBy: e.createdBy ?? null,
    postingAt: e.postingAt.toISOString(),
    units: e.items.reduce((s, i) => s + i.qty, 0),
    lines: e.items.map((i) => ({
      itemCode: i.item.itemCode,
      itemName: i.item.itemName,
      uom: i.item.stockUom,
      qty: i.qty,
    })),
    events,
    actionable: stage === "AWAITING_YOU",
    replacement: repl
      ? {
          stage,
          confirmRequestId:
            repl.viaDistributor && repl.hop1 && !repl.hop1.receivedAt
              ? repl.hop1.id
              : null,
          canForward:
            repl.viaDistributor && !!repl.hop1?.receivedAt && !repl.hop2,
          hop1Name: repl.hop1?.name ?? null,
          hop2Name: repl.hop2?.name ?? null,
          dealerReceived: !!repl.hop2?.receivedAt,
        }
      : null,
  };
}

// Distributor forwards a child-dealer return up to Seeka. Verifies the return
// belongs to one of this distributor's dealers and is still with them, then
// flips the tag so Seeka's Returns tab picks it up.
export async function escalateDealerReturn(
  id: string,
  distributorId: string,
  note?: string,
  by?: string | null,
): Promise<void> {
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: DEALER_RETURN_DIST_TAG },
    select: {
      id: true,
      name: true,
      status: true,
      remarks: true,
      fromWarehouse: {
        select: { dealer: { select: { name: true, parentDistributorId: true } } },
      },
    },
  });
  if (!e) throw new Error("Return not found or already escalated");
  if (e.fromWarehouse?.dealer?.parentDistributorId !== distributorId)
    throw new Error("This return isn't from one of your dealers");
  if (e.status !== "DRAFT")
    throw new Error("This return has already been closed");
  const who = by?.trim();
  const reviewNote = note?.trim();
  const stamp = `Escalated to Seeka${who ? ` by ${who}` : ""}${reviewNote ? `: ${reviewNote}` : ""}`;
  await prisma.stockEntry.update({
    where: { id },
    data: {
      referenceNo: DEALER_RETURN_TAG,
      remarks: appendReviewNote(e.remarks, stamp),
    },
  });
  // Now Seeka owns it — ping the stock team.
  await notifyStockReturn({
    title: "Dealer return escalated",
    message: `${e.fromWarehouse?.dealer?.name ?? "A dealer"}'s return ${e.name} was escalated by its distributor and needs review.`,
    entityId: e.id,
  });
}

// Distributor declines a child-dealer return back to the dealer (nothing moves).
export async function declineDealerReturnByDistributor(
  id: string,
  distributorId: string,
  note?: string,
): Promise<void> {
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: DEALER_RETURN_DIST_TAG },
    select: {
      id: true,
      name: true,
      status: true,
      remarks: true,
      fromWarehouse: {
        select: { dealerId: true, dealer: { select: { parentDistributorId: true } } },
      },
    },
  });
  if (!e) throw new Error("Return not found");
  if (e.fromWarehouse?.dealer?.parentDistributorId !== distributorId)
    throw new Error("This return isn't from one of your dealers");
  if (e.status !== "DRAFT") throw new Error("Only a pending return can be declined");
  const reviewNote = note?.trim();
  await prisma.stockEntry.update({
    where: { id },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      remarks: appendReviewNote(e.remarks, `Declined by distributor${reviewNote ? `: ${reviewNote}` : ""}`),
    },
  });
  await notifyPartyUsers(e.fromWarehouse?.dealerId, {
    title: "Return declined",
    message: `Your distributor declined return ${e.name}${reviewNote ? ` — ${reviewNote}` : ""}. The stock stays with you.`,
    entityId: e.id,
    href: "/portal/requests?tab=returns",
  });
}

// Second hop of a via-distributor replacement: the distributor forwards the
// fresh unit it received from Seeka on to the dealer. Requires the distributor
// to have confirmed receipt of the first hop (RPL request.receivedAt set).
export async function forwardReplacementToDealer(
  distributorId: string,
  returnId: string,
  by?: string | null,
): Promise<{ id: string; name: string }> {
  const ret = await prisma.stockEntry.findFirst({
    where: { id: returnId, remarks: { contains: "[dist:" + distributorId + "]" } },
    select: {
      id: true,
      name: true,
      remarks: true,
      items: { select: { itemId: true, qty: true } },
    },
  });
  if (!ret) throw new Error("Return not found");
  const hop1Id = parseReplacementId(ret.remarks);
  const dealerId = parseForwardDealerId(ret.remarks);
  if (!hop1Id || !dealerId)
    throw new Error("No replacement to forward for this return");
  if (parseReplacement2Id(ret.remarks))
    throw new Error("This replacement has already been forwarded");

  // The distributor must have confirmed receipt of the first hop first.
  const hop1 = await prisma.itemRequest.findUnique({
    where: { id: hop1Id },
    select: { receivedAt: true, dealerId: true },
  });
  if (hop1?.dealerId !== distributorId)
    throw new Error("This replacement isn't addressed to you");
  if (!hop1?.receivedAt)
    throw new Error("Confirm you've received the replacement before forwarding it");

  const distWh = await prisma.warehouse.findFirst({
    where: { dealerId: distributorId },
    select: { id: true },
  });
  const dealerWh = await prisma.warehouse.findFirst({
    where: { dealerId },
    select: { id: true, dealer: { select: { name: true } } },
  });
  if (!distWh || !dealerWh)
    throw new Error("Couldn't resolve the distributor or dealer store");

  // Transfer distributor store → dealer store, then the dealer handshake record.
  const entry = await createStockEntry(
    {
      purpose: "MATERIAL_TRANSFER",
      fromWarehouseId: distWh.id,
      toWarehouseId: dealerWh.id,
      remarks: `Replacement forwarded for return ${ret.name}`,
      items: ret.items.map((i) => ({
        itemId: i.itemId,
        qty: i.qty,
        basicRate: 0,
        isFinishedItem: false,
        note: `Replacement · return ${ret.name}`,
        batchNo: "",
        batchExpiry: "",
        serials: "",
      })),
    },
    by,
  );
  await submitStockEntry(entry.id);

  const req = await prisma.itemRequest.create({
    data: {
      name: entry.name.replace(/^SE-/, "RPL-"),
      channel: "DEALER",
      status: "FULFILLED",
      dealerId,
      sourceWarehouseId: distWh.id,
      targetWarehouseId: dealerWh.id,
      purpose: "Sell to dealer / distributor",
      requestedBy: by ?? null,
      fulfilledAt: new Date(),
      fulfilmentEntryNo: entry.name,
      remarks: `Replacement forwarded for return ${ret.name}`,
      lines: {
        create: ret.items.map((i) => ({
          itemId: i.itemId,
          requestedQty: i.qty,
          approvedQty: i.qty,
          fulfilledQty: i.qty,
        })),
      },
    },
    select: { id: true, name: true },
  });

  await prisma.stockEntry.update({
    where: { id: returnId },
    data: {
      remarks: appendReviewNote(
        ret.remarks,
        `Replacement ${req.name} forwarded to the dealer — in transit [rpl2:${req.id}]`,
      ),
    },
  });

  await notifyPartyUsers(dealerId, {
    title: "Replacement in transit",
    message: `Your distributor forwarded the replacement (${req.name}) for return ${ret.name}. Confirm receipt once it arrives.`,
    entityId: req.id,
    href: `/portal/requests/${req.id}`,
  });

  return { id: req.id, name: req.name };
}

export type DealerReturnRow = {
  id: string;
  name: string;
  status: string;
  postingAt: string;
  dealerName: string | null;
  destination: string | null;
  writeOff: boolean;
  reason: string | null;
  itemCount: number;
  units: number;
  totalValue: number;
  createdBy: string | null;
  // Who is reviewing it right now: "Distributor" (awaiting escalation) or
  // "Seeka" (addressed to / escalated to the factory).
  reviewer: "Seeka" | "Distributor";
  // Where the replacement currently is, if accepted as a replace (else null).
  replacementStage: DistributorReturnStage | null;
};

// The staff Returns tab (no dealerId) only shows Seeka-addressed + escalated
// returns — never ones still sitting with a distributor.
export async function listDealerReturns(dealerId?: string): Promise<DealerReturnRow[]> {
  const rows = await prisma.stockEntry.findMany({
    where: {
      referenceNo: dealerId ? { in: RETURN_TAGS } : DEALER_RETURN_TAG,
      ...(dealerId ? { fromWarehouse: { dealerId } } : {}),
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
      referenceNo: true,
      fromWarehouse: { select: { dealer: { select: { name: true } } } },
      toWarehouse: { select: { warehouseName: true } },
      items: { select: { qty: true, amount: true } },
    },
  });
  // Batch-load the linked replacement requests to resolve each stage.
  const rplIds = rows.flatMap((r) =>
    [parseReplacementId(r.remarks), parseReplacement2Id(r.remarks)].filter(
      (x): x is string => !!x,
    ),
  );
  const rpls = rplIds.length
    ? await prisma.itemRequest.findMany({
        where: { id: { in: rplIds } },
        select: { id: true, name: true, receivedAt: true },
      })
    : [];
  const rplById = new Map(rpls.map((x) => [x.id, x]));
  const replOf = (remarks: string | null): ReplacementInfo | null => {
    const h1 = parseReplacementId(remarks);
    if (!h1) return null;
    const h2 = parseReplacement2Id(remarks);
    return {
      viaDistributor: !!parseForwardDealerId(remarks),
      hop1: rplById.get(h1) ?? null,
      hop2: h2 ? (rplById.get(h2) ?? null) : null,
    };
  };
  return rows.map((r) => {
    const repl = replOf(r.remarks);
    return {
      id: r.id,
      name: r.name,
      status: RETURN_STATUS[r.status] ?? r.status,
      postingAt: r.postingAt.toISOString(),
      dealerName: r.fromWarehouse?.dealer?.name ?? null,
      writeOff: r.purpose === "MATERIAL_ISSUE",
      destination:
        r.purpose === "MATERIAL_ISSUE"
          ? "Written off"
          : (r.toWarehouse?.warehouseName ?? null),
      reason: r.remarks?.match(/Return \(([^)]+)\)/)?.[1] ?? null,
      itemCount: r.items.length,
      units: r.items.reduce((s, i) => s + i.qty, 0),
      totalValue: r.items.reduce((s, i) => s + Number(i.amount), 0),
      createdBy: r.createdBy ?? null,
      reviewer: r.referenceNo === DEALER_RETURN_DIST_TAG ? "Distributor" : "Seeka",
      replacementStage: repl
        ? returnStage("SUBMITTED", r.referenceNo ?? "", repl)
        : null,
    };
  });
}

export type DealerReturnDetail = {
  id: string;
  name: string;
  status: string;
  postingAt: string;
  dealerName: string | null;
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
  // Whether this return came up through a distributor, and — if accepted as a
  // replace — where the replacement currently is (two-hop handshake).
  viaDistributor: boolean;
  replacementStage: DistributorReturnStage | null;
};

export async function getDealerReturn(id: string): Promise<DealerReturnDetail | null> {
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: DEALER_RETURN_TAG },
    select: {
      id: true,
      name: true,
      status: true,
      postingAt: true,
      remarks: true,
      createdBy: true,
      purpose: true,
      fromWarehouse: {
        select: { warehouseName: true, dealer: { select: { name: true } } },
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
  const repl = await loadReplacement(e.remarks);
  return {
    id: e.id,
    name: e.name,
    status: RETURN_STATUS[e.status] ?? e.status,
    postingAt: e.postingAt.toISOString(),
    dealerName: e.fromWarehouse?.dealer?.name ?? null,
    fromStore: e.fromWarehouse?.warehouseName ?? null,
    writeOff: e.purpose === "MATERIAL_ISSUE",
    destination:
      e.purpose === "MATERIAL_ISSUE"
        ? "Written off"
        : (e.toWarehouse?.warehouseName ?? null),
    reason: e.remarks?.match(/Return \(([^)]+)\)/)?.[1] ?? null,
    remarks: stripRouteMarker(e.remarks),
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
    viaDistributor: !!parseDistId(e.remarks),
    replacementStage: repl ? returnStage("SUBMITTED", DEALER_RETURN_TAG, repl) : null,
  };
}

// A dealer-scoped return detail for the portal — works for returns routed to
// Seeka OR to a distributor, and never leaks another dealer's return. No cost
// fields are surfaced (outsiders must not see valuation).
export type PortalReturnDetail = {
  id: string;
  name: string;
  status: string; // Pending / Accepted / Rejected
  reviewer: "Seeka" | "Distributor";
  writeOff: boolean;
  reason: string | null;
  note: string | null; // the dealer's own remark
  createdBy: string | null;
  postingAt: string;
  units: number;
  lines: { itemCode: string; itemName: string; uom: string; qty: number }[];
  // Review events parsed from the appended remark lines (escalation, accept…).
  events: { label: string; at: string | null }[];
  // Present once the return was accepted as a replace — the fresh unit the
  // dealer must confirm receipt of (links to its allocation). For a via-
  // distributor return this is the second hop, so it only appears once the
  // distributor has forwarded it on.
  replacement: {
    id: string;
    name: string;
    inTransit: boolean;
    receivedAt: string | null;
  } | null;
  // True when a replacement is approved but still with the distributor (not yet
  // forwarded to the dealer) — so the dealer sees "on its way via your distributor".
  replacementPendingAtDistributor: boolean;
};

export async function getPortalDealerReturn(
  dealerId: string,
  id: string,
): Promise<PortalReturnDetail | null> {
  const e = await prisma.stockEntry.findFirst({
    where: { id, referenceNo: { in: RETURN_TAGS }, fromWarehouse: { dealerId } },
    select: {
      id: true,
      name: true,
      status: true,
      postingAt: true,
      createdBy: true,
      remarks: true,
      purpose: true,
      referenceNo: true,
      items: {
        select: {
          qty: true,
          item: { select: { itemCode: true, itemName: true, stockUom: true } },
        },
      },
    },
  });
  if (!e) return null;

  // remarks = "Return (reason) · dealer — note [dist:…]\nEscalated…\nAccepted…"
  const clean = stripRouteMarker(e.remarks) ?? "";
  const linesOut = clean.split("\n");
  const first = linesOut[0] ?? "";
  const note = first.match(/—\s*(.+)$/)?.[1]?.trim() ?? null;
  const events = linesOut
    .slice(1)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((label) => ({ label, at: null as string | null }));

  // Resolve the replacement. The dealer's own hop is the second one for a via-
  // distributor return, or the only hop for a direct return.
  const repl = await loadReplacement(e.remarks);
  const dealerHop = repl ? (repl.viaDistributor ? repl.hop2 : repl.hop1) : null;
  const pendingAtDistributor = !!repl?.viaDistributor && !repl.hop2;
  if (dealerHop?.receivedAt)
    events.push({
      label: `Replacement ${dealerHop.name} received`,
      at: dealerHop.receivedAt.toISOString(),
    });

  return {
    id: e.id,
    name: e.name,
    status: RETURN_STATUS[e.status] ?? e.status,
    reviewer: e.referenceNo === DEALER_RETURN_DIST_TAG ? "Distributor" : "Seeka",
    writeOff: e.purpose === "MATERIAL_ISSUE",
    reason: e.remarks?.match(/Return \(([^)]+)\)/)?.[1] ?? null,
    note,
    createdBy: e.createdBy ?? null,
    postingAt: e.postingAt.toISOString(),
    units: e.items.reduce((s, i) => s + i.qty, 0),
    lines: e.items.map((i) => ({
      itemCode: i.item.itemCode,
      itemName: i.item.itemName,
      uom: i.item.stockUom,
      qty: i.qty,
    })),
    events,
    replacement: dealerHop
      ? {
          id: dealerHop.id,
          name: dealerHop.name,
          inTransit: !dealerHop.receivedAt,
          receivedAt: dealerHop.receivedAt?.toISOString() ?? null,
        }
      : null,
    replacementPendingAtDistributor: pendingAtDistributor,
  };
}
