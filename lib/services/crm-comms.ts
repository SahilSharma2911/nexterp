import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { assertCustomer, assertLead } from "@/lib/crm-scope";
import { dealerRecordWhere, leadWhere, type CrmScope } from "@/lib/crm-access";
import type { Prisma } from "@prisma/client";
import { EVENT_TEMPLATES, renderTemplate } from "@/lib/crm-templates";
import { emailConfigured, sendEmail } from "@/lib/services/email-settings";
import { sendWhatsAppTemplate, templateParams, whatsappTemplateFor } from "@/lib/services/whatsapp";
import { CONSENT_NOTE, EVENT_EMAIL, renderEmailHtml, type EmailLayout } from "@/lib/email-layout";

// Customer communication (PRD §12.3–12.4, §19.2). Messages staff write go by
// email. Automatic event messages go by email AND WhatsApp, each when set up:
// email over the dealership's own SMTP, else the central team's (CRM Settings
// → Email), else Resend from env; WhatsApp over the central business number
// with a Meta-approved template per event (CRM Settings → WhatsApp). A channel
// that isn't set up is skipped without a log row; on a set-up channel every
// message is logged (SKIPPED when the customer hasn't consented). SMS is not used.

export type Channel = "EMAIL" | "WHATSAPP";
/** Channels staff can write a free-text message on (WhatsApp needs approved templates). */
export const CHANNELS: Channel[] = ["EMAIL"];

/** The dealership a message is sent on behalf of: the booking's, the lead's, else the customer's latest. */
async function dealerFor(v: { customerId: string; leadId?: string | null; bookingId?: string | null }): Promise<string | null> {
  if (v.bookingId) {
    const b = await prisma.booking.findUnique({ where: { id: v.bookingId }, select: { dealerId: true } });
    if (b?.dealerId) return b.dealerId;
  }
  const l = await prisma.lead.findFirst({
    where: v.leadId ? { id: v.leadId } : { customerId: v.customerId, dealerId: { not: null } },
    orderBy: { createdAt: "desc" },
    select: { dealerId: true },
  });
  return l?.dealerId ?? null;
}

/** Send one message to a customer and log it (never throws on delivery failure). */
export async function sendToCustomer(v: {
  customerId: string;
  channel: Channel;
  body: string;
  subject?: string;
  leadId?: string | null;
  bookingId?: string | null;
  template?: string | null;
  sentBy: string;
  /** Whose email account to send from; worked out from the booking / lead when omitted. */
  dealerId?: string | null;
  /** Heading, facts and button for the branded email (the body is always v.body). */
  layout?: Pick<EmailLayout, "eyebrow" | "title" | "details" | "cta">;
}) {
  const c = await prisma.crmCustomer.findUnique({
    where: { id: v.customerId },
    select: { name: true, mobile: true, email: true, consent: true },
  });
  if (!c) throw new HttpError(404, "Customer not found");
  const recipient = c.email ?? "";
  const log = await prisma.communicationLog.create({
    data: {
      channel: v.channel, recipient: recipient || "—", customerId: v.customerId, leadId: v.leadId ?? null,
      bookingId: v.bookingId ?? null, template: v.template ?? null, body: v.body, sentBy: v.sentBy,
    },
  });
  const skip = (error: string) =>
    prisma.communicationLog.update({ where: { id: log.id }, data: { status: "SKIPPED", error } });

  if (!c.consent) { await skip("Customer has not given communication consent"); return { status: "SKIPPED" as const, error: "No consent" }; }
  if (!recipient) { await skip("No email address on file"); return { status: "SKIPPED" as const, error: "No email" }; }
  const dealerId = v.dealerId !== undefined ? v.dealerId : await dealerFor(v);
  if (!(await emailConfigured(dealerId))) {
    await skip(`${v.channel} provider not configured`);
    return { status: "SKIPPED" as const, error: "Provider not configured" };
  }
  const dealer = dealerId ? (await prisma.dealer.findUnique({ where: { id: dealerId }, select: { name: true } }))?.name ?? null : null;
  const html = renderEmailHtml({ ...v.layout, body: v.body, dealer, footnote: CONSENT_NOTE, origin: process.env.APP_URL });
  const res = await sendEmail({ dealerId, to: recipient, subject: v.subject ?? "Seeka Motor", text: v.body, html });
  await prisma.communicationLog.update({
    where: { id: log.id },
    data: res.ok
      ? { status: "SENT", sentAt: new Date(), providerRef: res.ref ?? null }
      : { status: "FAILED", error: res.error },
  });
  // A sent message is part of the customer's activity history too.
  if (res.ok && v.leadId)
    await prisma.crmActivity.create({
      data: {
        customerId: v.customerId, leadId: v.leadId, type: v.channel,
        summary: v.body.slice(0, 500), createdBy: v.sentBy, title: v.template ?? "Message",
      },
    });
  return res.ok ? { status: "SENT" as const } : { status: "FAILED" as const, error: res.error };
}

