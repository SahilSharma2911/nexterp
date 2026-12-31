import type { ComplaintPriority, ComplaintStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { notify } from "@/lib/services/crm-notifications";
import { istTime, notifyCustomer } from "@/lib/services/crm-comms";
import { nextCrmCode, withCodeRetry } from "@/lib/crm-seq";
import { assertCustomer } from "@/lib/crm-scope";
import { canApproveDiscount, canAssignSalesperson, complaintWhere, dealerRecordWhere, leadWhere, type CrmScope } from "@/lib/crm-access";
import {
  COMPLAINT_CATEGORY_LABELS, COMPLAINT_STATUS_LABELS, TICKET_STAGES, TICKET_STAGE_LABELS, complaintStatusError,
  deriveStage, firstResponseDue, isFirstResponseOverdue, isLive, isOverdue, isWaiting, nextStatuses, resumeDue, slaDue,
} from "@/lib/complaint-rules";
import type {
  Attachment, ComplaintDetail, ComplaintList, ComplaintInput, ComplaintUpdate, TicketContext,
} from "@/modules/crm/complaints/schema";

// CRM support tickets (stored as CrmComplaint): customer issues, queries and
// requests raised at any point — before the sale, during booking / delivery,
// after delivery or at a service visit. Scoped like the rest of the CRM:
// central sees all, a dealership its own, a salesperson what is assigned to
// them or about their customers.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function assertComplaint(s: CrmScope, id: string) {
  if (!UUID.test(id)) throw new HttpError(404, "Ticket not found");
  const c = await prisma.crmComplaint.findFirst({
    where: { id, ...(complaintWhere(s) as Prisma.CrmComplaintWhereInput) },
    select: {
      id: true, name: true, status: true, dealerId: true, customerId: true, assignedToId: true, priority: true,
      dueAt: true, pausedAt: true, firstResponseAt: true, attachments: true,
    },
  });
  if (!c) throw new HttpError(404, "Ticket not found");
  return c;
}

/** Dealer the ticket belongs to: the booking's, the user's own, else the customer's latest lead. */
async function resolveDealer(s: CrmScope, customerId: string, bookingId?: string | null) {
  if (bookingId) {
    const b = await prisma.booking.findFirst({ where: { id: bookingId, customerId }, select: { dealerId: true } });
    if (!b) throw new HttpError(422, "That booking belongs to another customer.");
    if (b.dealerId) return b.dealerId;
  }
  if (s.dealerId) return s.dealerId;
  const l = await prisma.lead.findFirst({
    where: { AND: [leadWhere(s) as Prisma.LeadWhereInput, { customerId, dealerId: { not: null } }] }, orderBy: { createdAt: "desc" }, select: { dealerId: true },
  });
  return l?.dealerId ?? null;
}

async function checkAssignee(dealerId: string | null, userId: string | null | undefined) {
  if (!userId) return null;
  const u = await prisma.user.findFirst({ where: { id: userId, disabled: false }, select: { id: true, dealerId: true } });
  if (!u) throw new HttpError(422, "Pick an active user to assign.");
  if (dealerId && u.dealerId && u.dealerId !== dealerId) throw new HttpError(422, "Assign someone from the ticket's dealership.");
  return u.id;
}

/** Booking state → ticket stage (a vehicle that passed PDI means it's at delivery). */
function bookingStage(b: { status: string; vehicle: { status: string } | null }) {
  return deriveStage({
    booking: { status: b.status, readyForHandover: !!b.vehicle && ["PDI_DONE", "DELIVERED"].includes(b.vehicle.status) },
  });
}

