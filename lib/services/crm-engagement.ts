import type { Prisma, ActivityType, TestDriveStatus, FollowUpStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/services/audit-log";
import { HttpError } from "@/lib/api-server";
import { nextCrmCode, withCodeRetry } from "@/lib/crm-seq";
import { complaintWhere, dealerRecordWhere, followUpWhere, leadWhere, type CrmScope } from "@/lib/crm-access";
import { advanceLead, slotsOverlap, testDriveStatusError, TEST_DRIVE_SLOT_MIN } from "@/lib/crm-rules";
import { assertBooking, assertCustomer, assertFollowUp, assertLead, assertTestDrive } from "@/lib/crm-scope";
import { notify } from "@/lib/services/crm-notifications";
import { istTime, notifyCustomer } from "@/lib/services/crm-comms";
import { ACTIVITY_LABELS, TD_STATUS_LABELS } from "@/modules/crm/engagement/schema";
import { BK_STATUS_LABELS, QT_STATUS_LABELS } from "@/modules/crm/sales/schema";
import { paymentSummary } from "@/lib/booking-payments";
import type {
  ActivityRow, FollowUpRow, TestDriveRow, LeadEngagement, Customer360,
} from "@/modules/crm/engagement/schema";

const now = () => new Date();

/** Move the lead forward (never backward) because of an engagement event. */
async function bumpLead(leadId: string | null | undefined, target: string) {
  if (!leadId) return;
  const l = await prisma.lead.findUnique({ where: { id: leadId }, select: { status: true } });
  const next = l ? advanceLead(l.status, target) : null;
  if (next) {
    await prisma.lead.update({ where: { id: leadId }, data: { status: next as never } });
    // Kept on the lead's history like a manual status change.
    await recordAudit(prisma, { entity: "Lead", entityId: leadId, action: "STATUS_CHANGED", actor: "System", reason: "Moved automatically", detail: { from: l!.status, to: next } });
  }
}

/** A record created against a lead belongs to the lead's customer + dealer. */
async function leadContext(s: CrmScope, leadId: string | null | undefined, customerId: string) {
  if (leadId) {
    const l = await assertLead(s, leadId);
    if (l.customerId !== customerId) throw new HttpError(422, "That lead belongs to another customer.");
    return { leadId, dealerId: l.dealerId };
  }
  await assertCustomer(s, customerId);
  // Without a lead, a dealer user files it under their own dealership.
  return { leadId: null, dealerId: s.level === "central" || s.level === "region" ? null : s.dealerId };
}

// ── Activities ──────────────────────────────────────────────────────────────
export async function addActivity(
  s: CrmScope,
  v: { customerId: string; leadId?: string | null; type: string; title?: string | null; summary: string; outcome?: string | null; nextFollowUpAt?: string | null },
) {
  const ctx = await leadContext(s, v.leadId, v.customerId);
  const a = await prisma.crmActivity.create({
    data: {
      customerId: v.customerId,
      leadId: ctx.leadId,
      dealerId: ctx.dealerId,
      type: v.type as ActivityType,
      title: v.title?.trim() || null,
      summary: v.summary.trim(),
      outcome: v.outcome?.trim() || null,
      nextFollowUpAt: v.nextFollowUpAt ? new Date(v.nextFollowUpAt) : null,
      createdBy: s.userName,
    },
  });
  // Logging a customer contact moves a fresh lead to Contacted.
  if (["CALL", "WHATSAPP", "SMS", "EMAIL", "MEETING", "VISIT"].includes(v.type)) await bumpLead(ctx.leadId, "CONTACTED");
  if (v.nextFollowUpAt && ctx.leadId)
    await prisma.followUp.create({
      data: {
        leadId: ctx.leadId, customerId: v.customerId, type: "Follow-up", scheduledAt: new Date(v.nextFollowUpAt),
        description: `Next action after ${ACTIVITY_LABELS[v.type] ?? v.type}`, salesperson: s.userName,
      },
    });
  return a;
}

// ── Follow-ups ──────────────────────────────────────────────────────────────
type FuPayload = Prisma.FollowUpGetPayload<{ include: { lead: { select: { name: true; dealer: { select: { name: true } } } }; customer: { select: { name: true; mobile: true } }; booking: { select: { name: true } } } }>;
function fuRow(f: FuPayload): FollowUpRow {
  return {
    id: f.id, leadId: f.leadId, leadName: f.lead.name, customer: f.customer.name, customerId: f.customerId, mobile: f.customer.mobile,
    dealer: f.lead.dealer?.name ?? null, owner: f.salesperson,
    type: f.type, scheduledAt: f.scheduledAt.toISOString(), status: f.status,
    priority: f.priority, description: f.description,
    outcome: f.outcome, recordingUrl: f.recordingUrl, completedBy: f.completedBy, completedAt: f.completedAt?.toISOString() ?? null,
    overdue: f.status === "PENDING" && f.scheduledAt < now(),
    escalated: !!f.escalatedAt && f.status === "PENDING",
    bookingId: f.bookingId, booking: f.booking?.name ?? null,
  };
}
const fuInclude = { lead: { select: { name: true, dealer: { select: { name: true } } } }, customer: { select: { name: true, mobile: true } }, booking: { select: { name: true } } } as const;

export async function createFollowUp(
  s: CrmScope,
  v: { leadId?: string | null; customerId: string; bookingId?: string | null; type?: string | null; scheduledAt: string; priority?: string | null; description?: string | null },
) {
  // From a customer's profile: about one of their bookings (its lead) or general (their latest lead).
  let leadId = v.leadId ?? null;
  if (v.bookingId) {
    const b = await assertBooking(s, v.bookingId);
    const full = await prisma.booking.findUniqueOrThrow({ where: { id: b.id }, select: { customerId: true } });
    if (full.customerId !== v.customerId) throw new HttpError(422, "That booking belongs to another customer.");
    leadId ??= b.leadId;
  }
  if (!leadId) {
    await assertCustomer(s, v.customerId);
    const latest = await prisma.lead.findFirst({
      where: { AND: [{ customerId: v.customerId }, leadWhere(s) as Prisma.LeadWhereInput] },
      orderBy: { createdAt: "desc" }, select: { id: true },
    });
    if (!latest) throw new HttpError(422, "This customer has no inquiry you can follow up on.");
    leadId = latest.id;
  }
  const lead = await assertLead(s, leadId);
  if (lead.customerId !== v.customerId) throw new HttpError(422, "That lead belongs to another customer.");
  const at = new Date(v.scheduledAt);
  if (Number.isNaN(at.getTime())) throw new HttpError(422, "Pick a valid date and time.");
  return prisma.followUp.create({
    data: {
      leadId, customerId: v.customerId, bookingId: v.bookingId || null, type: v.type?.trim() || null,
      scheduledAt: at, priority: v.priority || "NORMAL",
      description: v.description?.trim() || null, salesperson: s.userName,
    },
  });
}

/** Every follow-up on a customer the user may see (across their inquiries), newest first. */
export async function customerFollowUps(s: CrmScope, customerId: string): Promise<FollowUpRow[]> {
  await assertCustomer(s, customerId);
  const rows = await prisma.followUp.findMany({
    where: { customerId, lead: leadWhere(s) as Prisma.LeadWhereInput },
    orderBy: { scheduledAt: "desc" },
    take: 200,
    include: fuInclude,
  });
  return rows.map(fuRow);
}

export async function updateFollowUp(
  s: CrmScope,
  id: string,
  v: { action: "complete" | "reschedule" | "cancel"; scheduledAt?: string | null; outcome?: string | null; recordingUrl?: string | null },
) {
  const f = await assertFollowUp(s, id);
  if (f.status !== "PENDING") throw new HttpError(409, "This follow-up is already closed.");
  if (v.action === "complete") {
    // Only our own uploads can be attached as a recording.
    const rec = v.recordingUrl?.trim() || null;
    if (rec && !rec.startsWith("/documents/") && !rec.startsWith("https://"))
      throw new HttpError(422, "Attach the recording with the upload button.");
    await prisma.followUp.update({
      where: { id },
      data: {
        status: "COMPLETED" as FollowUpStatus, completedAt: now(), completedBy: s.userName,
        outcome: v.outcome?.trim() || null, recordingUrl: rec,
      },
    });
    return;
  }
  if (v.action === "cancel") {
    await prisma.followUp.update({ where: { id }, data: { status: "CANCELLED" as FollowUpStatus } });
    // Recorded so the lead's history shows who cancelled it and when.
    await recordAudit(prisma, { entity: "FollowUp", entityId: id, action: "CANCELLED", actor: s.userName });
    return;
  }
  const at = v.scheduledAt ? new Date(v.scheduledAt) : null;
  if (!at || Number.isNaN(at.getTime())) throw new HttpError(422, "Pick the new date and time.");
  await prisma.followUp.update({ where: { id }, data: { scheduledAt: at, escalatedAt: null } });
  await recordAudit(prisma, { entity: "FollowUp", entityId: id, action: "RESCHEDULED", actor: s.userName, detail: { to: at.toISOString() } });
}

export async function listFollowUps(s: CrmScope, filter: { scope?: string; mine?: boolean; period?: string } = {}): Promise<FollowUpRow[]> {
  // Lazy sweep (also run by the scheduler) — imported late to avoid a cycle.
  await import("@/lib/services/crm-escalation").then((m) => m.escalateOverdueFollowUps()).catch(() => 0);
  const and: Prisma.FollowUpWhereInput[] = [followUpWhere(s) as Prisma.FollowUpWhereInput];
  if (filter.mine) and.push({ lead: { salespersonId: s.userId } });
  // A day (YYYY-MM-DD), month (YYYY-MM) or year (YYYY) narrows any tab to
  // follow-ups due in it, India time.
  const p = filter.period && /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(filter.period);
  if (p) {
    const y = Number(p[1]), mo = p[2] ? Number(p[2]) - 1 : null, d = p[3] ? Number(p[3]) : null;
    const ist = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm, dd) - 5.5 * 3600_000);
    const start = ist(y, mo ?? 0, d ?? 1);
    const end = d !== null && mo !== null ? ist(y, mo, d + 1) : mo !== null ? ist(y, mo + 1, 1) : ist(y + 1, 0, 1);
    and.push({ scheduledAt: { gte: start, lt: end } });
  }
  if (filter.scope === "pending") and.push({ status: "PENDING" });
  else if (filter.scope === "done") and.push({ status: "COMPLETED" });
  else if (filter.scope === "overdue") and.push({ status: "PENDING", scheduledAt: { lt: now() } });
  else if (filter.scope === "today") {
    // India time: the business day runs 00:00–23:59 IST whatever the server zone.
    const ist = new Date(Date.now() + 5.5 * 3600_000);
    const start = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 5.5 * 3600_000);
    const end = new Date(start.getTime() + 24 * 3600_000);
    and.push({ status: "PENDING", scheduledAt: { gte: start, lt: end } });
  }
  const rows = await prisma.followUp.findMany({
    where: { AND: and }, orderBy: { scheduledAt: "asc" }, take: 300, include: fuInclude,
  });
  return rows.map(fuRow);
}

