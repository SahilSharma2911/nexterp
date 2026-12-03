import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

// Transactional outbox (PRD §16.4/§16.5). emitEvent() MUST be called with the
// same `tx` as the business change, so the event and the change commit (or roll
// back) together — the reliability guarantee a plain post-commit publish lacks.

export type OutboxEvent = {
  id: string;
  eventType: string;
  payload: unknown;
  status: string;
  attempts: number;
  error: string | null;
  byUser: string | null;
  createdAt: string;
  processedAt: string | null;
};

export async function emitEvent(
  tx: Prisma.TransactionClient,
  eventType: string,
  payload: Record<string, unknown>,
  by?: string | null,
) {
  await tx.outbox.create({
    data: {
      eventType,
      payload: payload as Prisma.InputJsonValue,
      byUser: by ?? null,
    },
  });
}

export async function listOutbox(
  filters: { status?: string; eventType?: string } = {},
  limit = 100,
): Promise<OutboxEvent[]> {
  const where: Prisma.OutboxWhereInput = {};
  if (filters.status && filters.status !== "all")
    where.status = filters.status as Prisma.OutboxWhereInput["status"];
  if (filters.eventType) where.eventType = filters.eventType;
  const rows = await prisma.outbox.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return rows.map((r) => ({
    id: r.id,
    eventType: r.eventType,
    payload: r.payload,
    status: r.status,
    attempts: r.attempts,
    error: r.error,
    byUser: r.byUser,
    createdAt: r.createdAt.toISOString(),
    processedAt: r.processedAt ? r.processedAt.toISOString() : null,
  }));
}

export async function outboxStats() {
  const grouped = await prisma.outbox.groupBy({
    by: ["status"],
    _count: true,
  });
  const stat = (s: string) => grouped.find((g) => g.status === s)?._count ?? 0;
  return {
    pending: stat("PENDING"),
    processed: stat("PROCESSED"),
    failed: stat("FAILED"),
    total: grouped.reduce((a, g) => a + g._count, 0),
  };
}

// Minimal dispatcher: claims PENDING events and marks them PROCESSED. Real
// downstream delivery (webhook / queue / consumer) plugs in where noted.
export async function dispatchOutbox(limit = 200) {
  const pending = await prisma.outbox.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true },
  });
  if (!pending.length) return { dispatched: 0 };
  // TODO: deliver to downstream consumers here; on failure mark FAILED + error.
  await prisma.outbox.updateMany({
    where: { id: { in: pending.map((p) => p.id) } },
    data: {
      status: "PROCESSED",
      processedAt: new Date(),
      attempts: { increment: 1 },
    },
  });
  return { dispatched: pending.length };
}
