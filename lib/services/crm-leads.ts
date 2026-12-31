import type { BookingStatus, Prisma, LeadStatus, LeadTemperature } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import { recordAudit } from "@/lib/services/audit-log";
import { notify } from "@/lib/services/crm-notifications";
import { scoreLead } from "@/lib/services/crm-analytics";
import { nextCrmCode, withCodeRetry } from "@/lib/crm-seq";
import {
  canAssignDealer,
  canAssignSalesperson,
  canRespondToAssignment,
  customerWhere,
  dealerRecordWhere,
  leadWhere,
  type CrmScope,
} from "@/lib/crm-access";
import {
  ACCEPTANCE_SLA_HOURS,
  OPEN_BOOKING,
  leadStatusError,
  missingCustomerDetails,
  normalizeMobile,
  pickDealer,
  routingReason,
  scoreDealers,
  type RoutingCandidate,
} from "@/lib/crm-rules";
import { assertLead, requireCentral } from "@/lib/crm-scope";
import { addPinCode } from "@/lib/services/crm-geo";
import { autoAssignSalesperson, logSalesAssignment } from "@/lib/services/crm-sales-assign";
import { assertVehicleModel } from "@/lib/services/crm-models";
import { routingSettings } from "@/lib/services/crm-routing-settings";
import {
  LOST_REASONS,
  STATUS_LABELS,
  type CaptureLeadValues,
  type LeadRow,
  type LeadDetail,
  type LeadStats,
} from "@/modules/crm/leads/schema";

const OPEN_STATUSES: LeadStatus[] = [
  "NEW", "ASSIGNED", "ACCEPTED", "CONTACT_PENDING", "CONTACTED", "INTERESTED",
  "TEST_DRIVE_SCHEDULED", "TEST_DRIVE_COMPLETED", "QUOTATION_SHARED", "NEGOTIATION",
  "BOOKING_INITIATED", "ON_HOLD",
];

// ── Routing ─────────────────────────────────────────────────────────────────
/** Active dealers serving a PIN, with what routing needs to decide. */
export async function routingCandidates(pinCode: string): Promise<RoutingCandidate[]> {
  const rows = await prisma.dealerPinCode.findMany({
    where: { pinCode: pinCode.trim(), active: true, dealer: { disabled: false } },
    include: {
      dealer: {
        select: { id: true, name: true, leadCapacity: true, authorizedModels: true, routingPriority: true },
      },
    },
  });
  if (!rows.length) return [];
  const open = await prisma.lead.groupBy({
    by: ["dealerId"],
    where: { dealerId: { in: rows.map((r) => r.dealerId) }, status: { in: OPEN_STATUSES } },
    _count: true,
  });
  const openBy = new Map(open.map((o) => [o.dealerId, o._count]));
  const h = await routingHistory(pinCode.trim(), rows.map((r) => r.dealerId));
  return rows.map((r) => ({
    dealerId: r.dealerId,
    dealer: r.dealer.name,
    isPrimary: r.isPrimary,
    routingPriority: r.dealer.routingPriority,
    openLeads: openBy.get(r.dealerId) ?? 0,
    leadCapacity: r.dealer.leadCapacity,
    authorizedModels: r.dealer.authorizedModels,
    conversion: h.conversion.get(r.dealerId) ?? null,
    avgAcceptHours: h.acceptHours.get(r.dealerId) ?? null,
    recentPinLeads: h.recentPin.get(r.dealerId) ?? 0,
    lastLeadAt: h.lastLead.get(r.dealerId) ?? null,
  }));
}

/** Too few leads in the window to judge a dealer's conversion. */
const MIN_LEADS_FOR_CONVERSION = 5;

/** What score-based routing reads about each dealer: conversion, speed, recent share of this PIN. */
async function routingHistory(pinCode: string, dealerIds: string[]) {
  const day = 86_400_000;
  const since90 = new Date(Date.now() - 90 * day), since7 = new Date(Date.now() - 7 * day);
  const [leads, bookings, accepted, recent, last] = await Promise.all([
    prisma.lead.groupBy({ by: ["dealerId"], where: { dealerId: { in: dealerIds }, createdAt: { gte: since90 } }, _count: true }),
    prisma.booking.groupBy({ by: ["dealerId"], where: { dealerId: { in: dealerIds }, leadId: { not: null }, status: { not: "CANCELLED" }, createdAt: { gte: since90 } }, _count: true }),
    // Only routed leads: a dealer's own walk-ins are "accepted" the moment they're typed in.
    prisma.leadAssignment.findMany({
      where: { toDealerId: { in: dealerIds }, type: { in: ["AUTO", "REASSIGN"] }, response: "ACCEPTED", respondedAt: { not: null }, at: { gte: since90 } },
      select: { toDealerId: true, at: true, respondedAt: true },
      take: 5000,
    }),
    prisma.leadAssignment.groupBy({
      by: ["toDealerId"],
      where: { toDealerId: { in: dealerIds }, type: { in: ["AUTO", "REASSIGN", "MANUAL"] }, at: { gte: since7 }, lead: { customer: { pinCode } } },
      _count: true,
    }),
    prisma.leadAssignment.groupBy({ by: ["toDealerId"], where: { toDealerId: { in: dealerIds } }, _max: { at: true } }),
  ]);
  const booked = new Map(bookings.map((b) => [b.dealerId, b._count]));
  const conversion = new Map<string, number>();
  for (const l of leads)
    if (l.dealerId && l._count >= MIN_LEADS_FOR_CONVERSION) conversion.set(l.dealerId, Math.min((booked.get(l.dealerId) ?? 0) / l._count, 1));
  const hours = new Map<string, number[]>();
  for (const a of accepted) {
    if (!a.toDealerId || !a.respondedAt) continue;
    hours.set(a.toDealerId, [...(hours.get(a.toDealerId) ?? []), (a.respondedAt.getTime() - a.at.getTime()) / 3_600_000]);
  }
  const acceptHours = new Map([...hours].map(([id, xs]) => [id, xs.reduce((t, x) => t + x, 0) / xs.length]));
  const recentPin = new Map(recent.filter((r) => r.toDealerId).map((r) => [r.toDealerId as string, r._count]));
  const lastLead = new Map(last.filter((r) => r.toDealerId && r._max.at).map((r) => [r.toDealerId as string, r._max.at as Date]));
  return { conversion, acceptHours, recentPin, lastLead };
}