/** The customer's bookings, vehicles and service visits — to pick what a ticket is about and suggest its stage. */
export async function ticketContext(s: CrmScope, customerId: string): Promise<TicketContext> {
  await assertCustomer(s, customerId);
  // Only bookings this user may see — a shared customer's other dealerships stay hidden.
  const bookings = await prisma.booking.findMany({
    where: { AND: [dealerRecordWhere(s) as Prisma.BookingWhereInput, { customerId, status: { not: "CANCELLED" } }] },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, name: true, model: true, status: true, vehicle: { select: { id: true, vin: true, model: true, status: true } } },
  });
  const delivered = bookings.filter((b) => b.status === "COMPLETED" && b.vehicle);
  const vehicles = delivered.map((b) => ({ id: b.vehicle!.id, vin: b.vehicle!.vin, model: b.vehicle!.model }));
  const jobs = vehicles.length
    ? await prisma.jobCard.findMany({
        where: { vehicleId: { in: vehicles.map((v) => v.id) } }, orderBy: { serviceDate: "desc" }, take: 20,
        select: { id: true, name: true, serviceDate: true, vehicle: { select: { vin: true } } },
      })
    : [];
  return {
    suggestedStage: deriveStage({ customerHasDelivery: delivered.length > 0, customerHasBooking: bookings.length > 0 }),
    bookings: bookings.map((b) => ({ id: b.id, name: b.name, model: b.model, status: b.status, stage: bookingStage(b) })),
    vehicles,
    jobCards: jobs.map((j) => ({ id: j.id, name: j.name, vin: j.vehicle?.vin ?? null, date: j.serviceDate.toISOString() })),
  };
}

function cleanAttachments(list: Attachment[] | undefined): Attachment[] {
  return (list ?? []).map((a) => ({ url: a.url.trim(), name: a.name.trim() })).slice(0, 10);
}

export async function createComplaint(s: CrmScope, v: ComplaintInput) {
  await assertCustomer(s, v.customerId);
  const ctx = await ticketContext(s, v.customerId);
  if (v.vehicleId && !ctx.vehicles.some((x) => x.id === v.vehicleId)) {
    const owned = await prisma.booking.findFirst({ where: { AND: [dealerRecordWhere(s) as Prisma.BookingWhereInput, { customerId: v.customerId, vehicleId: v.vehicleId }] }, select: { id: true } });
    if (!owned) throw new HttpError(422, "That vehicle isn't one of this customer's.");
  }
  if (v.jobCardId && !ctx.jobCards.some((j) => j.id === v.jobCardId))
    throw new HttpError(422, "That job card isn't for one of this customer's vehicles.");
  const booking = v.bookingId ? ctx.bookings.find((b) => b.id === v.bookingId) : null;
  if (v.bookingId && !booking) throw new HttpError(422, "That booking isn't one of this customer's.");
  const stage =
    v.stage ??
    (v.jobCardId ? "SERVICE" : booking ? booking.stage : v.vehicleId ? "POST_DELIVERY" : ctx.suggestedStage);
  if (!(TICKET_STAGES as readonly string[]).includes(stage)) throw new HttpError(422, "Pick when the issue was raised.");

  const dealerId = await resolveDealer(s, v.customerId, v.bookingId);
  const assignedToId = canAssignSalesperson(s) ? await checkAssignee(dealerId, v.assignedToId) : s.userId;
  const now = new Date();
  const dueAt = slaDue(v.priority, now);
  const attachments = cleanAttachments(v.attachments);
  const c = await withCodeRetry(async () =>
    prisma.crmComplaint.create({
      data: {
        name: await nextCrmCode("complaint"), ticketType: v.ticketType ?? "COMPLAINT", stage,
        customerId: v.customerId, dealerId, vehicleId: v.vehicleId || null, bookingId: v.bookingId || null,
        jobCardId: v.jobCardId || null, category: v.category, channel: v.channel || null, subject: v.subject.trim(),
        description: v.description?.trim() || null, priority: v.priority as ComplaintPriority, assignedToId,
        dueAt, firstResponseDueAt: firstResponseDue(v.priority, now), createdBy: s.userName,
        attachments: attachments.length ? attachments : undefined,
        notes: { create: { kind: "STATUS", body: `Ticket raised (${TICKET_STAGE_LABELS[stage].toLowerCase()})`, by: s.userName } },
      },
      select: { id: true, name: true },
    }),
  );
  await recordAudit(prisma, { entity: "CrmComplaint", entityId: c.id, action: "CREATED", actor: s.userName, detail: { priority: v.priority, category: v.category, stage } });
  await notify({
    event: "ComplaintRaised", entityType: "Complaint", entityId: c.id, dealerId, central: true,
    severity: v.priority === "CRITICAL" || v.priority === "HIGH" ? "ACTION" : "INFO",
    message: `${c.name} (${TICKET_STAGE_LABELS[stage]}): ${COMPLAINT_CATEGORY_LABELS[v.category] ?? v.category} — ${v.subject.trim()}`,
  });
  if (assignedToId && assignedToId !== s.userId)
    await notify({ event: "ComplaintAssigned", entityType: "Complaint", entityId: c.id, userIds: [assignedToId], central: false, message: `${c.name} was assigned to you` });
  await notifyCustomer("COMPLAINT_REGISTERED", {
    customerId: v.customerId, dedupeKey: c.id, data: { ref: c.name, subject: v.subject.trim(), due: istTime(dueAt) },
  });
  return c;
}

