import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { open, seal } from "@/lib/secret-box";
import type { CrmScope } from "@/lib/crm-access";
import { EVENT_TEMPLATES } from "@/lib/crm-templates";

// Automatic customer messages on WhatsApp (Meta WhatsApp Business Cloud API).
// WhatsApp lets a business message a customer first only with a template Meta
// has approved, so each CRM event maps to one approved template whose body
// variables {{1}}, {{2}}… are filled in the order WA_PARAMS lists. The central
// team sets up one business number for the whole network (CRM Settings).

const GRAPH = "https://graph.facebook.com/v21.0";

/** Body variables of each event's template, in {{1}}, {{2}}… order. */
export const WA_PARAMS: Record<string, string[]> = {
  TEST_DRIVE_CONFIRMED: ["name", "model", "when", "dealer"],
  TEST_DRIVE_REMINDER: ["name", "model", "when", "dealer"],
  BOOKING_CONFIRMED: ["name", "model", "ref"],
  LOAN_APPROVED: ["name", "model", "ref", "financier"],
  READY_FOR_HANDOVER: ["name", "model", "ref"],
  DELIVERY_COMPLETED: ["name", "model"],
  COMPLAINT_REGISTERED: ["name", "ref", "subject", "due"],
  TICKET_NEEDS_INFO: ["name", "ref", "needed"],
  COMPLAINT_RESOLVED: ["name", "ref", "resolution"],
};

/** Suggested template text to submit to Meta for approval (the email text with numbered variables). */
export function suggestedTemplate(event: string): string {
  const def = EVENT_TEMPLATES[event];
  const params = WA_PARAMS[event] ?? [];
  if (!def) return "";
  return def.body
    .replace(/\{\{dealerAt\}\}/g, " at {{dealer}}")
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => (params.includes(k) ? `{{${params.indexOf(k) + 1}}}` : ""))
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Variable values for an event; WhatsApp refuses empty or multi-line values. */
export function templateParams(event: string, data: Record<string, string | null | undefined>): string[] {
  return (WA_PARAMS[event] ?? []).map((k) => {
    const v = (data[k] ?? "").replace(/\s+/g, " ").trim();
    return (v || (k === "dealer" ? "Seeka" : "-")).slice(0, 1000);
  });
}

export type WhatsAppSettingsView = {
  configured: boolean;
  phoneNumberId: string;
  displayNumber: string | null;
  language: string;
  templates: Record<string, string>;
  active: boolean;
  hasToken: boolean;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  events: { key: string; name: string; params: string[]; suggested: string }[];
};

export type WhatsAppSettingsInput = {
  phoneNumberId: string;
  /** Leave empty to keep the saved token. */
  accessToken?: string | null;
  displayNumber?: string | null;
  language: string;
  templates: Record<string, string>;
  active: boolean;
};

function requireCentralAdmin(s: CrmScope) {
  if (s.level !== "central") throw new HttpError(403, "WhatsApp is set up by the Seeka central team.");
}

const SCOPE = "central";
const TEMPLATE_NAME = /^[a-z0-9_]{1,512}$/;

export async function getWhatsAppSettings(s: CrmScope): Promise<WhatsAppSettingsView> {
  requireCentralAdmin(s);
  const r = await prisma.whatsAppSettings.findUnique({ where: { scope: SCOPE } });
  return {
    configured: !!r,
    phoneNumberId: r?.phoneNumberId ?? "",
    displayNumber: r?.displayNumber ?? null,
    language: r?.language ?? "en",
    templates: (r?.templates as Record<string, string> | null) ?? {},
    active: r?.active ?? true,
    hasToken: !!r?.accessTokenEnc,
    lastTestAt: r?.lastTestAt?.toISOString() ?? null,
    lastTestOk: r?.lastTestOk ?? null,
    events: Object.keys(WA_PARAMS).map((key) => ({ key, name: EVENT_TEMPLATES[key]?.name ?? key, params: WA_PARAMS[key], suggested: suggestedTemplate(key) })),
  };
}

