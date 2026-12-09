import { prisma } from "@/lib/prisma";

export type NotifyInput = {
  event: string;
  message: string;
  entityType?: string;
  entityId?: string;
  recipient?: string | null;
};

// Fire-and-forget: a notification must never break the business flow.
export async function notify(n: NotifyInput): Promise<void> {
  try {
    await prisma.crmNotification.create({
      data: {
        event: n.event,
        message: n.message,
        entityType: n.entityType ?? null,
        entityId: n.entityId ?? null,
        recipient: n.recipient ?? null,
      },
    });
  } catch {
    // swallow — logging failure shouldn't fail the caller
  }
}

export async function listNotifications() {
  const rows = await prisma.crmNotification.findMany({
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
  await prisma.crmNotification.updateMany({ where: { read: false }, data: { read: true } });
}

export async function unreadCount() {
  return prisma.crmNotification.count({ where: { read: false } });
}
