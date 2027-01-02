import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";
import { emailNotification } from "@/lib/services/notification-email";

// Deliver the email after the response is sent so it never adds latency to the
// business flow. `after` needs a request context; outside one (cron, scripts)
// fall back to a detached promise. Either way, failures are swallowed.
function deliverEmail(n: NotifyInput): void {
  try {
    after(() => emailNotification(n));
  } catch {
    void emailNotification(n).catch(() => {});
  }
}

// Area values match the nav areas in lib/permissions (lowercase), plus "system"
// for global/platform notifications that everyone sees.
export type NotifyInput = {
  area: string; // stock / buying / selling / accounts / manufacturing / dms / crm / system
  event: string; // machine key: LOW_STOCK, PO_PENDING_APPROVAL, BOM_SUBMITTED…
  title: string;
  message: string;
  severity?: "INFO" | "SUCCESS" | "WARNING" | "ACTION";
  entityType?: string;
  entityId?: string;
  href?: string;
  recipientRole?: string | null; // target a role; null = anyone who can see the area
  recipientUserId?: string | null; // target a specific user
};

// Fire-and-forget: a notification must never break the business flow it reports.
export async function notify(n: NotifyInput): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        area: n.area,
        event: n.event,
        title: n.title,
        message: n.message,
        severity: n.severity ?? "INFO",
        entityType: n.entityType ?? null,
        entityId: n.entityId ?? null,
        href: n.href ?? null,
        recipientRole: n.recipientRole ?? null,
        recipientUserId: n.recipientUserId ?? null,
      },
    });
    // Mirror it to email for the right people (approvals, action requests,
    // outcomes). Best-effort, non-blocking — see lib/services/notification-email.
    deliverEmail(n);
  } catch {
    // swallow — a notification failure must not fail the caller
  }
}

type Viewer = Pick<SessionUser, "id" | "role" | "n">;

// RBAC: a user sees a notification when it is addressed to them, to their role,
// is a system/global broadcast, or is an area-broadcast for an area they can
// access. Admin sees everything.
async function visibilityWhere(user: Viewer) {
  if (user.role === "ADMIN") return {};
  // A dealer login sees only what is addressed to that user, plus *genuine*
  // system-wide broadcasts (no specific recipient) — never area / role
  // broadcasts, nor another dealer's personally-addressed system notice.
  if (user.role === "DEALER")
    return {
      OR: [
        { recipientUserId: user.id },
        { AND: [{ area: "system" }, { recipientUserId: null }] },
      ],
    };
  // A CRM login below central (a Seeka sales manager, dealer-side CRM roles)
  // never gets the central CRM broadcasts — they carry every dealer's events.
  const me = await prisma.user.findUnique({ where: { id: user.id }, select: { crmRole: true } });
  const crmScoped = !!me?.crmRole && !["CENTRAL_ADMIN", "CRM_SUPPORT"].includes(me.crmRole);
  const areas = ((user.n ?? []) as string[]).filter((a) => !crmScoped || a !== "crm");
  return {
    OR: [
      { recipientUserId: user.id },
      { recipientRole: user.role, ...(crmScoped ? { area: { not: "crm" } } : {}) },
      { area: "system" },
      {
        AND: [
          { recipientRole: null },
          { recipientUserId: null },
          { area: { in: areas } },
        ],
      },
    ],
  };
}

export type NotificationRow = {
  id: string;
  area: string;
  event: string;
  title: string;
  message: string;
  severity: string;
  href: string | null;
  read: boolean;
  createdAt: string;
};

export async function listNotifications(
  user: Viewer,
  opts: { limit?: number; unreadOnly?: boolean } = {},
): Promise<NotificationRow[]> {
  const rows = await prisma.notification.findMany({
    where: {
      ...(await visibilityWhere(user)),
      ...(opts.unreadOnly ? { read: false } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: opts.limit ?? 50,
  });
  return rows.map((r) => ({
    id: r.id,
    area: r.area,
    event: r.event,
    title: r.title,
    message: r.message,
    severity: r.severity,
    href: r.href,
    read: r.read,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function unreadCount(user: Viewer): Promise<number> {
  return prisma.notification.count({
    where: { ...(await visibilityWhere(user)), read: false },
  });
}

// Mark some (ids) or all visible notifications read for this user.
export async function markRead(user: Viewer, ids?: string[]): Promise<void> {
  await prisma.notification.updateMany({
    where: {
      ...(await visibilityWhere(user)),
      read: false,
      ...(ids && ids.length ? { id: { in: ids } } : {}),
    },
    data: { read: true, readAt: new Date() },
  });
}