// ── Test drives ─────────────────────────────────────────────────────────────
type TdPayload = Prisma.TestDriveGetPayload<{ include: { customer: { select: { name: true } }; dealer: { select: { name: true } } } }>;
function tdRow(t: TdPayload): TestDriveRow {
  return {
    id: t.id, name: t.name, leadId: t.leadId, customer: t.customer.name, model: t.model,
    dealer: t.dealer?.name ?? null, scheduledAt: t.scheduledAt.toISOString(),
    endAt: t.endAt?.toISOString() ?? null, vehicleRef: t.vehicleRef, appointmentType: t.appointmentType,
    status: t.status, satisfaction: t.satisfaction, feedback: t.feedback,
  };
}
const tdInclude = { customer: { select: { name: true } }, dealer: { select: { name: true } } } as const;

/** No two live bookings of the same demo vehicle may overlap (PRD rule 12). */
async function assertSlotFree(vehicleRef: string | null, start: Date, end: Date, ignoreId?: string) {
  if (!vehicleRef?.trim()) return;
  const others = await prisma.testDrive.findMany({
    where: {
      vehicleRef: { equals: vehicleRef.trim(), mode: "insensitive" },
      status: { in: ["REQUESTED", "SCHEDULED", "CONFIRMED", "RESCHEDULED"] },
      id: ignoreId ? { not: ignoreId } : undefined,
      scheduledAt: { lt: end, gt: new Date(start.getTime() - 24 * 3600_000) },
    },
    select: { name: true, scheduledAt: true, endAt: true },
  });
  const clash = others.find((o) =>
    slotsOverlap(start, end, o.scheduledAt, o.endAt ?? new Date(o.scheduledAt.getTime() + TEST_DRIVE_SLOT_MIN * 60_000)),
  );
  if (clash)
    throw new HttpError(409, `Vehicle ${vehicleRef} is already booked for ${clash.name} at that time — pick another slot or vehicle.`);
}