/** Route (or re-route) a lead; records the assignment and notifies the dealer. */
async function routeLead(
  leadId: string,
  opts: { pin: string; model: string | null; existingDealerId: string | null; exclude: string[]; reason: string; from: string | null },
) {
  const candidates = opts.pin ? await routingCandidates(opts.pin) : [];
  const cfg = await routingSettings();
  // A returning customer goes back to their dealer; otherwise the configured rule decides.
  const ranked = cfg.mode === "SCORE" ? scoreDealers(candidates, { model: opts.model, exclude: opts.exclude, weights: cfg.weights, fairCapPct: cfg.fairCapPct }) : [];
  const returning = opts.existingDealerId ? ranked.find((r) => r.candidate.dealerId === opts.existingDealerId) : undefined;
  const picked = cfg.mode === "SCORE"
    ? (returning ?? ranked[0])?.candidate ?? null
    : pickDealer(candidates, { model: opts.model, existingDealerId: opts.existingDealerId, exclude: opts.exclude });
  const why = cfg.mode === "SCORE" && picked && !returning && ranked.length > 1 ? ` · ${routingReason(ranked)}` : returning ? " · returning customer" : "";
  const lead = await prisma.lead.update({
    where: { id: leadId },
    data: picked
      ? { dealerId: picked.dealerId, status: "ASSIGNED", acceptanceStatus: "PENDING", assignedAt: new Date(), acceptedAt: null, salespersonId: null }
      : { dealerId: null, status: "NEW", acceptanceStatus: null, assignedAt: null, acceptedAt: null, salespersonId: null },
    select: { name: true },
  });
  await prisma.leadAssignment.create({
    data: {
      leadId,
      fromDealerId: opts.from,
      toDealerId: picked?.dealerId ?? null,
      type: picked ? (opts.from ? "REASSIGN" : "AUTO") : "UNASSIGNED",
      reason: picked ? `${opts.reason}${why}` : `${opts.reason} — no eligible dealer, moved to the unassigned queue`,
      assignedBy: "System",
    },
  });
  await notify({
    event: picked ? "LeadAssigned" : "LeadUnassigned",
    entityType: "Lead",
    entityId: leadId,
    dealerId: picked?.dealerId ?? null,
    central: !picked,
    severity: picked ? "ACTION" : "WARNING",
    message: picked
      ? `${lead.name} assigned to ${picked.dealer} — accept within ${ACCEPTANCE_SLA_HOURS}h`
      : `${lead.name} needs a dealer (no eligible dealer for PIN ${opts.pin || "—"})`,
  });
  return picked;
}

// ── Capture ─────────────────────────────────────────────────────────────────
export type CaptureResult = {
  id: string;
  name: string;
  dealer: string | null;
  /** The mobile matched an existing customer; the lead was linked to them. */
  existingCustomer: { id: string; code: string; name: string } | null;
};

