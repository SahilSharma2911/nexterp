import { prisma } from "@/lib/prisma";
import { assertLead } from "@/lib/crm-scope";
import type { CrmScope } from "@/lib/crm-access";
import { ACTIVITY_LABELS, TD_STATUS_LABELS } from "@/modules/crm/engagement/schema";
import { BK_STATUS_LABELS, QT_STATUS_LABELS } from "@/modules/crm/sales/schema";
import { STATUS_LABELS } from "@/modules/crm/leads/schema";

// Everything that happened on one lead, newest first: calls and notes, messages
// sent to the customer, follow-ups, test drives, quotations, the booking and its
// steps, dealer routing, salesperson hand-overs and status changes.
//
// Like Beauty OS's lead timeline (one feed of kind + who + when + what), but read
// from the records the CRM already keeps instead of a separate activity table, so
// nothing has to be written twice and older leads get a full history too.

export type HistoryKind =
  | "CREATED" | "CALL" | "NOTE" | "MESSAGE" | "FOLLOW_UP" | "TEST_DRIVE"
  | "QUOTATION" | "BOOKING" | "ASSIGNMENT" | "SALESPERSON" | "STATUS" | "TEMPERATURE";

/** Filter groups shown as chips on the lead page. */
export const HISTORY_GROUPS: Record<string, HistoryKind[]> = {
  comms: ["CALL", "NOTE", "MESSAGE"],
  testdrives: ["TEST_DRIVE"],
  followups: ["FOLLOW_UP"],
  sales: ["QUOTATION", "BOOKING"],
  assignments: ["ASSIGNMENT", "SALESPERSON"],
  changes: ["CREATED", "STATUS", "TEMPERATURE"],
};

export type HistoryItem = {
  id: string;
  at: string;
  kind: HistoryKind;
  title: string;
  detail: string | null;
  by: string | null;
  /** "SENT" / "FAILED" / "SKIPPED" for messages; "MISSED" for an overdue follow-up. */
  tone?: "SENT" | "FAILED" | "SKIPPED" | "MISSED" | null;
  link?: string | null;
  /** A call recording attached to a done follow-up — played in place. */
  recordingUrl?: string | null;
};

const CHANNEL: Record<string, string> = { EMAIL: "Email", WHATSAPP: "WhatsApp", SMS: "SMS" };
/** Booking pipeline sections, as their audit actions name them (PIPELINE_<SECTION>). */
const PIPELINE_STEP: Record<string, string> = {
  KYC: "KYC", FINANCE: "finance", PAYMENT: "payment & finance", INSURANCE: "insurance", REGISTRATION: "RTO registration", SUBSIDY: "subsidy", HANDOVER: "handover checklist",
};
/** Booking payment / price events (lib/services/crm-booking-payments). */
const BOOKING_ACTION: Record<string, string> = {
  PAYMENT_RECORDED: "payment recorded", PAYMENT_VOIDED: "payment voided", PAYMENT_STATUS: "payment status changed",
  PAYMENT_OVERRIDE_SET: "delivery allowed with payment pending", PAYMENT_OVERRIDE_CLEARED: "delivery override removed",
  PRICE_CHANGED: "booking price changed",
};
const MESSAGE_ACTIVITY = new Set(["EMAIL", "WHATSAPP", "SMS"]);
const label = (map: Record<string, string>, v: string | null | undefined) => (v ? map[v] ?? v.replace(/_/g, " ").toLowerCase() : "");
const when = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const clip = (t: string | null | undefined, n = 240) => (t && t.length > n ? `${t.slice(0, n - 1)}…` : t ?? null);
const money = (n: unknown) => `₹${Number(n ?? 0).toLocaleString("en-IN")}`;
const asObj = (j: unknown) => (j && typeof j === "object" ? (j as Record<string, unknown>) : {});