export async function scheduleTestDrive(
  s: CrmScope,
  v: { customerId: string; leadId?: string | null; model: string; scheduledAt: string; endAt?: string | null; vehicleRef?: string | null; appointmentType?: string | null },
) {
  const ctx = await leadContext(s, v.leadId, v.customerId);
  const start = new Date(v.scheduledAt);
  if (Number.isNaN(start.getTime())) throw new HttpError(422, "Pick a valid date and time.");
  const end = v.endAt ? new Date(v.endAt) : new Date(start.getTime() + TEST_DRIVE_SLOT_MIN * 60_000);
  if (end <= start) throw new HttpError(422, "The end time must be after the start time.");
  await assertSlotFree(v.vehicleRef ?? null, start, end);
  const td = await withCodeRetry(async () =>
    prisma.testDrive.create({
      data: {
        name: await nextCrmCode("testDrive"), customerId: v.customerId, leadId: ctx.leadId, dealerId: ctx.dealerId,
        model: v.model.trim(), scheduledAt: start, endAt: end,
        vehicleRef: v.vehicleRef?.trim() || null, appointmentType: v.appointmentType || "DEALERSHIP",
      },
    }),
  );
  await bumpLead(ctx.leadId, "TEST_DRIVE_SCHEDULED");
  const dealerName = ctx.dealerId
    ? (await prisma.dealer.findUnique({ where: { id: ctx.dealerId }, select: { name: true } }))?.name
    : undefined;
  await notifyCustomer("TEST_DRIVE_CONFIRMED", {
    customerId: v.customerId, leadId: ctx.leadId, dedupeKey: td.id,
    data: { model: td.model, when: istTime(start), dealer: dealerName ?? "" },
  });
  await notify({
    event: "TestDriveScheduled", entityType: "TestDrive", entityId: td.id, dealerId: ctx.dealerId, central: false,
    message: `${td.name} · ${td.model} on ${start.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`,
  });
  return td;
}

