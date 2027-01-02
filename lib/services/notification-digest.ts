import { prisma } from "@/lib/prisma";
import { emailConfigured, sendEmail } from "@/lib/services/email-settings";
import { effectivePerms } from "@/lib/services/rbac";
import { listNotifications, unreadCount } from "@/lib/services/notifications";
import { renderUnreadDigestHtml, unreadDigestText } from "@/lib/email-layout";
import type { Area, Role } from "@/lib/permissions";

// ───────────────────────────────────────────────────────────────────────────
// Unread-notification digest — the cron companion to the instant emails.
//
// Instant emails (notify → notification-email) fire the moment something
// happens. This sweep catches the ones people DIDN'T open: once per run it
// emails each user a round-up of their still-unread bell notifications, using
// the SAME per-role visibility as the in-app bell (so a dealer only ever sees
// their own, a scoped CRM user never sees central broadcasts, etc.).
//
// Cadence is set by how often the cron calls it (e.g. daily). To avoid nagging
// about ancient items we only remind about unread from the last FRESH_DAYS.
// Honours the global PLATFORM_EMAILS switch and each user's emailNotifications.
// ───────────────────────────────────────────────────────────────────────────

const FRESH_DAYS = 14; // don't nag about notifications older than this
const PER_EMAIL = 10; // list at most this many items per digest

function emailsEnabled(): boolean {
  return (process.env.PLATFORM_EMAILS ?? "on").toLowerCase() !== "off";
}

export async function sendUnreadDigests(): Promise<{ usersEmailed: number; scanned: number }> {
  if (!emailsEnabled() || !(await emailConfigured())) return { usersEmailed: 0, scanned: 0 };

  const users = await prisma.user.findMany({
    where: { disabled: false, emailNotifications: true, email: { not: "" } },
    select: { id: true, name: true, email: true, role: true, dealerId: true },
  });

  const origin = process.env.APP_URL;
  const freshAfter = Date.now() - FRESH_DAYS * 24 * 60 * 60 * 1000;
  const navByRole = new Map<string, Area[]>(); // cache nav areas per role
  let usersEmailed = 0;

  for (const u of users) {
    try {
      let nav = navByRole.get(u.role);
      if (!nav) {
        nav = (await effectivePerms(u.role as Role)).n;
        navByRole.set(u.role, nav);
      }
      const viewer = { id: u.id, role: u.role as Role, n: nav };

      // Newest unread the user can actually see, then keep only the fresh ones.
      const latest = await listNotifications(viewer, { unreadOnly: true, limit: PER_EMAIL });
      const fresh = latest.filter((r) => new Date(r.createdAt).getTime() >= freshAfter);
      if (!fresh.length) continue;

      const total = await unreadCount(viewer);
      const items = fresh.map((r) => ({ title: r.title, message: r.message }));
      const subject = `You have ${total} unread notification${total === 1 ? "" : "s"} in Seeka`;
      await sendEmail({
        dealerId: u.dealerId,
        to: u.email,
        subject,
        text: unreadDigestText({ name: u.name, items, total, origin }),
        html: renderUnreadDigestHtml({ name: u.name, items, total, origin }),
      }).catch(() => {});
      usersEmailed++;
    } catch {
      // one bad user must not stop the sweep
    }
  }
  return { usersEmailed, scanned: users.length };
}