export async function saveWhatsAppSettings(s: CrmScope, v: WhatsAppSettingsInput): Promise<WhatsAppSettingsView> {
  requireCentralAdmin(s);
  const phoneNumberId = v.phoneNumberId.trim();
  if (!/^\d{6,20}$/.test(phoneNumberId)) throw new HttpError(422, "Enter the Phone number ID from Meta (digits only), not the phone number itself.");
  const language = v.language.trim() || "en";
  if (!/^[a-z]{2,3}(_[A-Z]{2})?$/.test(language)) throw new HttpError(422, "Enter the template language code, e.g. en, en_US or hi.");
  const templates: Record<string, string> = {};
  for (const [k, name] of Object.entries(v.templates ?? {})) {
    if (!WA_PARAMS[k]) continue;
    const n = name.trim();
    if (!n) continue;
    if (!TEMPLATE_NAME.test(n)) throw new HttpError(422, `Template name "${n}" — use the exact name from Meta: lowercase letters, numbers and _ only.`);
    templates[k] = n;
  }
  const existing = await prisma.whatsAppSettings.findUnique({ where: { scope: SCOPE } });
  const token = v.accessToken?.trim();
  if (!existing && !token) throw new HttpError(422, "Enter the access token.");
  const data = {
    phoneNumberId, language, templates, active: v.active, displayNumber: v.displayNumber?.trim() || null,
    updatedBy: s.userName, lastTestAt: null, lastTestOk: null,
    ...(token ? { accessTokenEnc: seal(token) } : {}),
  };
  await prisma.whatsAppSettings.upsert({
    where: { scope: SCOPE },
    update: data,
    create: { scope: SCOPE, ...data, accessTokenEnc: data.accessTokenEnc ?? seal(token!) },
  });
  // Never log the token itself.
  await recordAudit(prisma, { entity: "WhatsAppSettings", entityId: SCOPE, action: "WHATSAPP_SAVED", actor: s.userName, detail: { phoneNumberId, templates: Object.keys(templates).length } });
  return getWhatsAppSettings(s);
}

type Account = { phoneNumberId: string; token: string; language: string; templates: Record<string, string> };

/** The live account, or null when WhatsApp isn't set up or is paused. */
async function account(): Promise<Account | null> {
  const r = await prisma.whatsAppSettings.findUnique({ where: { scope: SCOPE } });
  if (!r || !r.active) return null;
  try {
    return { phoneNumberId: r.phoneNumberId, token: open(r.accessTokenEnc), language: r.language, templates: (r.templates as Record<string, string> | null) ?? {} };
  } catch {
    return null; // token sealed with another AUTH_SECRET
  }
}

/** Approved template name for an event, or null when WhatsApp or that event isn't set up. */
export async function whatsappTemplateFor(event: string): Promise<string | null> {
  const a = await account();
  return a?.templates[event] ?? null;
}

/** Indian 10-digit mobile → WhatsApp number (country code, digits only). */
export function waNumber(mobile: string): string | null {
  const d = mobile.replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  if (d.length === 12 && d.startsWith("91")) return d;
  return null;
}

export type WaResult = { ok: true; ref?: string } | { ok: false; error: string };

async function post(a: Account, body: unknown): Promise<WaResult> {
  try {
    const r = await fetch(`${GRAPH}/${a.phoneNumberId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${a.token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const j = (await r.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
    return r.ok ? { ok: true, ref: j.messages?.[0]?.id } : { ok: false, error: j.error?.message ?? `HTTP ${r.status}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
}

/** Send an approved template to a customer's mobile. */
export async function sendWhatsAppTemplate(v: { to: string; template: string; params: string[] }): Promise<WaResult> {
  const a = await account();
  if (!a) return { ok: false, error: "WhatsApp is not set up" };
  const to = waNumber(v.to);
  if (!to) return { ok: false, error: "Not a valid mobile number" };
  return post(a, {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: v.template,
      language: { code: a.language },
      ...(v.params.length ? { components: [{ type: "body", parameters: v.params.map((text) => ({ type: "text", text })) }] } : {}),
    },
  });
}

/** Sends Meta's built-in "hello_world" template (available on every account) to check the setup. */
export async function testWhatsApp(s: CrmScope, mobile: string): Promise<WaResult> {
  requireCentralAdmin(s);
  const a = await account();
  if (!a) return { ok: false, error: "Save the settings (with sending on) first." };
  const to = waNumber(mobile);
  if (!to) throw new HttpError(422, "Enter a 10-digit mobile number to send the test to.");
  const res = await post(a, { messaging_product: "whatsapp", to, type: "template", template: { name: "hello_world", language: { code: "en_US" } } });
  await prisma.whatsAppSettings.update({ where: { scope: SCOPE }, data: { lastTestAt: new Date(), lastTestOk: res.ok } });
  return res;
}