/** Event template text: the CRM Settings override if any, else the built-in one. Null = switched off. */
export async function eventTemplateBody(key: string): Promise<string | null> {
  const t = await prisma.crmMessageTemplate.findUnique({ where: { key }, select: { body: true, active: true } });
  if (t) return t.active ? t.body : null;
  return EVENT_TEMPLATES[key]?.body ?? null;
}

/**
 * Event-driven customer message (fire-and-forget). Skips when no provider is
 * configured, the event template is switched off, or the same event was
 * already sent (dedupe key).
 */
export async function notifyCustomer(
  template: keyof typeof EVENT_TEMPLATES,
  v: { customerId: string; leadId?: string | null; bookingId?: string | null; dedupeKey: string; data: Record<string, string> },
) {
  try {
    const body = await eventTemplateBody(template);
    if (!body) return; // switched off in CRM Settings → Customer messages
    const key = `${template}:${v.dedupeKey}`;
    const sent = async (channel: Channel) =>
      !!(await prisma.communicationLog.findFirst({ where: { template: key, channel, status: "SENT" }, select: { id: true } }));
    const c = await prisma.crmCustomer.findUnique({ where: { id: v.customerId }, select: { name: true } });
    const data = { name: c?.name ?? "there", ...v.data, dealerAt: v.data.dealer ? ` at ${v.data.dealer}` : "" };
    const text = renderTemplate(body, data);

    const dealerId = await dealerFor(v);
    if ((await emailConfigured(dealerId)) && !(await sent("EMAIL")))
      await sendToCustomer({
        customerId: v.customerId, leadId: v.leadId, bookingId: v.bookingId, channel: "EMAIL", template: key,
        body: text, sentBy: "System", dealerId,
        subject: `Seeka Motor — ${EVENT_TEMPLATES[template]?.name ?? "Update"}`,
        layout: emailLayoutFor(template, data),
      });

    const waTemplate = await whatsappTemplateFor(template);
    if (waTemplate && !(await sent("WHATSAPP")))
      await sendWhatsAppToCustomer({
        customerId: v.customerId, leadId: v.leadId, bookingId: v.bookingId, logKey: key, text,
        template: waTemplate, params: templateParams(template, data),
      });
  } catch {
    // customer messaging must never break the business flow
  }
}

/** One approved WhatsApp template to a customer, logged like any other message. */
async function sendWhatsAppToCustomer(v: {
  customerId: string; leadId?: string | null; bookingId?: string | null; logKey: string; text: string; template: string; params: string[];
}) {
  const c = await prisma.crmCustomer.findUnique({ where: { id: v.customerId }, select: { mobile: true, consent: true } });
  if (!c) return;
  const log = await prisma.communicationLog.create({
    data: {
      channel: "WHATSAPP", recipient: c.mobile || "—", customerId: v.customerId, leadId: v.leadId ?? null,
      bookingId: v.bookingId ?? null, template: v.logKey, body: v.text, sentBy: "System",
    },
  });
  if (!c.consent) {
    await prisma.communicationLog.update({ where: { id: log.id }, data: { status: "SKIPPED", error: "Customer has not given communication consent" } });
    return;
  }
  const res = await sendWhatsAppTemplate({ to: c.mobile, template: v.template, params: v.params });
  await prisma.communicationLog.update({
    where: { id: log.id },
    data: res.ok ? { status: "SENT", sentAt: new Date(), providerRef: res.ref ?? null } : { status: "FAILED", error: res.error },
  });
  if (res.ok && v.leadId)
    await prisma.crmActivity.create({
      data: { customerId: v.customerId, leadId: v.leadId, type: "WHATSAPP", summary: v.text.slice(0, 500), createdBy: "System", title: v.logKey },
    });
}

