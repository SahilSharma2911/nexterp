import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { notify } from "@/lib/services/crm-notifications";
import { nextCrmCode, withCodeRetry } from "@/lib/crm-seq";
import { normalizeMobile } from "@/lib/crm-rules";
import type { CrmScope } from "@/lib/crm-access";
import {
  COMPLAINT_STATUS_LABELS, CUSTOMER_STATUS_LABELS, CUSTOMER_TOPICS, TICKET_STAGE_LABELS, isWaiting, resumeDue,
  type CustomerTopicKey, type TicketStage,
} from "@/lib/complaint-rules";
import { createComplaint, ticketContext } from "@/lib/services/crm-complaints";
import type { Attachment } from "@/modules/crm/complaints/schema";

// Customer-raised support tickets — the public "Raise a ticket" form (hosted at
// /support, or the website's own form posting to the public API). The customer
// is identified by mobile number; a booking number or VIN, if given, must
// belong to that mobile. Nothing here trusts the caller beyond that.

/** The public side acts as the central team (no dealer scope), credited to the customer. */
function customerScope(name: string): CrmScope {
  return { userId: "", userName: `Customer · ${name}`, level: "central", crmRole: null, dealerIds: null, dealerId: null, regionId: null };
}

/** Tickets per mobile number in 24 hours (spam guard for the public form). */
export const PUBLIC_TICKETS_PER_DAY = 5;

export type PublicTicketInput = {
  name: string;
  mobile: string;
  email?: string | null;
  topic: CustomerTopicKey;
  /** Booking number (BKG-…) or vehicle VIN the issue is about. */
  reference?: string | null;
  subject: string;
  description?: string | null;
  /** Vehicle can't be used / safety concern → raised as high priority. */
  urgent?: boolean;
  consent?: boolean;
  attachments?: Attachment[];
};

export async function raisePublicTicket(v: PublicTicketInput, ctx: { channel: "WEBSITE" | "OTHER"; source: string }) {
  const mobile = normalizeMobile(v.mobile);
  if (mobile.length !== 10) throw new HttpError(422, "Enter your 10-digit mobile number.");
  const topic = CUSTOMER_TOPICS.find((t) => t.key === v.topic);
  if (!topic) throw new HttpError(422, "Pick what your issue is about.");

  // Spam guard: a handful of tickets per mobile per day.
  const since = new Date(Date.now() - 24 * 3600_000);
  const recent = await prisma.crmComplaint.count({ where: { customer: { mobile }, createdAt: { gte: since } } });
  if (recent >= PUBLIC_TICKETS_PER_DAY)
    throw new HttpError(429, "You've raised several tickets today — our team will be in touch. Call us if it's urgent.");

  // Find the customer by mobile; a first-time contact becomes a new customer record.
  let customer = await prisma.crmCustomer.findFirst({ where: { OR: [{ mobile }, { altMobile: mobile }] } });
  if (!customer) {
    customer = await withCodeRetry(async () =>
      (await prisma.crmCustomer.findFirst({ where: { OR: [{ mobile }, { altMobile: mobile }] } })) ??
      prisma.crmCustomer.create({
        data: {
          code: await nextCrmCode("customer"), name: v.name.trim(), mobile, email: v.email?.trim() || null,
          source: ctx.source, consent: !!v.consent,
        },
      }),
    );
  } else if (v.consent && !customer.consent) {
    await prisma.crmCustomer.update({ where: { id: customer.id }, data: { consent: true } });
  }

  // A booking number / VIN must belong to this mobile.
  const scope = customerScope(customer.name);
  const tc = await ticketContext(scope, customer.id);
  let bookingId: string | null = null;
  let vehicleId: string | null = null;
  const ref = v.reference?.trim().toUpperCase();
  if (ref) {
    const b = tc.bookings.find((x) => x.name.toUpperCase() === ref);
    const veh = tc.vehicles.find((x) => x.vin.toUpperCase() === ref);
    if (b) bookingId = b.id;
    else if (veh) vehicleId = veh.id;
    else throw new HttpError(422, "We couldn't find that booking number or VIN for this mobile number. Check it, or leave it blank.");
  }
  const booking = bookingId ? tc.bookings.find((x) => x.id === bookingId) : null;
  // Topic decides the stage; "it depends" topics follow the booking / the customer's journey.
  const stage = (topic.stage ?? booking?.stage ?? (vehicleId ? "POST_DELIVERY" : tc.suggestedStage)) as TicketStage;

  const t = await createComplaint(scope, {
    customerId: customer.id,
    ticketType: topic.type,
    stage,
    category: topic.category,
    channel: ctx.channel,
    subject: v.subject,
    description: v.description ?? null,
    priority: v.urgent ? "HIGH" : "MEDIUM",
    bookingId,
    vehicleId,
    attachments: v.attachments,
  });
  await recordAudit(prisma, { entity: "CrmComplaint", entityId: t.id, action: "RAISED_BY_CUSTOMER", actor: `${ctx.source} · ${mobile.slice(-4).padStart(10, "•")}` });
  return { ticket: t.name, stage: TICKET_STAGE_LABELS[stage] };
}