export async function updateTestDrive(
  s: CrmScope,
  id: string,
  v: { status?: string; feedback?: string | null; satisfaction?: number | null; outcome?: string | null; scheduledAt?: string | null; temperature?: string | null },
) {
  const td = await assertTestDrive(s, id);
  const data: Prisma.TestDriveUpdateInput = {};
  if (v.status && v.status !== td.status) {
    const err = testDriveStatusError(td.status, v.status, { feedback: v.feedback, satisfaction: v.satisfaction, newTime: v.scheduledAt });
    if (err) throw new HttpError(422, err);
    data.status = v.status as TestDriveStatus;
    if (v.status === "RESCHEDULED") {
      const cur = await prisma.testDrive.findUnique({ where: { id }, select: { vehicleRef: true, scheduledAt: true, endAt: true } });
      const start = new Date(v.scheduledAt!);
      const len = cur?.endAt ? cur.endAt.getTime() - cur.scheduledAt.getTime() : TEST_DRIVE_SLOT_MIN * 60_000;
      const end = new Date(start.getTime() + len);
      await assertSlotFree(cur?.vehicleRef ?? null, start, end, id);
      data.scheduledAt = start;
      data.endAt = end;
    }
  }
  if (v.feedback !== undefined) data.feedback = v.feedback?.trim() || null;
  if (v.satisfaction !== undefined) data.satisfaction = v.satisfaction ?? null;
  if (v.outcome !== undefined) data.outcome = v.outcome?.trim() || null;
  await prisma.testDrive.update({ where: { id }, data });

  // Post-test-drive workflow (PRD §14.6): lead moves on, temperature updates.
  if (v.status === "COMPLETED" && td.leadId) {
    await bumpLead(td.leadId, "TEST_DRIVE_COMPLETED");
    const temp = v.temperature ?? (v.satisfaction != null ? (v.satisfaction >= 4 ? "HOT" : v.satisfaction >= 3 ? "WARM" : "COLD") : null);
    if (temp) await prisma.lead.update({ where: { id: td.leadId }, data: { temperature: temp as never } });
  }
}