// Capture a lead (form, dealer walk-in or the public API). The customer is
// matched on a normalised mobile / alternate mobile; an existing customer is
// never overwritten — only blank fields are filled. A dealer-entered lead
// stays with that dealer; anything else is routed by PIN.
export async function captureLead(
  v: CaptureLeadValues & { externalRef?: string | null },
  ctx: {
    scope: CrmScope | null;
    createdBy: string;
    /** A dealership's own channel (its website key / Facebook page): the lead goes straight to it. */
    ownerDealerId?: string | null;
    /** How it came in (default MANUAL — typed in by staff). */
    channel?: "MANUAL" | "WEBSITE" | "META";
    /** A Seeka sales manager's capture goes to the dealer they pick (one of theirs) to accept. */
    forDealerId?: string | null;
  },
): Promise<CaptureResult> {
  // A Seeka sales manager must place the lead with one of their own dealers — left
  // to routing it could land outside their dealers (or unassigned) and out of their sight.
  if (ctx.scope?.level === "region") {
    if (!ctx.forDealerId) throw new HttpError(422, "Pick which of your dealers this lead is for.");
    if (!ctx.scope.dealerIds?.includes(ctx.forDealerId)) throw new HttpError(403, "You can only add leads for your own dealers.");
  } else if (ctx.forDealerId) ctx = { ...ctx, forDealerId: null }; // only a sales manager picks the dealer
  // Staff pick the model from Seeka's product list; website and ad leads keep whatever they sent.
  if ((ctx.channel ?? "MANUAL") === "MANUAL") v = { ...v, interestedModel: await assertVehicleModel(v.interestedModel) };
  // Same external reference = same inquiry re-sent by the website/ad platform.
  if (v.externalRef) {
    const dup = await prisma.lead.findFirst({
      where: { externalRef: v.externalRef },
      include: { dealer: { select: { name: true } } },
    });
    if (dup) return { id: dup.id, name: dup.name, dealer: dup.dealer?.name ?? null, existingCustomer: null };
  }

  const mobile = normalizeMobile(v.mobile);
  if (mobile.length < 10) throw new HttpError(422, "Enter a valid 10-digit mobile number");
  const altMobile = v.altMobile ? normalizeMobile(v.altMobile) : null;

  const findExisting = () =>
    prisma.crmCustomer.findFirst({
      where: {
        OR: [
          { mobile },
          { altMobile: mobile },
          ...(altMobile ? [{ mobile: altMobile }, { altMobile }] : []),
        ],
      },
    });
  // Looked up again on every attempt: if the same customer is captured twice at
  // once (double submit, a webhook retry), the second attempt finds the record
  // the first one created instead of failing on the unique mobile.
  let existing = null as Awaited<ReturnType<typeof findExisting>>;

  const customer = await withCodeRetry(async () => {
    existing = await findExisting();
    if (existing) {
      // Fill only what's missing — the original record and source stay.
      return prisma.crmCustomer.update({
        where: { id: existing.id },
        data: {
          altMobile: existing.altMobile ?? (altMobile && altMobile !== existing.mobile ? altMobile : undefined),
          email: existing.email ?? (v.email?.trim() || undefined),
          city: existing.city ?? (v.city?.trim() || undefined),
          state: existing.state ?? (v.state?.trim() || undefined),
          pinCode: existing.pinCode ?? (v.pinCode?.trim() || undefined),
          // Consent given on a new inquiry counts; it is never silently revoked here.
          consent: v.consent ? true : undefined,
        },
      });
    }
    return prisma.crmCustomer.create({
      data: {
        code: await nextCrmCode("customer"),
        name: v.name.trim(),
        mobile,
        altMobile,
        email: v.email?.trim() || null,
        city: v.city?.trim() || null,
        state: v.state?.trim() || null,
        pinCode: v.pinCode?.trim() || null,
        source: v.source, // original acquisition source — set once
        consent: !!v.consent,
      },
    });
  });

  // A dealer-side user captures for their own dealership (walk-in / phone).
  const s = ctx.scope;
  // A dealership's own channel counts only while the dealership is active —
  // otherwise the lead is routed like any central one rather than lost.
  const channelDealer = ctx.ownerDealerId
    ? await prisma.dealer.findFirst({ where: { id: ctx.ownerDealerId, disabled: false }, select: { id: true } })
    : null;
  const ownDealer = s && s.level !== "central" && s.level !== "region" ? s.dealerId : channelDealer?.id ?? null;
  const lead = await withCodeRetry(async () =>
    prisma.lead.create({
      data: {
        name: await nextCrmCode("lead"),
        customerId: customer.id,
        source: v.source,
        sourceCategory: v.sourceCategory?.trim() || null,
        campaign: v.campaign?.trim() || null,
        referralName: v.referralName?.trim() || null,
        landingPage: v.landingPage?.trim() || null,
        utmSource: v.utmSource?.trim() || null,
        utmMedium: v.utmMedium?.trim() || null,
        utmCampaign: v.utmCampaign?.trim() || null,
        externalRef: v.externalRef || null,
        channel: ctx.channel ?? "MANUAL",
        interestedModel: v.interestedModel?.trim() || null,
        accessories: [...new Set((v.accessories ?? []).map((a) => a.trim()).filter(Boolean))].slice(0, 20),
        // Conversion credit: a lead a dealership captures itself is its own; everything else Seeka brought in.
        origin: ownDealer ? "DEALER" : "CENTRAL",
        vehicleCategory: v.vehicleCategory?.trim() || null,
        purchaseTimeline: v.purchaseTimeline?.trim() || null,
        priority: v.priority || "NORMAL",
        message: [
          v.message?.trim(),
          existing && existing.name.trim().toLowerCase() !== v.name.trim().toLowerCase()
            ? `Name given on this inquiry: ${v.name.trim()}`
            : null,
        ]
          .filter(Boolean)
          .join("\n") || null,
        status: ownDealer ? "ACCEPTED" : "NEW",
        dealerId: ownDealer,
        acceptanceStatus: ownDealer ? "ACCEPTED" : null,
        assignedAt: ownDealer ? new Date() : null,
        acceptedAt: ownDealer ? new Date() : null,
        salespersonId: ownDealer && s?.level === "sales" ? s.userId : null,
      },
      include: { dealer: { select: { name: true } } },
    }),
  );

  let dealerName = lead.dealer?.name ?? null;
  if (ownDealer) {
    await prisma.leadAssignment.create({
      data: { leadId: lead.id, toDealerId: ownDealer, type: "MANUAL", reason: channelDealer ? `From the dealership's own ${v.source}` : "Captured by the dealership", assignedBy: ctx.createdBy, response: "ACCEPTED", respondedBy: ctx.createdBy, respondedAt: new Date() },
    });
    // A salesperson's own capture is theirs; otherwise the dealership's mode decides.
    if (lead.salespersonId)
      await logSalesAssignment({ leadId: lead.id, userId: lead.salespersonId, userName: ctx.createdBy, mode: "MANUAL", reason: "Captured it themselves", by: ctx.createdBy });
    else await autoAssignSalesperson(lead.id);
  } else if (ctx.forDealerId) {
    // A Seeka sales manager placed it with one of their dealers — the dealer accepts it as usual.
    const d = await prisma.dealer.findFirst({ where: { id: ctx.forDealerId, disabled: false }, select: { id: true, name: true } });
    if (!d) throw new HttpError(409, "That dealer is inactive and can't receive leads.");
    await prisma.lead.update({
      where: { id: lead.id },
      data: { dealerId: d.id, status: "ASSIGNED", acceptanceStatus: "PENDING", assignedAt: new Date() },
    });
    await prisma.leadAssignment.create({
      data: { leadId: lead.id, toDealerId: d.id, type: "MANUAL", reason: "Added by the Seeka sales manager", assignedBy: ctx.createdBy },
    });
    await notify({
      event: "LeadAssigned", entityType: "Lead", entityId: lead.id, dealerId: d.id, central: false, severity: "ACTION",
      message: `${lead.name} assigned to ${d.name} — accept within ${ACCEPTANCE_SLA_HOURS}h`,
    });
    dealerName = d.name;
  } else {
    // Existing relationship: the dealer that last handled this customer.
    const prev = existing
      ? await prisma.lead.findFirst({
          where: { customerId: customer.id, dealerId: { not: null }, id: { not: lead.id } },
          orderBy: { createdAt: "desc" },
          select: { dealerId: true },
        })
      : null;
    const pin = v.pinCode?.trim() || customer.pinCode || "";
    const picked = await routeLead(lead.id, {
      pin,
      model: lead.interestedModel,
      existingDealerId: prev?.dealerId ?? null,
      exclude: [],
      reason: pin ? `Auto-routed by PIN ${pin}` : "No PIN code",
      from: null,
    });
    dealerName = picked?.dealer ?? null;
  }

  await recordAudit(prisma, {
    entity: "Lead", entityId: lead.id, entityLabel: lead.name, action: "CREATED",
    actor: ctx.createdBy, detail: { source: v.source, existingCustomer: !!existing },
  });
  return {
    id: lead.id,
    name: lead.name,
    dealer: dealerName,
    existingCustomer: existing ? { id: existing.id, code: existing.code, name: existing.name } : null,
  };
}

