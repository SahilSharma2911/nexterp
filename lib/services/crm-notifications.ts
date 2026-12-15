import { prisma } from "@/lib/prisma";
import { notify as platformNotify } from "@/lib/services/notifications";

// CRM notifications now ride on the platform-wide Notification store (area=crm),
// so they also appear in the global header bell. The CRM page keeps the same
// shape by reading that store filtered to CRM.

export type NotifyInput = {
  event: string;
  message: string;
  entityType?: string;
  entityId?: string;
  recipient?: string | null;
};

const HREF: Record<string, string> = {
  Lead: "/crm/leads",
  Booking: "/crm/bookings",
  FollowUp: "/crm/follow-ups",
  TestDrive: "/crm/test-drives",
  Quotation: "/crm/customers",
};

function titleFor(event: string) {
  const t = event.replace(/([a-z])([A-Z])/g, "$1 $2").trim();
  return t || event;
}

export async function notify(n: NotifyInput): Promise<void> {
  await platformNotify({
    area: "crm",
    event: n.event,
    title: titleFor(n.event),
    message: n.message,
    entityType: n.entityType,
    entityId: n.entityId,
    href: n.entityType ? HREF[n.entityType] : undefined,
    recipientRole: n.recipient ?? null,
  });
}

export async function listNotifications() {
  const rows = await prisma.notification.findMany({
    where: { area: "crm" },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.map((r) => ({
    id: r.id,
    event: r.event,
    message: r.message,
    entityType: r.entityType,
    entityId: r.entityId,
    read: r.read,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function markAllRead() {
  await prisma.notification.updateMany({
    where: { area: "crm", read: false },
    data: { read: true, readAt: new Date() },
  });
}

export async function unreadCount() {
  return prisma.notification.count({ where: { area: "crm", read: false } });
}