export async function listTestDrives(s: CrmScope, filter: { status?: string; upcoming?: boolean } = {}): Promise<TestDriveRow[]> {
  const and: Prisma.TestDriveWhereInput[] = [dealerRecordWhere(s) as Prisma.TestDriveWhereInput];
  if (filter.status && filter.status !== "all") and.push({ status: filter.status as TestDriveStatus });
  if (filter.upcoming) and.push({ scheduledAt: { gte: now() }, status: { in: ["REQUESTED", "SCHEDULED", "CONFIRMED", "RESCHEDULED"] } });
  const rows = await prisma.testDrive.findMany({
    where: { AND: and }, orderBy: { scheduledAt: filter.upcoming ? "asc" : "desc" }, take: 300, include: tdInclude,
  });
  return rows.map(tdRow);
}

// ── Lead engagement panel ───────────────────────────────────────────────────
export async function leadEngagement(s: CrmScope, leadId: string): Promise<LeadEngagement> {
  await assertLead(s, leadId);
  const [acts, fus, tds] = await Promise.all([
    prisma.crmActivity.findMany({ where: { leadId }, orderBy: { at: "desc" }, take: 50 }),
    prisma.followUp.findMany({ where: { leadId }, orderBy: { scheduledAt: "asc" }, include: fuInclude }),
    prisma.testDrive.findMany({ where: { leadId }, orderBy: { scheduledAt: "desc" }, include: tdInclude }),
  ]);
  return {
    activities: acts.map((a): ActivityRow => ({ id: a.id, type: a.type, title: a.title, summary: a.summary, outcome: a.outcome, by: a.createdBy, at: a.at.toISOString() })),
    followUps: fus.map(fuRow),
    testDrives: tds.map(tdRow),
  };
}