// ── Dealer acceptance ───────────────────────────────────────────────────────
/** Dealers that already rejected / timed out on this lead (never re-offered). */
async function declinedDealers(leadId: string) {
  const rows = await prisma.leadAssignment.findMany({
    where: { leadId, response: { in: ["REJECTED", "TIMED_OUT"] }, toDealerId: { not: null } },
    select: { toDealerId: true },
  });
  return rows.map((r) => r.toDealerId!);
}

async function latestAssignment(leadId: string, dealerId: string) {
  return prisma.leadAssignment.findFirst({
    where: { leadId, toDealerId: dealerId },
    orderBy: { at: "desc" },
    select: { id: true },
  });
}

export async function respondToAssignment(
  s: CrmScope,
  id: string,
  v: { accept: boolean; note?: string | null },
) {
  if (!canRespondToAssignment(s)) throw new HttpError(403, "Only the dealership can accept or reject a lead.");
  const lead = await assertLead(s, id);
  const full = await prisma.lead.findUnique({
    where: { id },
    select: { name: true, dealerId: true, acceptanceStatus: true, interestedModel: true, customer: { select: { pinCode: true } } },
  });
  if (!full?.dealerId || full.acceptanceStatus !== "PENDING")
    throw new HttpError(409, "This lead is not waiting for acceptance.");
  if (!v.accept && !v.note?.trim()) throw new HttpError(422, "Give a reason for rejecting the lead.");

  const a = await latestAssignment(id, full.dealerId);
  if (a)
    await prisma.leadAssignment.update({
      where: { id: a.id },
      data: { response: v.accept ? "ACCEPTED" : "REJECTED", responseNote: v.note?.trim() || null, respondedBy: s.userName, respondedAt: new Date() },
    });
  await recordAudit(prisma, {
    entity: "Lead", entityId: id, entityLabel: full.name,
    action: v.accept ? "ACCEPTED" : "REJECTED", actor: s.userName, reason: v.note,
  });

  if (v.accept) {
    await prisma.lead.update({
      where: { id },
      data: { acceptanceStatus: "ACCEPTED", acceptedAt: new Date(), status: lead.status === "ASSIGNED" ? "ACCEPTED" : undefined },
    });
    // On an AUTO dealership the accepted lead goes straight to a salesperson.
    await autoAssignSalesperson(id);
    return;
  }
  // Rejected: offer it to the next eligible dealer, else the unassigned queue.
  await routeLead(id, {
    pin: full.customer.pinCode ?? "",
    model: full.interestedModel,
    existingDealerId: null,
    exclude: [...(await declinedDealers(id)), full.dealerId],
    reason: `Rejected by previous dealer: ${v.note!.trim()}`,
    from: full.dealerId,
  });
}

/** A dealer stopped being active: re-route every lead still waiting for its acceptance. */
export async function rerouteDealerLeads(dealerId: string, reason: string): Promise<number> {
  const waiting = await prisma.lead.findMany({
    where: { dealerId, acceptanceStatus: "PENDING" },
    select: { id: true, interestedModel: true, customer: { select: { pinCode: true } } },
    take: 500,
  });
  for (const l of waiting) {
    const claim = await prisma.lead.updateMany({ where: { id: l.id, acceptanceStatus: "PENDING", dealerId }, data: { acceptanceStatus: "TIMED_OUT" } });
    if (!claim.count) continue;
    await routeLead(l.id, {
      pin: l.customer.pinCode ?? "",
      model: l.interestedModel,
      existingDealerId: null,
      exclude: [...(await declinedDealers(l.id)), dealerId],
      reason,
      from: dealerId,
    });
  }
  return waiting.length;
}

/**
 * Leads not accepted within the SLA time out and move to the next eligible
 * dealer. Runs lazily on lead reads and from the /api/cron/crm-sla endpoint.
 */
export async function expireStaleAssignments(): Promise<number> {
  const cutoff = new Date(Date.now() - ACCEPTANCE_SLA_HOURS * 3600_000);
  const stale = await prisma.lead.findMany({
    where: { acceptanceStatus: "PENDING", assignedAt: { lt: cutoff }, dealerId: { not: null } },
    select: { id: true, name: true, dealerId: true, interestedModel: true, customer: { select: { pinCode: true } } },
    take: 50,
  });
  for (const l of stale) {
    // Claim it so two concurrent sweeps don't both re-route.
    const claim = await prisma.lead.updateMany({
      where: { id: l.id, acceptanceStatus: "PENDING" },
      data: { acceptanceStatus: "TIMED_OUT" },
    });
    if (!claim.count) continue;
    const a = await latestAssignment(l.id, l.dealerId!);
    if (a)
      await prisma.leadAssignment.update({
        where: { id: a.id },
        data: { response: "TIMED_OUT", respondedBy: "System", respondedAt: new Date() },
      });
    await routeLead(l.id, {
      pin: l.customer.pinCode ?? "",
      model: l.interestedModel,
      existingDealerId: null,
      exclude: [...(await declinedDealers(l.id)), l.dealerId!],
      reason: `Not accepted within ${ACCEPTANCE_SLA_HOURS}h`,
      from: l.dealerId,
    });
  }
  return stale.length;
}

// ── Reads ───────────────────────────────────────────────────────────────────
type Row = Prisma.LeadGetPayload<{
  include: {
    customer: { select: { name: true; mobile: true; pinCode: true; convertedAt: true } };
    dealer: { select: { name: true } };
    salesUser: { select: { name: true } };
  };
}>;

