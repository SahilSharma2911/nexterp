import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

// Unified governance audit trail. recordAudit() is called from the maker-checker
// transitions (approve / reject / suspend / reactivate / cancel). It accepts a
// transaction client so the audit row commits atomically with the state change
// it describes — pass `tx` inside a $transaction, or `prisma` for a plain update.

type Client = Prisma.TransactionClient | typeof prisma;

export type AuditAction =
  | "SUBMITTED"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED"
  | "REACTIVATED"
  | "CANCELLED";

export type AuditEntity =
  | "Supplier"
  | "Customer"
  | "PurchaseOrder"
  | "SalesOrder"
  | "Bom"
  | "SubsidyClaim"
  | "WarrantyClaim"
  | "JobCard";

export async function recordAudit(
  client: Client,
  input: {
    entity: AuditEntity | string;
    entityId: string;
    entityLabel?: string | null;
    action: AuditAction | string;
    actor?: string | null;
    reason?: string | null;
    detail?: Prisma.InputJsonValue;
  },
) {
  await client.auditLog.create({
    data: {
      entity: input.entity,
      entityId: input.entityId,
      entityLabel: input.entityLabel ?? null,
      action: input.action,
      actor: input.actor ?? null,
      reason: input.reason?.trim() || null,
      detail: input.detail,
    },
  });
}

export type AuditLogRow = {
  id: string;
  entity: string;
  entityId: string;
  entityLabel: string | null;
  action: string;
  actor: string | null;
  reason: string | null;
  createdAt: string;
};

export async function listAuditLog(filter?: {
  entity?: string;
  entityId?: string;
  action?: string;
  limit?: number;
}): Promise<AuditLogRow[]> {
  const rows = await prisma.auditLog.findMany({
    where: {
      entity: filter?.entity,
      entityId: filter?.entityId,
      action: filter?.action,
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(filter?.limit ?? 200, 500),
  });
  return rows.map((r) => ({
    id: r.id,
    entity: r.entity,
    entityId: r.entityId,
    entityLabel: r.entityLabel,
    action: r.action,
    actor: r.actor,
    reason: r.reason,
    createdAt: r.createdAt.toISOString(),
  }));
}