async function findForCustomer(ticket: string, mobileRaw: string) {
  const mobile = normalizeMobile(mobileRaw);
  const c = await prisma.crmComplaint.findFirst({
    where: { name: { equals: ticket.trim(), mode: "insensitive" }, customer: { OR: [{ mobile }, { altMobile: mobile }] } },
    include: { notes: { orderBy: { at: "asc" } } },
  });
  // Same answer whether the ticket doesn't exist or the mobile doesn't match.
  if (!c) throw new HttpError(404, "No ticket found for that number and mobile.");
  return c;
}

/** What the customer may see about their ticket: status history and the outcome — no internal notes. */
export async function trackPublicTicket(ticket: string, mobile: string) {
  const c = await findForCustomer(ticket, mobile);
  const steps = c.notes
    .filter((n) => n.kind === "STATUS" && (n.body.startsWith("Ticket raised") || n.body.includes("→")))
    .map((n) => {
      const to = Object.entries(COMPLAINT_STATUS_LABELS).find(([, label]) => n.body.includes(`→ ${label}`))?.[0];
      return { at: n.at.toISOString(), label: to ? CUSTOMER_STATUS_LABELS[to] : "Ticket received" };
    });
  const customerReplies = c.notes.filter((n) => n.by?.startsWith("Customer")).map((n) => ({ at: n.at.toISOString(), text: n.body }));
  return {
    ticket: c.name,
    subject: c.subject,
    status: c.status,
    statusLabel: CUSTOMER_STATUS_LABELS[c.status] ?? c.status,
    stage: c.stage ? TICKET_STAGE_LABELS[c.stage] : null,
    raisedAt: c.createdAt.toISOString(),
    expectedBy: c.status === "RESOLVED" || c.status === "CLOSED" || isWaiting(c.status) ? null : c.dueAt?.toISOString() ?? null,
    needed: c.status === "WAITING_CUSTOMER" ? c.waitingOn : null,
    resolution: c.status === "RESOLVED" || c.status === "CLOSED" ? c.resolution : null,
    canReply: c.status === "WAITING_CUSTOMER",
    steps,
    replies: customerReplies,
  };
}

/** The customer answers a "we need something from you" request — the ticket goes back to the team. */
export async function replyPublicTicket(ticket: string, mobile: string, message: string, attachments: Attachment[] = []) {
  const c = await findForCustomer(ticket, mobile);
  if (c.status !== "WAITING_CUSTOMER") throw new HttpError(409, "This ticket isn't waiting for a reply from you.");
  const text = message.trim();
  if (text.length < 2) throw new HttpError(422, "Write your reply.");
  const now = new Date();
  const merged = [...((c.attachments as Attachment[] | null) ?? []), ...attachments].slice(0, 20);
  await prisma.crmComplaint.update({
    where: { id: c.id },
    data: {
      status: "IN_PROGRESS", pausedAt: null, waitingOn: null, dueAt: resumeDue(c.dueAt, c.pausedAt, now),
      ...(attachments.length ? { attachments: merged } : {}),
      notes: {
        create: [
          { kind: "NOTE", body: text.slice(0, 2000), by: "Customer (website)" },
          { kind: "STATUS", body: `${COMPLAINT_STATUS_LABELS.WAITING_CUSTOMER} → ${COMPLAINT_STATUS_LABELS.IN_PROGRESS}: customer replied`, by: "Customer (website)" },
        ],
      },
    },
  });
  await notify({
    event: "ComplaintCustomerReplied", entityType: "Complaint", entityId: c.id, dealerId: c.dealerId,
    ...(c.assignedToId ? { userIds: [c.assignedToId] } : {}), central: !c.dealerId, severity: "ACTION",
    message: `${c.name}: the customer replied — ${text.slice(0, 120)}`,
  });
  return trackPublicTicket(ticket, mobile);
}