function toRow(r: Row): LeadRow {
  return {
    id: r.id,
    name: r.name,
    customerId: r.customerId,
    customer: r.customer.name,
    mobile: r.customer.mobile,
    source: r.source,
    interestedModel: r.interestedModel,
    status: r.status,
    temperature: r.temperature,
    dealer: r.dealer?.name ?? null,
    salesperson: r.salesUser?.name ?? null,
    acceptanceStatus: r.acceptanceStatus,
    pinCode: r.customer.pinCode,
    isCustomer: !!r.customer.convertedAt,
    createdAt: r.createdAt.toISOString(),
    origin: r.origin,
    channel: r.channel,
  };
}

export async function listLeads(
  s: CrmScope,
  p: ListParams,
  filters: {
    status?: string; dealerId?: string; unassigned?: boolean; mine?: boolean; pending?: boolean;
    /** YES = converted into a customer · NO = still only a lead. */
    converted?: string;
    /** Who brought it in: CENTRAL (Seeka) | DEALER (the dealership itself). */
    origin?: string;
    /** How it came in: MANUAL | WEBSITE | META. */
    channel?: string;
  },
): Promise<ListResponse<LeadRow>> {
  await expireStaleAssignments().catch(() => 0);
  const and: Prisma.LeadWhereInput[] = [leadWhere(s) as Prisma.LeadWhereInput];
  // The unassigned queue belongs to the central team alone.
  if (filters.unassigned) and.push(s.level === "central" ? { dealerId: null } : { id: { in: [] } });
  else if (filters.dealerId) and.push({ dealerId: filters.dealerId });
  if (filters.mine) and.push({ salespersonId: s.userId });
  if (filters.pending) and.push({ acceptanceStatus: "PENDING" });
  if (filters.status && filters.status !== "all") and.push({ status: filters.status as LeadStatus });
  if (filters.origin === "CENTRAL" || filters.origin === "DEALER") and.push({ origin: filters.origin });
  if (filters.converted === "YES") and.push({ customer: { convertedAt: { not: null } } });
  else if (filters.converted === "NO") and.push({ customer: { convertedAt: null } });
  if (filters.channel && ["MANUAL", "WEBSITE", "META"].includes(filters.channel)) and.push({ channel: filters.channel });
  if (p.search)
    and.push({
      OR: [
        { name: { contains: p.search, mode: "insensitive" } },
        { customer: { name: { contains: p.search, mode: "insensitive" } } },
        { customer: { mobile: { contains: p.search.replace(/\D/g, "") || p.search, mode: "insensitive" } } },
      ],
    });
  const where: Prisma.LeadWhereInput = { AND: and };
  const orderBy = parseSort(p.sort, ["name", "status", "createdAt"], { createdAt: "desc" });
  const [rows, total] = await Promise.all([
    prisma.lead.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        customer: { select: { name: true, mobile: true, pinCode: true, convertedAt: true } },
        dealer: { select: { name: true } },
        salesUser: { select: { name: true } },
      },
    }),
    prisma.lead.count({ where }),
  ]);
  return { rows: rows.map(toRow), total, page: p.page, limit: p.limit };
}

export async function getLead(s: CrmScope, id: string): Promise<LeadDetail> {
  await assertLead(s, id);
  const r = await prisma.lead.findUnique({
    where: { id },
    include: {
      customer: true,
      dealer: { select: { name: true } },
      salesUser: { select: { name: true } },
      assignments: { orderBy: { at: "desc" } },
      salesAssignments: { orderBy: { at: "desc" } },
    },
  });
  if (!r) throw new HttpError(404, "Lead not found");
  const dealerNames = new Map<string, string>();
  const ids = [
    ...new Set(r.assignments.flatMap((a) => [a.fromDealerId, a.toDealerId]).filter(Boolean) as string[]),
  ];
  if (ids.length) {
    const ds = await prisma.dealer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
    // Other dealerships stay anonymous outside central.
    ds.forEach((d) => dealerNames.set(d.id, s.dealerIds === null || s.dealerIds.includes(d.id) ? d.name : "Another dealer"));
  }
  // Central only: dealers already serving the lead's PIN (drives "add PIN to coverage").
  const pin = r.customer.pinCode?.trim() ?? "";
  const pinDealerIds =
    s.level === "central" && /^\d{6}$/.test(pin)
      ? (await prisma.dealerPinCode.findMany({ where: { pinCode: pin }, select: { dealerId: true } })).map((x) => x.dealerId)
      : null;
  return {
    pinDealerIds,
    id: r.id,
    name: r.name,
    status: r.status,
    temperature: r.temperature,
    source: r.source,
    campaign: r.campaign,
    referralName: r.referralName,
    utm: [r.utmSource, r.utmMedium, r.utmCampaign].some(Boolean)
      ? { source: r.utmSource, medium: r.utmMedium, campaign: r.utmCampaign }
      : null,
    interestedModel: r.interestedModel,
    purchaseTimeline: r.purchaseTimeline,
    accessories: r.accessories,
    origin: r.origin,
    priority: r.priority,
    message: r.message,
    lostReason: r.lostReason,
    dealerId: r.dealerId,
    dealer: r.dealer?.name ?? null,
    salespersonId: r.salespersonId,
    salesperson: r.salesUser?.name ?? null,
    acceptanceStatus: r.acceptanceStatus,
    assignedAt: r.assignedAt?.toISOString() ?? null,
    qualification: {
      budgetRange: r.budgetRange,
      intendedUsage: r.intendedUsage,
      financeRequired: r.financeRequired,
      decisionMaker: r.decisionMaker,
      objections: r.objections,
    },
    createdAt: r.createdAt.toISOString(),
    ...scoreLead(r.status, r.temperature),
    customer: {
      id: r.customer.id, code: r.customer.code, name: r.customer.name,
      mobile: r.customer.mobile, email: r.customer.email, city: r.customer.city,
      pinCode: r.customer.pinCode, source: r.customer.source,
      altMobile: r.customer.altMobile, state: r.customer.state, address: r.customer.address,
      convertedAt: r.customer.convertedAt?.toISOString() ?? null, convertedBy: r.customer.convertedBy,
    },
    assignments: [
      ...r.assignments.map((a) => ({
        id: a.id,
        type: a.type,
        from: a.fromDealerId ? (dealerNames.get(a.fromDealerId) ?? "—") : null,
        to: a.toDealerId ? (dealerNames.get(a.toDealerId) ?? "—") : null,
        reason: a.reason,
        by: a.assignedBy,
        response: a.response,
        responseNote: a.responseNote,
        at: a.at.toISOString(),
      })),
      // Hand-overs to a salesperson inside the dealership.
      ...r.salesAssignments.map((a) => ({
        id: a.id,
        type: a.mode === "AUTO" ? "SALESPERSON_AUTO" : "SALESPERSON",
        from: null,
        to: a.userName ?? "No salesperson",
        reason: a.reason,
        by: a.by,
        response: null,
        responseNote: null,
        at: a.at.toISOString(),
      })),
    ].sort((a, b) => b.at.localeCompare(a.at)),
  };
}