export async function leadHistory(s: CrmScope, leadId: string): Promise<HistoryItem[]> {
  await assertLead(s, leadId);
  const lead = await prisma.lead.findUniqueOrThrow({
    where: { id: leadId },
    select: { name: true, source: true, createdAt: true, customer: { select: { name: true } } },
  });

  const [acts, comms, fus, tds, qts, bks, routes, hands] = await Promise.all([
    prisma.crmActivity.findMany({ where: { leadId }, orderBy: { at: "desc" }, take: 300 }),
    prisma.communicationLog.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, take: 300 }),
    prisma.followUp.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.testDrive.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.quotation.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, name: true, model: true, total: true, status: true, createdAt: true } }),
    prisma.booking.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, name: true, model: true, amount: true, status: true, createdAt: true } }),
    prisma.leadAssignment.findMany({ where: { leadId }, orderBy: { at: "desc" } }),
    prisma.leadSalesAssignment.findMany({ where: { leadId }, orderBy: { at: "desc" } }),
  ]);

  // Audit trail: the lead's own changes, plus its follow-ups, quotations and bookings.
  const audits = await prisma.auditLog.findMany({
    where: {
      OR: [
        { entity: "Lead", entityId: leadId, action: { in: ["STATUS_CHANGED", "TEMPERATURE_CHANGED", "MODEL_CHANGED", "CONVERTED_TO_CUSTOMER"] } },
        { entity: "FollowUp", entityId: { in: fus.map((f) => f.id) } },
        { entity: "Quotation", entityId: { in: qts.map((q) => q.id) } },
        { entity: "Booking", entityId: { in: bks.map((b) => b.id) } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  const dealerIds = [...new Set(routes.flatMap((r) => [r.fromDealerId, r.toDealerId]).filter(Boolean) as string[])];
  const dealers = new Map(
    // Other dealerships stay anonymous outside central.
    (await prisma.dealer.findMany({ where: { id: { in: dealerIds } }, select: { id: true, name: true } }))
      .map((d) => [d.id, s.dealerIds === null || s.dealerIds.includes(d.id) ? d.name : "another dealer"]),
  );
  const bookingName = new Map(bks.map((b) => [b.id, b.name]));
  const quoteName = new Map(qts.map((q) => [q.id, q.name]));
  const items: HistoryItem[] = [];
  const push = (i: Omit<HistoryItem, "at"> & { at: Date }) => items.push({ ...i, at: i.at.toISOString() });

  push({ id: `created-${leadId}`, at: lead.createdAt, kind: "CREATED", title: "Inquiry received", detail: `${lead.customer.name} · ${lead.source}`, by: null, link: null });

  // Messages. A sent message is also written as an activity — show it once, as the message.
  const sentKeys = new Set(comms.filter((c) => c.status === "SENT").map((c) => `${c.channel}|${c.body.slice(0, 120)}`));
  for (const c of comms)
    push({
      id: `msg-${c.id}`, at: c.sentAt ?? c.createdAt, kind: "MESSAGE",
      title: `${CHANNEL[c.channel] ?? c.channel} ${c.status === "SENT" ? "sent" : c.status === "FAILED" ? "failed" : c.status === "SKIPPED" ? "not sent" : "queued"}${c.template && c.template !== "MANUAL" ? ` · ${label({}, c.template.split(":")[0])}` : ""}`,
      detail: [clip(c.body, 200), c.status !== "SENT" && c.error ? `Reason: ${c.error}` : null].filter(Boolean).join(" — "),
      by: c.sentBy, tone: (["SENT", "FAILED", "SKIPPED"].includes(c.status) ? c.status : null) as HistoryItem["tone"],
    });

  for (const a of acts) {
    if (MESSAGE_ACTIVITY.has(a.type) && sentKeys.has(`${a.type}|${(a.summary ?? "").slice(0, 120)}`)) continue;
    push({
      id: `act-${a.id}`, at: a.at, kind: a.type === "CALL" ? "CALL" : MESSAGE_ACTIVITY.has(a.type) ? "MESSAGE" : "NOTE",
      title: `${label(ACTIVITY_LABELS, a.type)}${a.title && a.title !== "Message" ? ` · ${a.title}` : ""}`,
      detail: [clip(a.summary), a.outcome ? `Outcome: ${a.outcome}` : null, a.nextFollowUpAt ? `Next follow-up ${when(a.nextFollowUpAt)}` : null].filter(Boolean).join(" · ") || null,
      by: a.createdBy,
    });
  }

  const now = Date.now();
  for (const f of fus) {
    const what = f.type ?? "Follow-up";
    push({ id: `fu-${f.id}`, at: f.createdAt, kind: "FOLLOW_UP", title: `${what} scheduled`, detail: `For ${when(f.scheduledAt)}${f.description ? ` · ${clip(f.description)}` : ""}`, by: f.salesperson });
    if (f.status === "COMPLETED" && f.completedAt)
      push({
        id: `fu-done-${f.id}`, at: f.completedAt, kind: "FOLLOW_UP", title: `${what} done${f.recordingUrl ? " · call recording attached" : ""}`,
        detail: clip(f.outcome ?? f.description), by: f.completedBy ?? f.salesperson, recordingUrl: f.recordingUrl,
      });
    if (f.status === "PENDING" && f.scheduledAt.getTime() < now)
      push({ id: `fu-miss-${f.id}`, at: f.scheduledAt, kind: "FOLLOW_UP", title: `${what} missed`, detail: "Not done by the time it was due", by: null, tone: "MISSED" });
  }

  for (const t of tds) {
    push({
      id: `td-${t.id}`, at: t.createdAt, kind: "TEST_DRIVE", title: `Test drive booked · ${t.model}`,
      detail: [`For ${when(t.scheduledAt)}`, t.vehicleRef ? `Vehicle ${t.vehicleRef}` : null].filter(Boolean).join(" · "), by: null,
    });
    if (!["REQUESTED", "SCHEDULED"].includes(t.status) && t.updatedAt.getTime() - t.createdAt.getTime() > 1000)
      push({
        id: `td-st-${t.id}`, at: t.updatedAt, kind: "TEST_DRIVE", title: `Test drive ${label(TD_STATUS_LABELS, t.status).toLowerCase()} · ${t.model}`,
        detail: [t.feedback ? `“${clip(t.feedback, 160)}”` : null, t.satisfaction ? `Rated ${t.satisfaction}/5` : null].filter(Boolean).join(" · ") || null, by: null,
        tone: t.status === "NO_SHOW" ? "MISSED" : null,
      });
  }

  for (const q of qts)
    push({ id: `qt-${q.id}`, at: q.createdAt, kind: "QUOTATION", title: `Quotation ${q.name} created`, detail: `${q.model} · ${money(q.total)}`, by: null });
  for (const b of bks)
    push({ id: `bk-${b.id}`, at: b.createdAt, kind: "BOOKING", title: `Booking ${b.name} created`, detail: `${b.model} · ${money(b.amount)}`, by: null, link: `/crm/bookings/${b.id}` });

  for (const r of routes) {
    const to = r.toDealerId ? dealers.get(r.toDealerId) ?? "a dealer" : "the unassigned queue";
    const from = r.fromDealerId ? dealers.get(r.fromDealerId) : null;
    const verb = r.type === "AUTO" ? "Auto-routed" : r.type === "REASSIGN" ? "Moved" : r.type === "UNASSIGNED" ? "Sent" : "Assigned";
    push({ id: `rt-${r.id}`, at: r.at, kind: "ASSIGNMENT", title: `${verb}${from ? ` from ${from}` : ""} to ${to}`, detail: r.reason, by: r.assignedBy });
    if (r.response && r.respondedAt)
      push({
        id: `rt-resp-${r.id}`, at: r.respondedAt, kind: "ASSIGNMENT",
        title: `${to} ${r.response === "ACCEPTED" ? "accepted the lead" : r.response === "TIMED_OUT" ? "didn't respond in time" : "rejected the lead"}`,
        detail: r.responseNote, by: r.respondedBy, tone: r.response === "ACCEPTED" ? null : "MISSED",
      });
  }
  for (const h of hands)
    push({
      id: `sp-${h.id}`, at: h.at, kind: "SALESPERSON",
      title: h.userName ? `Handed to ${h.userName}${h.mode === "AUTO" ? " (auto)" : ""}` : "Salesperson cleared",
      detail: h.reason, by: h.by,
    });

  for (const a of audits) {
    const d = asObj(a.detail);
    if (a.entity === "Lead" && a.action === "STATUS_CHANGED")
      push({
        id: `au-${a.id}`, at: a.createdAt, kind: "STATUS",
        title: `Status: ${label(STATUS_LABELS, d.from as string)} → ${label(STATUS_LABELS, d.to as string)}`,
        detail: a.reason ? (a.actor === "System" ? a.reason : `Reason: ${a.reason}`) : null, by: a.actor,
      });
    else if (a.entity === "Lead" && a.action === "CONVERTED_TO_CUSTOMER")
      push({ id: `au-${a.id}`, at: a.createdAt, kind: "STATUS", title: `Converted to customer${d.customer ? ` (${d.customer as string})` : ""}`, detail: null, by: a.actor });
    else if (a.entity === "Lead" && a.action === "MODEL_CHANGED")
      push({ id: `au-${a.id}`, at: a.createdAt, kind: "STATUS", title: `Model: ${(d.from as string) || "not set"} → ${(d.to as string) || "not set"}`, detail: null, by: a.actor });
    else if (a.entity === "Lead" && a.action === "TEMPERATURE_CHANGED")
      push({ id: `au-${a.id}`, at: a.createdAt, kind: "TEMPERATURE", title: `Temperature: ${label({}, d.from as string) || "not set"} → ${label({}, d.to as string) || "not set"}`, detail: null, by: a.actor });
    else if (a.entity === "FollowUp")
      push({
        id: `au-${a.id}`, at: a.createdAt, kind: "FOLLOW_UP", title: `Follow-up ${a.action === "CANCELLED" ? "cancelled" : "rescheduled"}`,
        detail: d.to ? `Moved to ${when(new Date(d.to as string))}` : null, by: a.actor,
      });
    else if (a.entity === "Quotation")
      push({ id: `au-${a.id}`, at: a.createdAt, kind: "QUOTATION", title: `Quotation ${quoteName.get(a.entityId) ?? ""} ${label(QT_STATUS_LABELS, a.action).toLowerCase()}`, detail: null, by: a.actor });
    else if (a.entity === "Booking" && a.action !== "CREATED") {
      const name = bookingName.get(a.entityId) ?? "Booking";
      const step = a.action.startsWith("PIPELINE_") ? a.action.slice(9) : null;
      const title = step
        ? `${name}: ${PIPELINE_STEP[step] ?? step.toLowerCase()} updated`
        : a.action === "DOCUMENT_ADDED" ? `${name}: document added`
          : a.action === "DOCUMENT_REMOVED" ? `${name}: document removed`
            : BOOKING_ACTION[a.action] ? `${name}: ${BOOKING_ACTION[a.action]}`
              : `${name}: ${label(BK_STATUS_LABELS, a.action).toLowerCase()}`;
      push({
        id: `au-${a.id}`, at: a.createdAt, kind: "BOOKING", title,
        detail: [a.reason, typeof d.name === "string" ? d.name : null].filter(Boolean).join(" · ") || null,
        by: a.actor, link: `/crm/bookings/${a.entityId}`,
      });
    }
  }

  return items.sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
}
