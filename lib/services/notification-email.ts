import { prisma } from "@/lib/prisma";
import { sendEmail, emailConfigured } from "@/lib/services/email-settings";
import { approverRolesForArea } from "@/lib/services/rbac";
import { renderStaffNotificationHtml, staffNotificationText } from "@/lib/email-layout";
import type { Area } from "@/lib/permissions";
import type { NotifyInput } from "@/lib/services/notifications";

// ───────────────────────────────────────────────────────────────────────────
// Platform email — the one place that turns in-app notifications into emails.
//
// It runs right after notify() writes the bell notification (non-blocking), so
// every approval request, action request, and decision outcome across the whole
// app is emailed to the right people with no per-service wiring.
//
// WHO gets emailed (policy — edit shouldEmail / resolveRecipients to change):
//   • a notification addressed to a person      (recipientUserId)  → that person
//   • a notification addressed to a role         (recipientRole)    → that role's users
//   • an ACTION event with no specific recipient (shared approval queue)
//                                                                   → whoever can approve in that area
//   • everything else (broad INFO/SUCCESS/WARNING area broadcasts)  → bell only, no email
//
// Global kill-switch: set PLATFORM_EMAILS=off to silence all platform email.
// Per-user opt-out: User.emailNotifications (default true).
// ───────────────────────────────────────────────────────────────────────────

const MAX_RECIPIENTS = 50; // never blast more than this from one notification

function emailsEnabled(): boolean {
  return (process.env.PLATFORM_EMAILS ?? "on").toLowerCase() !== "off";
}

// Does this notification warrant an email at all (targeting / severity)?
export function shouldEmail(n: NotifyInput): boolean {
  if (n.recipientUserId || n.recipientRole) return true; // aimed at someone
  if (n.severity === "ACTION" && n.area && n.area !== "system") return true; // shared approval queue
  return false; // broad informational broadcast → bell only
}

type Recipient = { email: string; name: string; dealerId: string | null };

// Resolve the actual people to email for this notification.
async function resolveRecipients(n: NotifyInput): Promise<Recipient[]> {
  const base = { disabled: false, emailNotifications: true, email: { not: "" } } as const;
  let where;
  if (n.recipientUserId) {
    where = { ...base, id: n.recipientUserId };
  } else if (n.recipientRole) {
    where = { ...base, role: n.recipientRole as never };
  } else {
    // Shared approval queue: email the roles allowed to approve in this area.
    const roles = await approverRolesForArea(n.area as Area);
    if (!roles.length) return [];
    where = { ...base, role: { in: roles as never[] } };
  }
  const users = await prisma.user.findMany({
    where,
    select: { email: true, name: true, dealerId: true },
    take: MAX_RECIPIENTS + 1,
  });
  // De-dupe by email (a person targeted twice shouldn't get two copies).
  const seen = new Set<string>();
  const out: Recipient[] = [];
  for (const u of users) {
    const e = u.email.trim().toLowerCase();
    if (!e || seen.has(e)) continue;
    seen.add(e);
    out.push({ email: u.email, name: u.name, dealerId: u.dealerId });
  }
  return out.slice(0, MAX_RECIPIENTS);
}

// Fire-and-forget: send the email(s) for one notification. Never throws — a
// mail failure must never affect the business flow or the bell notification.
export async function emailNotification(n: NotifyInput): Promise<void> {
  try {
    if (!emailsEnabled() || !shouldEmail(n)) return;
    if (!(await emailConfigured())) return; // no SMTP / no Resend → silently skip
    const recipients = await resolveRecipients(n);
    if (!recipients.length) return;

    const origin = process.env.APP_URL;
    const staff = {
      event: n.event,
      title: n.title,
      message: n.message,
      severity: n.severity ?? "INFO",
      area: n.area,
      href: n.href ?? null,
    };
    const html = renderStaffNotificationHtml(staff, origin);
    const text = staffNotificationText(staff, origin);
    const subject = n.title;

    await Promise.all(
      recipients.map((r) =>
        sendEmail({ dealerId: r.dealerId, to: r.email, subject, text, html }).catch(() => {}),
      ),
    );
  } catch {
    // swallow — platform email is best-effort
  }
}