// ── Writes ──────────────────────────────────────────────────────────────────
export async function assignLead(
  s: CrmScope,
  id: string,
  dealerId: string,
  reason?: string | null,
  opts: { addPinToCoverage?: boolean } = {},
): Promise<{ pinAdded: string | null }> {
  if (!canAssignDealer(s)) throw new HttpError(403, "Only the central team or a regional manager can assign leads to a dealer.");
  // Network coverage is central's to change.
  if (opts.addPinToCoverage) requireCentral(s);
  const lead = await assertLead(s, id);
  if (lead.status === "CONVERTED") throw new HttpError(409, "A converted lead can't be reassigned.");
  if (lead.dealerId === dealerId) throw new HttpError(409, "The lead is already with this dealer.");
  // A sales manager only moves a lead between their own dealers.
  if (s.dealerIds !== null && (!s.dealerIds.includes(dealerId) || !lead.dealerId || !s.dealerIds.includes(lead.dealerId)))
    throw new HttpError(403, "You can only move leads between your own dealers.");
  const dealer = await prisma.dealer.findUnique({ where: { id: dealerId }, select: { name: true, disabled: true } });
  if (!dealer) throw new HttpError(404, "Dealer not found");
  if (dealer.disabled) throw new HttpError(409, `${dealer.name} is inactive and can't receive leads.`);
  if (lead.dealerId && !reason?.trim()) throw new HttpError(422, "Give a reason for reassigning the lead.");

  const type = lead.dealerId ? "REASSIGN" : "MANUAL";
  const updated = await prisma.$transaction(async (tx) => {
    await tx.leadAssignment.create({
      data: { leadId: id, fromDealerId: lead.dealerId, toDealerId: dealerId, type, reason: reason?.trim() || null, assignedBy: s.userName },
    });
    return tx.lead.update({
      where: { id },
      data: {
        dealerId,
        salespersonId: null,
        acceptanceStatus: "PENDING",
        assignedAt: new Date(),
        acceptedAt: null,
        status: ["NEW", "ASSIGNED", "ACCEPTED"].includes(lead.status) ? "ASSIGNED" : undefined,
      },
      select: { name: true },
    });
  });
  await recordAudit(prisma, {
    entity: "Lead", entityId: id, entityLabel: updated.name, action: type,
    actor: s.userName, reason, detail: { from: lead.dealerId, to: dealerId },
  });
  await notify({
    event: lead.dealerId ? "LeadReassigned" : "LeadAssigned",
    entityType: "Lead", entityId: id, dealerId, severity: "ACTION",
    message: `${updated.name} assigned to ${dealer.name} — accept within ${ACCEPTANCE_SLA_HOURS}h`,
  });
  if (lead.dealerId)
    await notify({
      event: "LeadReassigned", entityType: "Lead", entityId: id, dealerId: lead.dealerId, central: false,
      message: `${updated.name} was moved to another dealer${reason ? `: ${reason}` : ""}`,
    });

  // Central: also let this dealer serve the lead's PIN from now on.
  let pinAdded: string | null = null;
  if (opts.addPinToCoverage) {
    const c = await prisma.crmCustomer.findUnique({ where: { id: lead.customerId }, select: { pinCode: true } });
    const pin = c?.pinCode?.trim() ?? "";
    if (/^\d{6}$/.test(pin)) {
      const [mapped, primary] = await Promise.all([
        prisma.dealerPinCode.findUnique({ where: { pinCode_dealerId: { pinCode: pin, dealerId } }, select: { id: true } }),
        prisma.dealerPinCode.findFirst({ where: { pinCode: pin, isPrimary: true }, select: { id: true } }),
      ]);
      if (!mapped) {
        // Primary only when the PIN has no primary dealer yet.
        await addPinCode(s, { pinCode: pin, dealerId, isPrimary: !primary });
        pinAdded = pin;
      }
    }
  }
  return { pinAdded };
}

/** Salespeople (active dealer logins) a lead at this dealership can go to. */
export async function listSalespeople(s: CrmScope, dealerId: string) {
  if (s.dealerIds !== null && !s.dealerIds.includes(dealerId)) throw new HttpError(403, "Not your dealership.");
  const users = await prisma.user.findMany({
    where: { dealerId, disabled: false },
    select: { id: true, name: true, crmRole: true },
    orderBy: { name: "asc" },
  });
  return users;
}

export async function setSalesperson(s: CrmScope, id: string, userId: string | null) {
  if (!canAssignSalesperson(s)) throw new HttpError(403, "Only a manager can hand leads to salespeople.");
  const lead = await assertLead(s, id);
  if (!lead.dealerId) throw new HttpError(409, "Assign the lead to a dealer first.");
  let name: string | null = null;
  if (userId) {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, dealerId: true, disabled: true } });
    if (!u || u.disabled || u.dealerId !== lead.dealerId)
      throw new HttpError(422, "Pick an active salesperson of this dealership.");
    name = u.name;
  }
  const updated = await prisma.lead.update({
    where: { id },
    data: { salespersonId: userId, salesperson: name },
    select: { name: true },
  });
  await recordAudit(prisma, {
    entity: "Lead", entityId: id, entityLabel: updated.name, action: "SALESPERSON_SET",
    actor: s.userName, detail: { salesperson: name },
  });
  await logSalesAssignment({ leadId: id, userId, userName: name, mode: "MANUAL", reason: userId ? null : "Cleared", by: s.userName });
  if (userId)
    await notify({
      event: "LeadAssignedToYou", entityType: "Lead", entityId: id, userIds: [userId], central: false,
      message: `${updated.name} is now yours`,
    });
}