// ── Customer 360 ────────────────────────────────────────────────────────────
export async function customer360(s: CrmScope, customerId: string): Promise<Customer360> {
  await assertCustomer(s, customerId);
  const c = await prisma.crmCustomer.findUnique({ where: { id: customerId } });
  if (!c) throw new HttpError(404, "Customer not found");
  // A dealer sees the customer's history with their own dealership only.
  const leadScope = leadWhere(s) as Prisma.LeadWhereInput;
  const recScope = dealerRecordWhere(s);
  const [leads, acts, fus, tds, qts, bks] = await Promise.all([
    prisma.lead.findMany({ where: { customerId, ...leadScope }, orderBy: { createdAt: "desc" }, include: { dealer: { select: { name: true } }, salesUser: { select: { name: true } } } }),
    prisma.crmActivity.findMany({ where: { customerId, ...(s.dealerIds === null ? {} : { lead: leadScope }) }, orderBy: { at: "desc" }, take: 100 }),
    prisma.followUp.findMany({ where: { customerId, status: "PENDING", ...(followUpWhere(s) as Prisma.FollowUpWhereInput) } }),
    prisma.testDrive.findMany({ where: { customerId, ...(recScope as Prisma.TestDriveWhereInput) }, orderBy: { scheduledAt: "desc" }, include: tdInclude }),
    prisma.quotation.findMany({ where: { customerId, ...(recScope as Prisma.QuotationWhereInput) }, orderBy: { createdAt: "desc" } }),
    prisma.booking.findMany({
      where: { customerId, ...(recScope as Prisma.BookingWhereInput) },
      orderBy: { createdAt: "desc" },
      include: {
        dealer: { select: { name: true } }, quotation: { select: { total: true } }, vehicle: { select: { id: true, vin: true, status: true, deliveredAt: true } },
        payments: { where: { voidedAt: null }, select: { payer: true, kind: true, amount: true } },
      },
    }),
  ]);
  // After-sales history from the DMS (service, warranty) for the vehicles this
  // customer bought, plus complaints, messages and booking documents.
  const vehicleIds = bks.map((b) => b.vehicle?.id).filter(Boolean) as string[];
  const [jobs, claims, complaints, comms, docs] = await Promise.all([
    prisma.jobCard.findMany({
      where: { vehicleId: { in: vehicleIds } }, orderBy: { serviceDate: "desc" }, take: 50,
      select: { id: true, name: true, serviceDate: true, odometer: true, total: true, status: true, complaint: true, vehicle: { select: { vin: true } } },
    }),
    prisma.warrantyClaim.findMany({
      where: { warranty: { vehicleId: { in: vehicleIds } } }, orderBy: { createdAt: "desc" }, take: 50,
      select: { id: true, name: true, status: true, claimAmount: true, faultCode: true, diagnosis: true, createdAt: true, warranty: { select: { vehicle: { select: { vin: true } } } } },
    }),
    prisma.crmComplaint.findMany({
      where: { customerId, ...(complaintWhere(s) as Prisma.CrmComplaintWhereInput) }, orderBy: { createdAt: "desc" }, take: 50,
      select: { id: true, name: true, subject: true, category: true, priority: true, status: true, dueAt: true, createdAt: true, dealer: { select: { name: true } } },
    }),
    prisma.communicationLog.findMany({
      // A dealership sees only messages about its own leads / bookings — never another dealer's or central's.
      where: {
        customerId,
        ...(s.dealerIds === null ? {} : { OR: [{ leadId: { in: leads.map((l) => l.id) } }, { bookingId: { in: bks.map((b) => b.id) } }] }),
      },
      orderBy: { createdAt: "desc" }, take: 50,
      select: { id: true, channel: true, body: true, status: true, template: true, sentBy: true, createdAt: true },
    }),
    prisma.bookingDocument.findMany({
      where: { bookingId: { in: bks.map((b) => b.id) } }, orderBy: { createdAt: "desc" },
      select: { id: true, type: true, name: true, url: true, createdAt: true, booking: { select: { name: true } } },
    }),
  ]);
  const delivered = bks.filter((b) => b.vehicle?.deliveredAt);
  const purchaseValue = delivered.reduce((t, b) => t + Number(b.quotation?.total ?? b.amount), 0);
  const serviceSpend = jobs.reduce((t, j) => t + Number(j.total), 0);
  const lastPurchaseAt = delivered.map((b) => b.vehicle!.deliveredAt!).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  const lastServiceAt = jobs[0]?.serviceDate ?? null;
  // Periodic service every 6 months from the last service (or the delivery).
  const serviceBase = lastServiceAt ?? lastPurchaseAt;
  const nextServiceDue = serviceBase ? new Date(serviceBase.getTime() + 182 * 86400_000) : null;

  const assignments = await prisma.leadAssignment.findMany({
    where: { leadId: { in: leads.map((l) => l.id) } },
    orderBy: { at: "desc" },
    take: 50,
  });
  const dealerIds = [...new Set(assignments.map((a) => a.toDealerId).filter(Boolean) as string[])];
  const dealerNames = new Map(
    (await prisma.dealer.findMany({ where: { id: { in: dealerIds } }, select: { id: true, name: true } })).map((d) => [d.id, d.name]),
  );
  const leadName = new Map(leads.map((l) => [l.id, l.name]));

  const timeline = [
    ...leads.map((l) => ({ at: l.createdAt.toISOString(), kind: "Inquiry", text: `${l.name} · ${l.source}`, by: null as string | null })),
    ...assignments.map((a) => ({
      at: a.at.toISOString(), kind: "Assignment",
      text: `${leadName.get(a.leadId) ?? "Lead"} → ${a.toDealerId ? dealerNames.get(a.toDealerId) ?? "dealer" : "unassigned queue"}${a.response ? ` (${a.response.toLowerCase().replace("_", " ")})` : ""}`,
      by: a.assignedBy,
    })),
    ...acts.map((a) => ({ at: a.at.toISOString(), kind: ACTIVITY_LABELS[a.type] ?? a.type, text: a.summary ?? "", by: a.createdBy })),
    ...tds.map((t) => ({ at: t.scheduledAt.toISOString(), kind: "Test drive", text: `${t.model} · ${TD_STATUS_LABELS[t.status] ?? t.status}`, by: null })),
    ...qts.map((q) => ({ at: q.createdAt.toISOString(), kind: "Quotation", text: `${q.name} · ${q.model} · ${QT_STATUS_LABELS[q.status] ?? q.status}`, by: null })),
    ...bks.map((b) => ({ at: b.createdAt.toISOString(), kind: "Booking", text: `${b.name} · ${b.model} · ${BK_STATUS_LABELS[b.status] ?? b.status}`, by: null })),
    ...bks
      .filter((b) => b.vehicle?.deliveredAt)
      .map((b) => ({ at: b.vehicle!.deliveredAt!.toISOString(), kind: "Delivery", text: `${b.model} delivered · VIN ${b.vehicle!.vin}`, by: null })),
    ...complaints.map((x) => ({ at: x.createdAt.toISOString(), kind: "Ticket", text: `${x.name} · ${x.subject}`, by: null })),
  ]
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 60);

  return {
    customer: {
      id: c.id, code: c.code, name: c.name, mobile: c.mobile, altMobile: c.altMobile, email: c.email,
      city: c.city, state: c.state, pinCode: c.pinCode, source: c.source, consent: c.consent, createdAt: c.createdAt.toISOString(),
      preferredChannel: c.preferredChannel, preferredContactTime: c.preferredContactTime,
      convertedAt: c.convertedAt?.toISOString() ?? null, convertedBy: c.convertedBy,
    },
    summary: {
      totalSpent: purchaseValue + serviceSpend, purchaseValue, serviceSpend,
      lastPurchaseAt: lastPurchaseAt?.toISOString() ?? null, lastServiceAt: lastServiceAt?.toISOString() ?? null,
      nextServiceDue: nextServiceDue?.toISOString() ?? null, totalInteractions: acts.length + comms.length,
      preferredDealer: leads.find((l) => l.dealer)?.dealer?.name ?? null,
    },
    service: jobs.map((j) => ({ id: j.id, name: j.name, vin: j.vehicle.vin, date: j.serviceDate.toISOString(), odometer: j.odometer, total: Number(j.total), status: j.status, complaint: j.complaint })),
    warrantyClaims: claims.map((w) => ({ id: w.id, name: w.name, vin: w.warranty.vehicle.vin, status: w.status, amount: Number(w.claimAmount), issue: w.diagnosis ?? w.faultCode, createdAt: w.createdAt.toISOString() })),
    complaints: complaints.map((x) => ({ id: x.id, name: x.name, subject: x.subject, category: x.category, priority: x.priority, status: x.status, dealer: x.dealer?.name ?? null, dueAt: x.dueAt?.toISOString() ?? null, createdAt: x.createdAt.toISOString() })),
    communications: comms.map((m) => ({ id: m.id, channel: m.channel, body: m.body, status: m.status, template: m.template, sentBy: m.sentBy, at: m.createdAt.toISOString() })),
    documents: docs.map((d) => ({ id: d.id, type: d.type, name: d.name, url: d.url, booking: d.booking.name, createdAt: d.createdAt.toISOString() })),
    counts: {
      leads: leads.length, testDrives: tds.length, activities: acts.length, openFollowUps: fus.length,
      quotations: qts.length, bookings: bks.length, vehicles: bks.filter((b) => b.vehicle?.deliveredAt).length,
      serviceVisits: jobs.length, warrantyClaims: claims.length,
      openComplaints: complaints.filter((x) => ["OPEN", "IN_PROGRESS", "REOPENED"].includes(x.status)).length,
    },
    leads: leads.map((l) => ({ id: l.id, name: l.name, status: l.status, source: l.source, dealer: l.dealer?.name ?? null, salesperson: l.salesUser?.name ?? null, createdAt: l.createdAt.toISOString() })),
    testDrives: tds.map(tdRow),
    quotations: qts.map((q) => ({ id: q.id, name: q.name, model: q.model, variant: q.variant, total: Number(q.total), status: q.status, createdAt: q.createdAt.toISOString() })),
    bookings: bks.map((b) => {
      // Recorded payments — shown next to the hand-picked status, never changing it.
      const pay = paymentSummary({
        amount: Number(b.amount), paymentMode: b.paymentMode, financeStatus: b.financeStatus,
        loanAmount: b.loanAmount == null ? null : Number(b.loanAmount), payments: b.payments,
      });
      return {
        id: b.id, name: b.name, model: b.model, status: b.status, dealer: b.dealer?.name ?? null, paymentStatus: b.paymentStatus,
        createdAt: b.createdAt.toISOString(), amount: Number(b.amount), paid: pay.received, balance: pay.balance,
      };
    }),
    vehicles: bks
      .filter((b) => b.vehicle)
      .map((b) => ({ id: b.vehicle!.id, vin: b.vehicle!.vin, model: b.model, status: b.vehicle!.status, deliveredAt: b.vehicle!.deliveredAt?.toISOString() ?? null, dealer: b.dealer?.name ?? null })),
    timeline,
  };
}
