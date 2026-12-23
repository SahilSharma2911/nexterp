import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { notify as platformNotify } from "@/lib/services/notifications";
import type { CrmScope } from "@/lib/crm-access";

// CRM notifications ride on the platform-wide Notification store (area=crm),
// so they also appear in the global header bell. Each one is addressed either
// to specific users (a dealer's logins, a salesperson) or broadcast to the
// central CRM team. Read state is per user (NotificationRead).

export type NotifyInput = {
  event: string;
  message: string;
  entityType?: string;
  entityId?: string;
  /** Deliver to every active login of this dealership. */
  dealerId?: string | null;
  /** Deliver to these users. */
  userIds?: string[];
  /** Also broadcast to the central CRM team. Default: true when no one else is addressed. */
  central?: boolean;
  severity?: "INFO" | "SUCCESS" | "WARNING" | "ACTION";
};

const HREF: Record<string, (id?: string) => string> = {
  Lead: (id) => (id ? `/crm/leads/${id}` : "/crm/leads"),
  Booking: (id) => (id ? `/crm/bookings/${id}` : "/crm/bookings"),
  FollowUp: () => "/crm/follow-ups",
  TestDrive: () => "/crm/test-drives",
  Quotation: () => "/crm/leads",
  Complaint: (id) => (id ? `/crm/complaints/${id}` : "/crm/complaints"),
};

function titleFor(event: string) {
  // Complaints are shown to users as support tickets.
  const t = event.replace(/^Complaint/, "SupportTicket").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
  return t || event;
}

export async function notify(n: NotifyInput): Promise<void> {
  try {
    const users = new Set(n.userIds ?? []);
    if (n.dealerId) {
      const ds = await prisma.user.findMany({
        where: { dealerId: n.dealerId, disabled: false },
        select: { id: true },
      });
      ds.forEach((u) => users.add(u.id));
    }
    const base = {
      area: "crm",
      event: n.event,
      title: titleFor(n.event),
      message: n.message,
      severity: n.severity,
      entityType: n.entityType,
      entityId: n.entityId,
      href: n.entityType ? HREF[n.entityType]?.(n.entityId) : undefined,
    };
    for (const id of users) await platformNotify({ ...base, recipientUserId: id });
    if (n.central ?? users.size === 0) await platformNotify({ ...base, recipientRole: null });
  } catch {
    // a notification must never break the business flow it reports
  }
}

function visibleWhere(s: CrmScope): Prisma.NotificationWhereInput {
  // Central team: CRM broadcasts plus anything addressed to them.
  if (s.level === "central")
    return {
      area: "crm",
      OR: [{ recipientUserId: null, recipientRole: null }, { recipientUserId: s.userId }],
    };
  return { area: "crm", recipientUserId: s.userId };
}

export async function listNotifications(s: CrmScope) {
  const rows = await prisma.notification.findMany({
    where: visibleWhere(s),
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const read = new Set(
    (
      await prisma.notificationRead.findMany({
        where: { userId: s.userId, notificationId: { in: rows.map((r) => r.id) } },
        select: { notificationId: true },
      })
    ).map((r) => r.notificationId),
  );
  return rows.map((r) => ({
    id: r.id,
    event: r.event,
    message: r.message,
    entityType: r.entityType,
    entityId: r.entityId,
    href: r.href,
    // A notification addressed to this user alone may also carry the global flag.
    read: read.has(r.id) || (r.recipientUserId === s.userId && r.read),
    createdAt: r.createdAt.toISOString(),
  }));
}

/** Mark everything this user can see as read — for this user only. */
export async function markAllRead(s: CrmScope) {
  const rows = await prisma.notification.findMany({
    where: visibleWhere(s),
    select: { id: true },
    take: 500,
  });
  if (!rows.length) return;
  await prisma.notificationRead.createMany({
    data: rows.map((r) => ({ notificationId: r.id, userId: s.userId })),
    skipDuplicates: true,
  });
}

// Mark a single notification read for this user (only if it's visible to them).
export async function markOneRead(s: CrmScope, id: string) {
  const n = await prisma.notification.findFirst({
    where: { AND: [{ id }, visibleWhere(s)] },
    select: { id: true },
  });
  if (!n) return;
  await prisma.notificationRead.createMany({
    data: [{ notificationId: id, userId: s.userId }],
    skipDuplicates: true,
  });
}

export async function unreadCount(s: CrmScope) {
  const rows = await prisma.notification.findMany({
    where: visibleWhere(s),
    select: { id: true },
    take: 500,
  });
  if (!rows.length) return 0;
  const read = await prisma.notificationRead.count({
    where: { userId: s.userId, notificationId: { in: rows.map((r) => r.id) } },
  });
  return rows.length - read;
}