/** Event heading + facts for the branded email; support tickets link to tracking when the app URL is known. */
function emailLayoutFor(template: string, data: Record<string, string>): Pick<EmailLayout, "eyebrow" | "title" | "details" | "cta"> {
  const base = EVENT_EMAIL[template]?.(data) ?? {};
  const origin = process.env.APP_URL?.trim().replace(/\/$/, "");
  const ticket = template.startsWith("COMPLAINT_") || template === "TICKET_NEEDS_INFO";
  return { ...base, ...(ticket && origin ? { cta: { label: "Track your ticket", url: `${origin}/support/track` } } : {}) };
}

export const istTime = (d: Date) =>
  d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

// ── API-facing ──────────────────────────────────────────────────────────────
export async function sendManual(
  s: CrmScope,
  v: { customerId: string; leadId?: string | null; channel: Channel; body: string; subject?: string | null },
) {
  await assertCustomer(s, v.customerId);
  if (v.leadId) {
    const l = await prisma.lead.findFirst({ where: { id: v.leadId, customerId: v.customerId }, select: { id: true } });
    if (!l) throw new HttpError(422, "That lead belongs to another customer.");
  }
  const c = await prisma.crmCustomer.findUnique({ where: { id: v.customerId }, select: { name: true } });
  const body = renderTemplate(v.body, { name: c?.name ?? "" });
  // A dealer's staff send from their dealership's account; central from the customer's dealer (else central).
  return sendToCustomer({
    ...v, body, subject: v.subject ?? undefined, sentBy: s.userName, template: "MANUAL",
    ...(s.dealerId ? { dealerId: s.dealerId } : {}),
  });
}

export async function listCommunications(s: CrmScope, f: { customerId?: string; leadId?: string }) {
  if (f.customerId) await assertCustomer(s, f.customerId);
  else if (f.leadId) await assertLead(s, f.leadId);
  else throw new HttpError(422, "customerId or leadId is required");
  // By customer: a dealership sees only messages about its own leads / bookings (as on Customer 360).
  let own: Prisma.CommunicationLogWhereInput = {};
  if (!f.leadId && s.dealerIds !== null) {
    const [ls, bs] = await Promise.all([
      prisma.lead.findMany({ where: { AND: [leadWhere(s) as Prisma.LeadWhereInput, { customerId: f.customerId }] }, select: { id: true } }),
      prisma.booking.findMany({ where: { AND: [dealerRecordWhere(s) as Prisma.BookingWhereInput, { customerId: f.customerId }] }, select: { id: true } }),
    ]);
    own = { OR: [{ leadId: { in: ls.map((l) => l.id) } }, { bookingId: { in: bs.map((b) => b.id) } }] };
  }
  const rows = await prisma.communicationLog.findMany({
    where: f.leadId ? { leadId: f.leadId } : { customerId: f.customerId, ...own },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return {
    channels: await Promise.all(CHANNELS.map(async (c) => ({ channel: c, configured: await emailConfigured(s.dealerId) }))),
    rows: rows.map((r) => ({
      id: r.id, channel: r.channel, recipient: r.recipient, template: r.template, body: r.body,
      status: r.status, error: r.error, sentBy: r.sentBy, createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function setConsent(s: CrmScope, customerId: string, consent: boolean) {
  await assertCustomer(s, customerId);
  await prisma.crmCustomer.update({ where: { id: customerId }, data: { consent } });
}

// Edit a customer's details (fix typos). Mobile is the dedup identity key and
// isn't edited here — use the duplicates/merge flow for that.
export async function updateCrmCustomer(
  s: CrmScope,
  id: string,
  v: {
    name?: string;
    email?: string | null;
    altMobile?: string | null;
    city?: string | null;
    state?: string | null;
    pinCode?: string | null;
    address?: string | null;
    preferredChannel?: string | null;
    preferredContactTime?: string | null;
  },
) {
  await assertCustomer(s, id);
  const data: Record<string, string | null> = {};
  if (v.name !== undefined) {
    const n = v.name.trim();
    if (!n) throw new HttpError(422, "Name is required.");
    data.name = n;
  }
  for (const k of ["email", "altMobile", "city", "state", "pinCode", "address", "preferredChannel", "preferredContactTime"] as const)
    if (v[k] !== undefined) data[k] = v[k]?.trim() || null;
  // Wrong details are worse than none — they'd reach delivery and warranty.
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) throw new HttpError(422, "Enter a valid email.");
  if (data.pinCode && !/^\d{6}$/.test(data.pinCode)) throw new HttpError(422, "Enter the 6-digit PIN code.");
  if (Object.keys(data).length)
    await prisma.crmCustomer.update({ where: { id }, data });
}
