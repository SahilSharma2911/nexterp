import type { ComplaintPriority, ComplaintStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { notify } from "@/lib/services/crm-notifications";
import { istTime, notifyCustomer } from "@/lib/services/crm-comms";
import { nextCrmCode, withCodeRetry } from "@/lib/crm-seq";
import { assertCustomer } from "@/lib/crm-scope";
import { canApproveDiscount, canAssignSalesperson, complaintWhere, type CrmScope } from "@/lib/crm-access";
import {
  COMPLAINT_CATEGORY_LABELS, COMPLAINT_STATUS_LABELS, complaintStatusError, isLive, isOverdue, slaDue,
} from "@/lib/complaint-rules";
import type { ComplaintDetail, ComplaintList, ComplaintInput, ComplaintUpdate } from "@/modules/crm/complaints/schema";

// CRM complaints (customer issues after a sale or service). Scoped like the
// rest of the CRM: central sees all, a dealership its own, a salesperson what
// is assigned to them or about their customers.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function assertComplaint(s: CrmScope, id: string) {
  if (!UUID.test(id)) throw new HttpError(404, "Complaint not found");
  const c = await prisma.crmComplaint.findFirst({
    where: { id, ...(complaintWhere(s) as Prisma.CrmComplaintWhereInput) },
    select: { id: true, name: true, status: true, dealerId: true, customerId: true, assignedToId: true, priority: true },
  });
  if (!c) throw new HttpError(404, "Complaint not found");
  return c;
}

/** Dealer the complaint belongs to: the booking's, the user's own, else the customer's latest lead. */
async function resolveDealer(s: CrmScope, customerId: string, bookingId?: string | null) {
  if (bookingId) {
    const b = await prisma.booking.findFirst({ where: { id: bookingId, customerId }, select: { dealerId: true } });
    if (!b) throw new HttpError(422, "That booking belongs to another customer.");
    if (b.dealerId) return b.dealerId;
  }
  if (s.dealerId) return s.dealerId;
  const l = await prisma.lead.findFirst({
    where: { customerId, dealerId: { not: null } }, orderBy: { createdAt: "desc" }, select: { dealerId: true },
  });
  return l?.dealerId ?? null;
}

async function checkAssignee(dealerId: string | null, userId: string | null | undefined) {
  if (!userId) return null;
  const u = await prisma.user.findFirst({ where: { id: userId, disabled: false }, select: { id: true, dealerId: true } });
  if (!u) throw new HttpError(422, "Pick an active user to assign.");
  if (dealerId && u.dealerId && u.dealerId !== dealerId) throw new HttpError(422, "Assign someone from the complaint's dealership.");
  return u.id;
}

export async function createComplaint(s: CrmScope, v: ComplaintInput) {
  await assertCustomer(s, v.customerId);
  if (v.vehicleId) {
    const owned = await prisma.booking.findFirst({ where: { customerId: v.customerId, vehicleId: v.vehicleId }, select: { id: true } });
    if (!owned) throw new HttpError(422, "That vehicle isn't one of this customer's.");
  }
  const dealerId = await resolveDealer(s, v.customerId, v.bookingId);
  const assignedToId = canAssignSalesperson(s) ? await checkAssignee(dealerId, v.assignedToId) : s.userId;
  const dueAt = slaDue(v.priority);
  const c = await withCodeRetry(async () =>
    prisma.crmComplaint.create({
      data: {
        name: await nextCrmCode("complaint"), customerId: v.customerId, dealerId, vehicleId: v.vehicleId || null,
        bookingId: v.bookingId || null, category: v.category, channel: v.channel || null, subject: v.subject.trim(),
        description: v.description?.trim() || null, priority: v.priority as ComplaintPriority, assignedToId,
        dueAt, createdBy: s.userName,
        notes: { create: { kind: "STATUS", body: "Complaint registered", by: s.userName } },
      },
      select: { id: true, name: true },
    }),
  );
  await recordAudit(prisma, { entity: "CrmComplaint", entityId: c.id, action: "CREATED", actor: s.userName, detail: { priority: v.priority, category: v.category } });
  await notify({
    event: "ComplaintRaised", entityType: "Complaint", entityId: c.id, dealerId, central: true,
    severity: v.priority === "CRITICAL" || v.priority === "HIGH" ? "ACTION" : "INFO",
    message: `${c.name}: ${COMPLAINT_CATEGORY_LABELS[v.category] ?? v.category} — ${v.subject.trim()}`,
  });
  await notifyCustomer("COMPLAINT_REGISTERED", {
    customerId: v.customerId, dedupeKey: c.id, data: { ref: c.name, subject: v.subject.trim(), due: istTime(dueAt) },
  });
  return c;
}