export async function updateComplaint(s: CrmScope, id: string, v: ComplaintUpdate) {
  const c = await assertComplaint(s, id);
  const data: Prisma.CrmComplaintUpdateInput = {};
  const notes: { kind: string; body: string; by: string }[] = [];
  const now = new Date();

  if (v.assignedToId !== undefined && v.assignedToId !== c.assignedToId) {
    if (!canAssignSalesperson(s)) throw new HttpError(403, "Only a manager can reassign a ticket.");
    const uid = await checkAssignee(c.dealerId, v.assignedToId);
    data.assignedTo = uid ? { connect: { id: uid } } : { disconnect: true };
    const name = uid ? (await prisma.user.findUnique({ where: { id: uid }, select: { name: true } }))?.name : null;
    notes.push({ kind: "STATUS", body: name ? `Assigned to ${name}` : "Unassigned", by: s.userName });
    if (uid && uid !== s.userId)
      await notify({ event: "ComplaintAssigned", entityType: "Complaint", entityId: id, userIds: [uid], central: false, message: `${c.name} was assigned to you` });
  }
  if (v.priority && v.priority !== c.priority) {
    if (!isLive(c.status)) throw new HttpError(409, "Only an open ticket's priority can change.");
    data.priority = v.priority as ComplaintPriority;
    data.dueAt = slaDue(v.priority, now);
    data.escalatedAt = null;
    if (!c.firstResponseAt) data.firstResponseDueAt = firstResponseDue(v.priority, now);
    if (isWaiting(c.status)) data.pausedAt = now; // the new SLA starts paused
    notes.push({ kind: "STATUS", body: `Priority → ${v.priority.toLowerCase()} (SLA reset)`, by: s.userName });
  }
  if (v.attachments) {
    const merged = [...((c.attachments as Attachment[] | null) ?? []), ...cleanAttachments(v.attachments)].slice(0, 20);
    data.attachments = merged;
    notes.push({ kind: "STATUS", body: `Attached ${v.attachments.map((a) => a.name).join(", ")}`, by: s.userName });
  }
  if (v.status && v.status !== c.status) {
    const err = complaintStatusError(c.status, v.status, {
      resolution: v.resolution, reason: v.reason, waitingOn: v.waitingOn, rating: v.rating, canClose: canApproveDiscount(s),
    });
    if (err) throw new HttpError(422, err);
    data.status = v.status as ComplaintStatus;
    let line = `${COMPLAINT_STATUS_LABELS[c.status]} → ${COMPLAINT_STATUS_LABELS[v.status]}`;

    // SLA clock: pause on entering a waiting state, resume (pushing the due date out) on leaving it.
    const wasWaiting = isWaiting(c.status);
    const nowWaiting = isWaiting(v.status);
    if (nowWaiting) {
      if (!wasWaiting) data.pausedAt = now;
      data.waitingOn = v.waitingOn!.trim();
      line += `: ${v.waitingOn!.trim()}`;
    } else if (wasWaiting) {
      Object.assign(data, { pausedAt: null, waitingOn: null, dueAt: resumeDue(c.dueAt, c.pausedAt, now) });
    }
    // Any move off "Open" counts as the first response.
    if (!c.firstResponseAt) data.firstResponseAt = now;

    if (v.status === "RESOLVED") {
      Object.assign(data, { resolution: v.resolution!.trim(), resolvedAt: now, resolvedBy: s.userName });
      line += `: ${v.resolution!.trim()}`;
    }
    if (v.status === "CLOSED") {
      Object.assign(data, { closedAt: now, rating: v.rating ?? null, feedback: v.feedback?.trim() || null });
      if (v.rating) line += ` · customer rated ${v.rating}/5`;
    }
    if (v.status === "REOPENED") {
      const cur = await prisma.crmComplaint.findUniqueOrThrow({ where: { id }, select: { priority: true } });
      Object.assign(data, {
        reopenCount: { increment: 1 }, resolvedAt: null, closedAt: null, escalatedAt: null, rating: null, feedback: null,
        dueAt: slaDue(String(v.priority ?? cur.priority), now),
      });
      line += `: ${v.reason!.trim()}`;
    }
    notes.push({ kind: "STATUS", body: line, by: s.userName });
  }
  if (!Object.keys(data).length) return;
  await prisma.crmComplaint.update({ where: { id }, data: { ...data, notes: { create: notes } } });
  await recordAudit(prisma, { entity: "CrmComplaint", entityId: id, action: v.status ?? "UPDATED", actor: s.userName, reason: v.reason ?? v.resolution ?? v.waitingOn });
  if (v.status === "WAITING_CUSTOMER")
    await notifyCustomer("TICKET_NEEDS_INFO", {
      customerId: c.customerId, dedupeKey: `${id}:wait:${now.getTime()}`, data: { ref: c.name, needed: v.waitingOn!.trim() },
    });
  if (v.status === "RESOLVED")
    await notifyCustomer("COMPLAINT_RESOLVED", {
      customerId: c.customerId, dedupeKey: `${id}:${now.getTime()}`, data: { ref: c.name, resolution: v.resolution!.trim() },
    });
  if (v.status === "REOPENED")
    await notify({ event: "ComplaintReopened", entityType: "Complaint", entityId: id, dealerId: c.dealerId, central: true, severity: "WARNING", message: `${c.name} reopened: ${v.reason!.trim()}` });
}