export async function updateLead(
  s: CrmScope,
  id: string,
  v: {
    status?: string;
    temperature?: string | null;
    lostReason?: string | null;
    budgetRange?: string | null;
    intendedUsage?: string | null;
    financeRequired?: boolean | null;
    decisionMaker?: string | null;
    objections?: string | null;
    purchaseTimeline?: string | null;
    /** The model the customer wants — picked from Seeka's products (e.g. decided later). */
    interestedModel?: string | null;
  },
): Promise<void> {
  const lead = await assertLead(s, id);
  const data: Prisma.LeadUpdateInput = {};
  let modelChange: { from: string | null; to: string | null } | null = null;
  if (v.interestedModel !== undefined) {
    const to = await assertVehicleModel(v.interestedModel);
    const from = (await prisma.lead.findUnique({ where: { id }, select: { interestedModel: true } }))?.interestedModel ?? null;
    if (to !== from) { data.interestedModel = to; modelChange = { from, to }; }
  }
  if (v.status && v.status !== lead.status) {
    const err = leadStatusError(lead.status, v.status);
    if (err) throw new HttpError(422, err);
    if (v.status === "LOST") {
      if (!v.lostReason || !(LOST_REASONS as readonly string[]).includes(v.lostReason))
        throw new HttpError(422, "Pick why the lead was lost.");
      data.lostReason = v.lostReason;
    }
    data.status = v.status as LeadStatus;
  }
  if (v.temperature !== undefined) data.temperature = (v.temperature || null) as LeadTemperature | null;
  for (const k of ["budgetRange", "intendedUsage", "decisionMaker", "objections", "purchaseTimeline"] as const)
    if (v[k] !== undefined) data[k] = v[k]?.trim() || null;
  if (v.financeRequired !== undefined) data.financeRequired = v.financeRequired;
  const prevTemp = v.temperature !== undefined
    ? (await prisma.lead.findUnique({ where: { id }, select: { temperature: true } }))?.temperature ?? null
    : null;
  const updated = await prisma.lead.update({ where: { id }, data, select: { name: true } });
  if (data.status)
    await recordAudit(prisma, {
      entity: "Lead", entityId: id, entityLabel: updated.name, action: "STATUS_CHANGED",
      actor: s.userName, reason: v.lostReason ?? null, detail: { from: lead.status, to: v.status },
    });
  if (modelChange)
    await recordAudit(prisma, {
      entity: "Lead", entityId: id, entityLabel: updated.name, action: "MODEL_CHANGED", actor: s.userName, detail: modelChange,
    });
  // Temperature changes show on the lead's history too.
  if (v.temperature !== undefined && (v.temperature || null) !== prevTemp)
    await recordAudit(prisma, {
      entity: "Lead", entityId: id, entityLabel: updated.name, action: "TEMPERATURE_CHANGED",
      actor: s.userName, detail: { from: prevTemp, to: v.temperature || null },
    });
}

// Delete a spam / invalid lead. Blocked once it has a booking (that's a real
// lead — mark it Lost instead). FollowUps/assignments cascade; quotations and
// test drives are just unlinked (onDelete: SetNull).
export async function deleteLead(s: CrmScope, id: string): Promise<void> {
  await assertLead(s, id);
  const booking = await prisma.booking.findFirst({
    where: { leadId: id },
    select: { name: true },
  });
  if (booking)
    throw new HttpError(
      409,
      `This lead has a booking (${booking.name}) — mark it Lost instead of deleting.`,
    );
  const named = await prisma.lead.findUnique({ where: { id }, select: { name: true } });
  await prisma.lead.delete({ where: { id } });
  await recordAudit(prisma, {
    entity: "Lead",
    entityId: id,
    entityLabel: named?.name ?? id,
    action: "DELETED",
    actor: s.userName,
  });
}

export type CustomerFilters = {
  /** PROSPECT (no booking) | BOOKED (open booking) | BOUGHT (a completed booking). */
  stage?: string;
  source?: string;
  /** Who brought them in: CENTRAL (Seeka) | DEALER — from their leads. */
  origin?: string;
  /** Central / region: customers with a lead at this dealership. */
  dealerId?: string;
  /** COMPLETE | INCOMPLETE — contact details a booking needs (email, mobile, PIN). */
  details?: string;
  /** YES | NO */
  consent?: string;
  /** Added in the last N days. */
  days?: number;
};

export type CustomerListRow = {
  id: string; code: string; name: string; mobile: string; city: string | null; source: string | null;
  leadCount: number; createdAt: string; stage: "PROSPECT" | "BOOKED" | "BOUGHT"; incomplete: boolean;
};

const OPEN_BOOKING_LIST = [...OPEN_BOOKING] as BookingStatus[];

