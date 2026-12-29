import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { open, seal } from "@/lib/secret-box";
import { canApproveDiscount, type CrmScope } from "@/lib/crm-access";
import { renderEmailHtml } from "@/lib/email-layout";

// Outgoing email over SMTP. The central team sets up one account; each
// dealership can set up its own so its customers hear from the dealer's own
// address. Sending picks the dealership's SMTP, then central's, then the
// Resend env fallback (RESEND_API_KEY / EMAIL_FROM).

export type EmailSettingsView = {
  scope: "central" | "dealer";
  configured: boolean;
  host: string; port: number; secure: boolean; username: string;
  fromName: string; fromEmail: string; replyTo: string | null; active: boolean;
  hasPassword: boolean;
  lastTestAt: string | null; lastTestOk: boolean | null;
  canEdit: boolean;
};

export type EmailSettingsInput = {
  host: string; port: number; secure: boolean; username: string;
  /** Leave empty to keep the saved password. */
  password?: string | null;
  fromName: string; fromEmail: string; replyTo?: string | null; active: boolean;
};

/** Whose SMTP this user manages: central → "central"; a dealer owner / manager → their dealership. */
function scopeKey(s: CrmScope): { key: string; dealerId: string | null } {
  if (s.level === "central") return { key: "central", dealerId: null };
  if (s.level === "dealer" && s.dealerId && canApproveDiscount(s)) return { key: s.dealerId, dealerId: s.dealerId };
  throw new HttpError(403, "Only the central team or a dealer owner / manager can manage email settings.");
}

export async function getEmailSettings(s: CrmScope): Promise<EmailSettingsView> {
  const { key, dealerId } = scopeKey(s);
  const r = await prisma.emailSettings.findUnique({ where: { scope: key } });
  return {
    scope: dealerId ? "dealer" : "central",
    configured: !!r,
    host: r?.host ?? "", port: r?.port ?? 587, secure: r?.secure ?? false, username: r?.username ?? "",
    fromName: r?.fromName ?? "", fromEmail: r?.fromEmail ?? "", replyTo: r?.replyTo ?? null, active: r?.active ?? true,
    hasPassword: !!r?.passwordEnc,
    lastTestAt: r?.lastTestAt?.toISOString() ?? null, lastTestOk: r?.lastTestOk ?? null,
    canEdit: true,
  };
}

const HOST = /^[a-z0-9.-]+\.[a-z]{2,}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function saveEmailSettings(s: CrmScope, v: EmailSettingsInput): Promise<EmailSettingsView> {
  const { key, dealerId } = scopeKey(s);
  const host = v.host.trim().toLowerCase();
  if (!HOST.test(host)) throw new HttpError(422, "Enter the SMTP server, e.g. smtp.gmail.com");
  if (!Number.isInteger(v.port) || v.port < 1 || v.port > 65535) throw new HttpError(422, "Enter a valid port (usually 587 or 465).");
  if (!EMAIL.test(v.fromEmail.trim())) throw new HttpError(422, "Enter a valid 'from' email address.");
  if (v.replyTo && !EMAIL.test(v.replyTo.trim())) throw new HttpError(422, "Enter a valid reply-to address, or leave it blank.");
  if (!v.username.trim()) throw new HttpError(422, "Enter the SMTP username.");
  const existing = await prisma.emailSettings.findUnique({ where: { scope: key } });
  const password = v.password?.trim();
  if (!existing && !password) throw new HttpError(422, "Enter the SMTP password.");
  const data = {
    host, port: v.port, secure: v.secure, username: v.username.trim(), fromName: v.fromName.trim() || "Seeka Motor",
    fromEmail: v.fromEmail.trim().toLowerCase(), replyTo: v.replyTo?.trim() || null, active: v.active,
    updatedBy: s.userName, lastTestAt: null, lastTestOk: null,
    ...(password ? { passwordEnc: seal(password) } : {}),
  };
  await prisma.emailSettings.upsert({
    where: { scope: key },
    update: data,
    create: { scope: key, dealerId, ...data, passwordEnc: data.passwordEnc ?? seal(password!) },
  });
  // Never log the password itself.
  await recordAudit(prisma, { entity: "EmailSettings", entityId: key, action: "SMTP_SAVED", actor: s.userName, detail: { host, port: v.port, fromEmail: data.fromEmail } });
  return getEmailSettings(s);
}

function transporter(r: { host: string; port: number; secure: boolean; username: string; passwordEnc: string }) {
  return nodemailer.createTransport({
    host: r.host, port: r.port, secure: r.secure,
    auth: { user: r.username, pass: open(r.passwordEnc) },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
    // Refuse to send credentials over an unencrypted connection.
    requireTLS: !r.secure,
  });
}

const TEST_TEXT = "Your SMTP settings work. Customer emails from the CRM will go out from this address, in this design.";

/** Connects and sends a test email to the signed-in user's own address. */
export async function testEmailSettings(s: CrmScope, to: string): Promise<{ ok: boolean; error?: string }> {
  const { key } = scopeKey(s);
  const r = await prisma.emailSettings.findUnique({ where: { scope: key } });
  if (!r) throw new HttpError(409, "Save the SMTP settings first.");
  if (!EMAIL.test(to)) throw new HttpError(422, "Your login has no valid email to send the test to.");
  let result: { ok: boolean; error?: string };
  try {
    await transporter(r).sendMail({
      from: { name: r.fromName, address: r.fromEmail }, to, replyTo: r.replyTo ?? undefined,
      subject: "Seeka CRM — test email", text: TEST_TEXT,
      html: renderEmailHtml({ eyebrow: "Email settings", title: "Your email settings work", body: TEST_TEXT, origin: process.env.APP_URL }),
    });
    result = { ok: true };
  } catch (e) {
    result = { ok: false, error: e instanceof Error ? e.message.slice(0, 300) : "Couldn't send" };
  }
  await prisma.emailSettings.update({ where: { scope: key }, data: { lastTestAt: new Date(), lastTestOk: result.ok } });
  return result;
}

/** Is there any way to send email for this dealership (its SMTP, central's, or the env fallback)? */
export async function emailConfigured(dealerId?: string | null): Promise<boolean> {
  if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) return true;
  const n = await prisma.emailSettings.count({ where: { active: true, scope: { in: dealerId ? [dealerId, "central"] : ["central"] } } });
  return n > 0;
}

export type SendResult = { ok: true; ref?: string } | { ok: false; error: string };

/** Sends one email: the dealership's SMTP, else central's, else Resend from env. */
export async function sendEmail(m: { dealerId?: string | null; to: string; subject: string; text: string; html?: string }): Promise<SendResult> {
  try {
    const rows = await prisma.emailSettings.findMany({
      where: { active: true, scope: { in: m.dealerId ? [m.dealerId, "central"] : ["central"] } },
    });
    const r = rows.find((x) => x.scope === m.dealerId) ?? rows.find((x) => x.scope === "central");
    if (r) {
      const info = await transporter(r).sendMail({
        from: { name: r.fromName, address: r.fromEmail }, to: m.to, replyTo: r.replyTo ?? undefined,
        subject: m.subject, text: m.text, html: m.html,
      });
      return { ok: true, ref: info.messageId };
    }
    if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
        body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [m.to], subject: m.subject, text: m.text, html: m.html }),
        signal: AbortSignal.timeout(10_000),
      });
      const j = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      return res.ok ? { ok: true, ref: j.id } : { ok: false, error: j.message ?? `HTTP ${res.status}` };
    }
    return { ok: false, error: "Email is not set up" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.slice(0, 300) : "Send failed" };
  }
}