export async function addComplaintNote(s: CrmScope, id: string, body: string) {
  const c = await assertComplaint(s, id);
  if (!body.trim()) throw new HttpError(422, "Write a note first.");
  await prisma.crmComplaintNote.create({ data: { complaintId: id, body: body.trim().slice(0, 2000), by: s.userName } });
  // A staff reply on an untouched ticket is its first response.
  if (!c.firstResponseAt) await prisma.crmComplaint.update({ where: { id }, data: { firstResponseAt: new Date() } });
}

export async function complaintDetail(s: CrmScope, id: string): Promise<ComplaintDetail> {
  await assertComplaint(s, id);
  const c = await prisma.crmComplaint.findUniqueOrThrow({
    where: { id },
    include: {
      customer: { select: { id: true, name: true, code: true, mobile: true } },
      dealer: { select: { id: true, name: true } },
      assignedTo: { select: { id: true, name: true } },
      notes: { orderBy: { at: "desc" } },
    },
  });
  const [vehicle, booking, jobCard, assignees] = await Promise.all([
    c.vehicleId ? prisma.vehicle.findUnique({ where: { id: c.vehicleId }, select: { vin: true, model: true } }) : null,
    c.bookingId ? prisma.booking.findUnique({ where: { id: c.bookingId }, select: { id: true, name: true } }) : null,
    c.jobCardId ? prisma.jobCard.findUnique({ where: { id: c.jobCardId }, select: { id: true, name: true } }) : null,
    c.dealerId
      ? prisma.user.findMany({ where: { dealerId: c.dealerId, disabled: false }, select: { id: true, name: true }, orderBy: { name: "asc" } })
      : prisma.user.findMany({ where: { dealerId: null, disabled: false, role: { in: ["ADMIN", "CRM"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return {
    id: c.id, name: c.name, ticketType: c.ticketType, stage: c.stage,
    category: c.category, channel: c.channel, subject: c.subject, description: c.description,
    priority: c.priority, status: c.status, dueAt: c.dueAt?.toISOString() ?? null, overdue: isOverdue(c),
    resolution: c.resolution, resolvedAt: c.resolvedAt?.toISOString() ?? null, resolvedBy: c.resolvedBy,
    closedAt: c.closedAt?.toISOString() ?? null, reopenCount: c.reopenCount, createdBy: c.createdBy,
    createdAt: c.createdAt.toISOString(),
    firstResponseDueAt: c.firstResponseDueAt?.toISOString() ?? null,
    firstResponseAt: c.firstResponseAt?.toISOString() ?? null,
    firstResponseOverdue: isFirstResponseOverdue(c),
    waitingOn: c.waitingOn, pausedAt: c.pausedAt?.toISOString() ?? null,
    rating: c.rating, feedback: c.feedback,
    attachments: (c.attachments as Attachment[] | null) ?? [],
    customer: c.customer, dealer: c.dealer, assignedTo: c.assignedTo,
    vehicle, booking, jobCard,
    notes: c.notes.map((n) => ({ id: n.id, kind: n.kind, body: n.body, by: n.by, at: n.at.toISOString() })),
    assignees,
    nextStatuses: nextStatuses(c.status),
    canAssign: canAssignSalesperson(s),
    canClose: canApproveDiscount(s),
  };
}

export async function listComplaints(
  s: CrmScope,
  f: {
    status?: string | null; priority?: string | null; overdue?: boolean; customerId?: string | null; search?: string | null;
    stage?: string | null; type?: string | null; bookingId?: string | null;
  } = {},
): Promise<ComplaintList> {
  const scope = complaintWhere(s) as Prisma.CrmComplaintWhereInput;
  const all = await prisma.crmComplaint.findMany({
    where: {
      AND: [scope, ...(f.customerId ? [{ customerId: f.customerId }] : []), ...(f.bookingId ? [{ bookingId: f.bookingId }] : [])],
    },
    orderBy: { createdAt: "desc" },
    take: 1000,
    include: {
      customer: { select: { name: true, mobile: true } },
      dealer: { select: { name: true } },
      assignedTo: { select: { name: true } },
    },
  });
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const resolved = all.filter((c) => c.resolvedAt);
  const hours = resolved.map((c) => (c.resolvedAt!.getTime() - c.createdAt.getTime()) / 3600_000);
  const rated = all.filter((c) => c.rating != null);
  const live = all.filter((c) => isLive(c.status));
  const q = f.search?.trim().toLowerCase();
  const pick = (x: string | null | undefined) => (x && x !== "all" ? x : null);
  const status = pick(f.status), priority = pick(f.priority), stage = pick(f.stage), type = pick(f.type);
  const rows = all
    .filter((c) => (status === "WAITING" ? isWaiting(c.status) : status ? c.status === status : true))
    .filter((c) => (priority ? c.priority === priority : true))
    .filter((c) => (stage ? c.stage === stage : true))
    .filter((c) => (type ? c.ticketType === type : true))
    .filter((c) => (f.overdue ? isOverdue(c, now) || isFirstResponseOverdue(c, now) : true))
    .filter((c) => (q ? [c.name, c.subject, c.customer.name, c.customer.mobile].some((x) => x.toLowerCase().includes(q)) : true))
    .slice(0, 300)
    .map((c) => ({
      id: c.id, name: c.name, customer: c.customer.name, customerId: c.customerId, dealer: c.dealer?.name ?? null,
      ticketType: c.ticketType, stage: c.stage, category: c.category, subject: c.subject, priority: c.priority, status: c.status,
      assignedTo: c.assignedTo?.name ?? null, dueAt: c.dueAt?.toISOString() ?? null, overdue: isOverdue(c, now),
      firstResponseOverdue: isFirstResponseOverdue(c, now), createdAt: c.createdAt.toISOString(),
    }));
  return {
    kpis: {
      open: live.length,
      overdue: all.filter((c) => isOverdue(c, now)).length,
      critical: live.filter((c) => c.priority === "CRITICAL" || c.priority === "HIGH").length,
      waiting: live.filter((c) => isWaiting(c.status)).length,
      firstResponseOverdue: all.filter((c) => isFirstResponseOverdue(c, now)).length,
      resolvedThisMonth: resolved.filter((c) => c.resolvedAt! >= monthStart).length,
      avgResolutionHours: hours.length ? Math.round(hours.reduce((a, b) => a + b, 0) / hours.length) : null,
      avgRating: rated.length ? Math.round((rated.reduce((a, c) => a + c.rating!, 0) / rated.length) * 10) / 10 : null,
    },
    byStage: TICKET_STAGES.map((st) => ({ stage: st, open: live.filter((c) => c.stage === st).length })),
    rows,
  };
}

/**
 * Hourly sweep (cron): escalate tickets that missed their resolution SLA (once
 * per SLA window) and alert on tickets nobody has picked up in time.
 * Waiting tickets are skipped — their clock is paused.
 */
export async function escalateOverdueComplaints(): Promise<number> {
  const now = new Date();
  const due = await prisma.crmComplaint.findMany({
    where: { status: { in: ["OPEN", "IN_PROGRESS", "REOPENED"] }, dueAt: { lt: now }, escalatedAt: null },
    select: { id: true, name: true, subject: true, dealerId: true, dueAt: true },
    take: 100,
  });
  let n = 0;
  for (const c of due) {
    const claim = await prisma.crmComplaint.updateMany({ where: { id: c.id, escalatedAt: null }, data: { escalatedAt: now } });
    if (!claim.count) continue;
    n++;
    await notify({
      event: "ComplaintEscalated", entityType: "Complaint", entityId: c.id, dealerId: c.dealerId, central: true, severity: "ACTION",
      message: `Escalated: ${c.name} (${c.subject}) missed its SLA of ${istTime(c.dueAt!)}`,
    });
  }
  // First response missed: alert once (a system note marks it as sent).
  const unanswered = await prisma.crmComplaint.findMany({
    where: { status: { in: ["OPEN", "REOPENED"] }, firstResponseAt: null, firstResponseDueAt: { lt: now } },
    select: { id: true, name: true, subject: true, dealerId: true, assignedToId: true, notes: { where: { body: "First response SLA missed" }, select: { id: true }, take: 1 } },
    take: 100,
  });
  for (const c of unanswered) {
    if (c.notes.length) continue;
    await prisma.crmComplaintNote.create({ data: { complaintId: c.id, kind: "STATUS", body: "First response SLA missed", by: "System" } });
    n++;
    await notify({
      event: "ComplaintEscalated", entityType: "Complaint", entityId: c.id, dealerId: c.dealerId, central: true, severity: "WARNING",
      ...(c.assignedToId ? { userIds: [c.assignedToId] } : {}),
      message: `No response yet: ${c.name} (${c.subject}) — first-response time has passed`,
    });
  }
  return n;
}
