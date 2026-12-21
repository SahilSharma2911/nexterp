import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { assertCustomer, assertLead } from "@/lib/crm-scope";
import type { CrmScope } from "@/lib/crm-access";
import { EVENT_TEMPLATES, renderTemplate } from "@/lib/crm-templates";

// Customer communication over WhatsApp / SMS / email (PRD §12.3–12.4, §19.2).
// Providers switch on from environment variables; until then every message is
// still logged (status SKIPPED) so nothing silently disappears. A message goes
// out only with the customer's communication consent.
//
//   WhatsApp (Meta Cloud API): WHATSAPP_TOKEN, WHATSAPP_PHONE_ID
//   SMS (any HTTP gateway):    SMS_API_URL, SMS_API_KEY, SMS_SENDER_ID
//   Email (Resend):            RESEND_API_KEY, EMAIL_FROM

export type Channel = "WHATSAPP" | "SMS" | "EMAIL";
export const CHANNELS: Channel[] = ["WHATSAPP", "SMS", "EMAIL"];

export function channelConfigured(c: Channel): boolean {
  if (c === "WHATSAPP") return !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
  if (c === "SMS") return !!(process.env.SMS_API_URL && process.env.SMS_API_KEY);
  return !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

type SendResult = { ok: true; ref?: string } | { ok: false; error: string };

async function postJson(url: string, body: unknown, headers: Record<string, string>): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

async function deliver(channel: Channel, to: string, body: string, subject: string): Promise<SendResult> {
  try {
    if (channel === "WHATSAPP") {
      const r = await postJson(
        `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_ID}/messages`,
        { messaging_product: "whatsapp", to: `91${to}`, type: "text", text: { body } },
        { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
      );
      const j = (await r.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
      return r.ok ? { ok: true, ref: j.messages?.[0]?.id } : { ok: false, error: j.error?.message ?? `HTTP ${r.status}` };
    }
    if (channel === "SMS") {
      const r = await postJson(
        process.env.SMS_API_URL!,
        { to: `91${to}`, message: body, sender: process.env.SMS_SENDER_ID ?? "SEEKA" },
        { Authorization: `Bearer ${process.env.SMS_API_KEY}` },
      );
      return r.ok ? { ok: true } : { ok: false, error: `HTTP ${r.status}` };
    }
    const r = await postJson(
      "https://api.resend.com/emails",
      { from: process.env.EMAIL_FROM, to: [to], subject, text: body },
      { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
    );
    const j = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
    return r.ok ? { ok: true, ref: j.id } : { ok: false, error: j.message ?? `HTTP ${r.status}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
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
}) {
  const c = await prisma.crmCustomer.findUnique({
    where: { id: v.customerId },
    select: { name: true, mobile: true, email: true, consent: true },
  });
  if (!c) throw new HttpError(404, "Customer not found");
  const recipient = v.channel === "EMAIL" ? (c.email ?? "") : c.mobile;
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
  if (!channelConfigured(v.channel)) {
    await skip(`${v.channel} provider not configured`);
    return { status: "SKIPPED" as const, error: "Provider not configured" };
  }
  const res = await deliver(v.channel, recipient, v.body, v.subject ?? "Seeka Motors");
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
        customerId: v.customerId, leadId: v.leadId, type: v.channel === "WHATSAPP" ? "WHATSAPP" : v.channel,
        summary: v.body.slice(0, 500), createdBy: v.sentBy, title: v.template ?? "Message",
      },
    });
  return res.ok ? { status: "SENT" as const } : { status: "FAILED" as const, error: res.error };
}

/** Best configured channel for an automated message. */
function autoChannel(): Channel | null {
  return (["WHATSAPP", "SMS", "EMAIL"] as Channel[]).find(channelConfigured) ?? null;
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
    const channel = autoChannel();
    if (!channel) return;
    const key = `${template}:${v.dedupeKey}`;
    if (await prisma.communicationLog.findFirst({ where: { template: key, status: "SENT" }, select: { id: true } })) return;
    const body = await eventTemplateBody(template);
    if (!body) return;
    const c = await prisma.crmCustomer.findUnique({ where: { id: v.customerId }, select: { name: true } });
    const data = { name: c?.name ?? "there", ...v.data, dealerAt: v.data.dealer ? ` at ${v.data.dealer}` : "" };
    await sendToCustomer({
      customerId: v.customerId, leadId: v.leadId, bookingId: v.bookingId, channel, template: key,
      body: renderTemplate(body, data), sentBy: "System",
    });
  } catch {
    // customer messaging must never break the business flow
  }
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
  return sendToCustomer({ ...v, body, subject: v.subject ?? undefined, sentBy: s.userName, template: "MANUAL" });
}

export async function listCommunications(s: CrmScope, f: { customerId?: string; leadId?: string }) {
  if (f.customerId) await assertCustomer(s, f.customerId);
  else if (f.leadId) await assertLead(s, f.leadId);
  else throw new HttpError(422, "customerId or leadId is required");
  const rows = await prisma.communicationLog.findMany({
    where: f.leadId ? { leadId: f.leadId } : { customerId: f.customerId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return {
    channels: CHANNELS.map((c) => ({ channel: c, configured: channelConfigured(c) })),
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
  if (Object.keys(data).length)
    await prisma.crmCustomer.update({ where: { id }, data });
}