export async function listCrmCustomers(s: CrmScope, p: ListParams, f: CustomerFilters = {}): Promise<ListResponse<CustomerListRow>> {
  // Only people a lead was converted for (or who booked / bought directly) are customers.
  const and: Prisma.CrmCustomerWhereInput[] = [customerWhere(s) as Prisma.CrmCustomerWhereInput, { convertedAt: { not: null } }];
  if (p.search)
    and.push({
      OR: [
        { name: { contains: p.search, mode: "insensitive" } },
        { mobile: { contains: p.search.replace(/\D/g, "") || p.search, mode: "insensitive" } },
        { email: { contains: p.search, mode: "insensitive" } },
        { code: { contains: p.search, mode: "insensitive" } },
        { city: { contains: p.search, mode: "insensitive" } },
      ],
    });
  // Stage, from their bookings (bought wins over an open booking).
  const myBookings = dealerRecordWhere(s) as Prisma.BookingWhereInput;
  if (f.stage === "BOUGHT") and.push({ bookings: { some: { AND: [myBookings, { status: "COMPLETED" }] } } });
  else if (f.stage === "BOOKED")
    and.push({ bookings: { some: { AND: [myBookings, { status: { in: OPEN_BOOKING_LIST } }] }, none: { AND: [myBookings, { status: "COMPLETED" }] } } });
  else if (f.stage === "PROSPECT") and.push({ bookings: { none: { AND: [myBookings, { status: { in: [...OPEN_BOOKING_LIST, "COMPLETED"] } }] } } });
  if (f.source) and.push({ source: f.source });
  // Seeka / dealership filters look at the customer's leads, within what the user can see.
  const visibleLeads = leadWhere(s) as Prisma.LeadWhereInput;
  if (f.origin === "CENTRAL" || f.origin === "DEALER") and.push({ leads: { some: { AND: [visibleLeads, { origin: f.origin }] } } });
  if (f.dealerId) {
    if (s.dealerIds !== null && !s.dealerIds.includes(f.dealerId)) and.push({ id: { in: [] } });
    else and.push({ leads: { some: { dealerId: f.dealerId } } });
  }
  // Same rule as missingCustomerDetails: email, 10-digit mobile and 6-digit PIN.
  const incompleteWhere: Prisma.CrmCustomerWhereInput = {
    OR: [{ email: null }, { email: "" }, { pinCode: null }, { pinCode: "" }],
  };
  if (f.details === "INCOMPLETE") and.push(incompleteWhere);
  else if (f.details === "COMPLETE") and.push({ NOT: incompleteWhere });
  if (f.consent === "YES") and.push({ consent: true });
  else if (f.consent === "NO") and.push({ consent: false });
  if (f.days && f.days > 0) and.push({ createdAt: { gte: new Date(Date.now() - f.days * 86400_000) } });

  const where: Prisma.CrmCustomerWhereInput = { AND: and };
  const [rows, total] = await Promise.all([
    prisma.crmCustomer.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        // Counts / stage only from what this user may see (a shared customer's other dealers stay hidden).
        _count: { select: { leads: { where: visibleLeads } } },
        bookings: { where: { AND: [dealerRecordWhere(s) as Prisma.BookingWhereInput, { status: { in: [...OPEN_BOOKING_LIST, "COMPLETED"] } }] }, select: { status: true } },
      },
    }),
    prisma.crmCustomer.count({ where }),
  ]);
  return {
    rows: rows.map((c) => ({
      id: c.id, code: c.code, name: c.name, mobile: c.mobile, city: c.city,
      source: c.source, leadCount: c._count.leads, createdAt: c.createdAt.toISOString(),
      stage: c.bookings.some((b) => b.status === "COMPLETED") ? "BOUGHT" : c.bookings.length ? "BOOKED" : "PROSPECT",
      incomplete: missingCustomerDetails(c).length > 0,
    })),
    total, page: p.page, limit: p.limit,
  };
}

export type CustomerStats = { total: number; notBooked: number; booked: number; bought: number; newThisMonth: number; incomplete: number };

/** Headline numbers for the Customers page — same scope and stage rules as the list. */
export async function customerStats(s: CrmScope): Promise<CustomerStats> {
  const base: Prisma.CrmCustomerWhereInput = { AND: [customerWhere(s) as Prisma.CrmCustomerWhereInput, { convertedAt: { not: null } }] };
  const mine = dealerRecordWhere(s) as Prisma.BookingWhereInput;
  const count = (extra: Prisma.CrmCustomerWhereInput) => prisma.crmCustomer.count({ where: { AND: [base, extra] } });
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const [total, bought, booked, newThisMonth, incomplete] = await Promise.all([
    count({}),
    count({ bookings: { some: { AND: [mine, { status: "COMPLETED" }] } } }),
    count({ bookings: { some: { AND: [mine, { status: { in: OPEN_BOOKING_LIST } }] }, none: { AND: [mine, { status: "COMPLETED" }] } } }),
    count({ convertedAt: { gte: monthStart } }),
    count({ OR: [{ email: null }, { email: "" }, { pinCode: null }, { pinCode: "" }] }),
  ]);
  return { total, notBooked: Math.max(total - bought - booked, 0), booked, bought, newThisMonth, incomplete };
}

/** Values for the customer filters (sources actually in use). */
export async function customerFilterOptions(s: CrmScope) {
  const sources = await prisma.crmCustomer.groupBy({
    by: ["source"], where: { AND: [customerWhere(s) as Prisma.CrmCustomerWhereInput, { convertedAt: { not: null } }] }, _count: true, orderBy: { _count: { source: "desc" } },
  });
  return { sources: sources.map((r) => r.source).filter(Boolean) as string[] };
}

export async function leadStats(s: CrmScope): Promise<LeadStats> {
  await expireStaleAssignments().catch(() => 0);
  const where = leadWhere(s) as Prisma.LeadWhereInput;
  const [byStatus, byTemp, bySrc, unassigned, pending] = await Promise.all([
    prisma.lead.groupBy({ by: ["status"], where, _count: true }),
    prisma.lead.groupBy({ by: ["temperature"], where, _count: true }),
    prisma.lead.groupBy({ by: ["source"], where, _count: true }),
    s.level === "central" ? prisma.lead.count({ where: { dealerId: null, status: { not: "LOST" } } }) : Promise.resolve(0),
    prisma.lead.count({ where: { AND: [where, { acceptanceStatus: "PENDING" }] } }),
  ]);
  const total = byStatus.reduce((acc, g) => acc + g._count, 0);
  const tempCount = (t: string) => byTemp.find((g) => g.temperature === t)?._count ?? 0;
  return {
    total,
    unassigned,
    pendingAcceptance: pending,
    hot: tempCount("HOT"),
    warm: tempCount("WARM"),
    cold: tempCount("COLD"),
    converted: byStatus.find((g) => g.status === "CONVERTED")?._count ?? 0,
    byStatus: byStatus
      .map((g) => ({ name: STATUS_LABELS[g.status as keyof typeof STATUS_LABELS] ?? g.status, value: g._count }))
      .sort((a, b) => b.value - a.value),
    bySource: bySrc.map((g) => ({ name: g.source, value: g._count })).sort((a, b) => b.value - a.value),
  };
}