export async function updateComplaint(s: CrmScope, id: string, v: ComplaintUpdate) {
  const c = await assertComplaint(s, id);
  const data: Prisma.CrmComplaintUpdateInput = {};
  const notes: { kind: string; body: string; by: string }[] = [];

  if (v.assignedToId !== undefined && v.assignedToId !== c.assignedToId) {
    if (!canAssignSalesperson(s)) throw new HttpError(403, "Only a manager can reassign a complaint.");
    const uid = await checkAssignee(c.dealerId, v.assignedToId);
    data.assignedTo = uid ? { connect: { id: uid } } : { disconnect: true };
    const name = uid ? (await prisma.user.findUnique({ where: { id: uid }, select: { name: true } }))?.name : null;
    notes.push({ kind: "STATUS", body: name ? `Assigned to ${name}` : "Unassigned", by: s.userName });
    if (uid && uid !== s.userId)
      await notify({ event: "ComplaintAssigned", entityType: "Complaint", entityId: id, userIds: [uid], central: false, message: `${c.name} was assigned to you` });
  }
  if (v.priority && v.priority !== c.priority) {
    if (!isLive(c.status)) throw new HttpError(409, "Only an open complaint's priority can change.");
    data.priority = v.priority as ComplaintPriority;
    data.dueAt = slaDue(v.priority);
    data.escalatedAt = null;
    notes.push({ kind: "STATUS", body: `Priority → ${v.priority.toLowerCase()} (SLA reset)`, by: s.userName });
  }
  if (v.status && v.status !== c.status) {
    const err = complaintStatusError(c.status, v.status, { resolution: v.resolution, reason: v.reason, canClose: canApproveDiscount(s) });
    if (err) throw new HttpError(422, err);
    data.status = v.status as ComplaintStatus;
    let line = `${COMPLAINT_STATUS_LABELS[c.status]} → ${COMPLAINT_STATUS_LABELS[v.status]}`;
    if (v.status === "RESOLVED") {
      Object.assign(data, { resolution: v.resolution!.trim(), resolvedAt: new Date(), resolvedBy: s.userName });
      line += `: ${v.resolution!.trim()}`;
    }
    if (v.status === "CLOSED") data.closedAt = new Date();
    if (v.status === "REOPENED") {
      const cur = await prisma.crmComplaint.findUniqueOrThrow({ where: { id }, select: { priority: true } });
      Object.assign(data, {
        reopenCount: { increment: 1 }, resolvedAt: null, closedAt: null, escalatedAt: null,
        dueAt: slaDue(String(v.priority ?? cur.priority)),
      });
      line += `: ${v.reason!.trim()}`;
    }
    notes.push({ kind: "STATUS", body: line, by: s.userName });
  }
  if (!Object.keys(data).length) return;
  await prisma.crmComplaint.update({ where: { id }, data: { ...data, notes: { create: notes } } });
  await recordAudit(prisma, { entity: "CrmComplaint", entityId: id, action: v.status ?? "UPDATED", actor: s.userName, reason: v.reason ?? v.resolution });
  if (v.status === "RESOLVED")
    await notifyCustomer("COMPLAINT_RESOLVED", {
      customerId: c.customerId, dedupeKey: `${id}:${Date.now()}`, data: { ref: c.name, resolution: v.resolution!.trim() },
    });
  if (v.status === "REOPENED")
    await notify({ event: "ComplaintReopened", entityType: "Complaint", entityId: id, dealerId: c.dealerId, central: true, severity: "WARNING", message: `${c.name} reopened: ${v.reason!.trim()}` });
}

export async function addComplaintNote(s: CrmScope, id: string, body: string) {
  await assertComplaint(s, id);
  if (!body.trim()) throw new HttpError(422, "Write a note first.");
  await prisma.crmComplaintNote.create({ data: { complaintId: id, body: body.trim().slice(0, 2000), by: s.userName } });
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
  const [vehicle, booking, assignees] = await Promise.all([
    c.vehicleId ? prisma.vehicle.findUnique({ where: { id: c.vehicleId }, select: { vin: true, model: true } }) : null,
    c.bookingId ? prisma.booking.findUnique({ where: { id: c.bookingId }, select: { id: true, name: true } }) : null,
    c.dealerId
      ? prisma.user.findMany({ where: { dealerId: c.dealerId, disabled: false }, select: { id: true, name: true }, orderBy: { name: "asc" } })
      : prisma.user.findMany({ where: { dealerId: null, disabled: false, role: { in: ["ADMIN", "SELLING"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return {
    id: c.id, name: c.name, category: c.category, channel: c.channel, subject: c.subject, description: c.description,
    priority: c.priority, status: c.status, dueAt: c.dueAt?.toISOString() ?? null, overdue: isOverdue(c),
    resolution: c.resolution, resolvedAt: c.resolvedAt?.toISOString() ?? null, resolvedBy: c.resolvedBy,
    closedAt: c.closedAt?.toISOString() ?? null, reopenCount: c.reopenCount, createdBy: c.createdBy,
    createdAt: c.createdAt.toISOString(),
    customer: c.customer, dealer: c.dealer, assignedTo: c.assignedTo,
    vehicle, booking,
    notes: c.notes.map((n) => ({ id: n.id, kind: n.kind, body: n.body, by: n.by, at: n.at.toISOString() })),
    assignees,
    canAssign: canAssignSalesperson(s),
    canClose: canApproveDiscount(s),
  };
}

export async function listComplaints(
  s: CrmScope,
  f: { status?: string | null; priority?: string | null; overdue?: boolean; customerId?: string | null; search?: string | null } = {},
): Promise<ComplaintList> {
  const scope = complaintWhere(s) as Prisma.CrmComplaintWhereInput;
  const all = await prisma.crmComplaint.findMany({
    where: { AND: [scope, ...(f.customerId ? [{ customerId: f.customerId }] : [])] },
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
  const q = f.search?.trim().toLowerCase();
  const rows = all
    .filter((c) => (f.status && f.status !== "all" ? c.status === f.status : true))
    .filter((c) => (f.priority && f.priority !== "all" ? c.priority === f.priority : true))
    .filter((c) => (f.overdue ? isOverdue(c, now) : true))
    .filter((c) => (q ? [c.name, c.subject, c.customer.name, c.customer.mobile].some((x) => x.toLowerCase().includes(q)) : true))
    .slice(0, 300)
    .map((c) => ({
      id: c.id, name: c.name, customer: c.customer.name, customerId: c.customerId, dealer: c.dealer?.name ?? null,
      category: c.category, subject: c.subject, priority: c.priority, status: c.status,
      assignedTo: c.assignedTo?.name ?? null, dueAt: c.dueAt?.toISOString() ?? null, overdue: isOverdue(c, now),
      createdAt: c.createdAt.toISOString(),
    }));
  return {
    kpis: {
      open: all.filter((c) => isLive(c.status)).length,
      overdue: all.filter((c) => isOverdue(c, now)).length,
      critical: all.filter((c) => isLive(c.status) && (c.priority === "CRITICAL" || c.priority === "HIGH")).length,
      resolvedThisMonth: resolved.filter((c) => c.resolvedAt! >= monthStart).length,
      avgResolutionHours: hours.length ? Math.round(hours.reduce((a, b) => a + b, 0) / hours.length) : null,
    },
    rows,
  };
}

/** Hourly sweep (cron): escalate complaints past their SLA, once per SLA window. */
export async function escalateOverdueComplaints(): Promise<number> {
  const due = await prisma.crmComplaint.findMany({
    where: { status: { in: ["OPEN", "IN_PROGRESS", "REOPENED"] }, dueAt: { lt: new Date() }, escalatedAt: null },
    select: { id: true, name: true, subject: true, dealerId: true, dueAt: true },
    take: 100,
  });
  let n = 0;
  for (const c of due) {
    const claim = await prisma.crmComplaint.updateMany({ where: { id: c.id, escalatedAt: null }, data: { escalatedAt: new Date() } });
    if (!claim.count) continue;
    n++;
    await notify({
      event: "ComplaintEscalated", entityType: "Complaint", entityId: c.id, dealerId: c.dealerId, central: true, severity: "ACTION",
      message: `Escalated: ${c.name} (${c.subject}) missed its SLA of ${istTime(c.dueAt!)}`,
    });
  }
  return n;
}
