import { prisma } from "@/lib/prisma";
import { notify } from "@/lib/services/notifications";
import { APPROVER_ROLES, type Role } from "@/lib/permissions";

// Which roles may approve each document type. Mirrors the per-doc gates
// (BoM is super-admin-only; stock-trade is Director/Finance, admin always).
const APPROVER_ROLES_BY_DOC: Record<string, Role[]> = {
  Bom: ["ADMIN"],
  PurchaseOrder: ["ADMIN", "DIRECTOR", "ACCOUNTS"],
  SalesOrder: ["ADMIN", "DIRECTOR", "ACCOUNTS"],
  StockEntry: ["ADMIN", "DIRECTOR", "ACCOUNTS"],
};

export function approverRolesFor(docType: string): Role[] {
  return APPROVER_ROLES_BY_DOC[docType] ?? APPROVER_ROLES;
}

export type ApprovalRequestRow = {
  id: string;
  docType: string;
  docId: string;
  docLabel: string;
  title: string;
  area: string;
  href: string;
  requestedById: string | null;
  requestedByName: string | null;
  assigneeUserId: string | null;
  assigneeName: string | null;
  assigneeRole: string | null;
  status: string;
  note: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  createdAt: string;
};

type Viewer = { id: string; role: Role; name?: string | null };

// Eligible approvers for a doc type — for the "Send to" picker.
export async function listApproverUsers(docType?: string) {
  const roles = docType ? approverRolesFor(docType) : APPROVER_ROLES;
  const users = await prisma.user.findMany({
    where: { disabled: false, role: { in: roles as never[] } },
    select: { id: true, name: true, email: true, role: true },
    orderBy: { name: "asc" },
  });
  return users;
}

type CreateInput = {
  docType: string;
  docId: string;
  docLabel: string;
  title: string;
  area: string;
  href: string;
  requestedById?: string | null;
  requestedByName?: string | null;
  assigneeUserId?: string | null; // direct-to-person (null = shared queue)
};

// Raise (or re-open on resubmit) an approval request for a document.
export async function createApprovalRequest(input: CreateInput) {
  const roles = approverRolesFor(input.docType);
  const assigneeRole = roles[0] ?? null; // primary role for the shared queue
  const data = {
    docLabel: input.docLabel,
    title: input.title,
    area: input.area,
    href: input.href,
    requestedById: input.requestedById ?? null,
    requestedByName: input.requestedByName ?? null,
    assigneeUserId: input.assigneeUserId ?? null,
    assigneeRole,
    status: "PENDING" as const,
    note: null,
    decidedById: null,
    decidedByName: null,
    decidedAt: null,
  };
  await prisma.approvalRequest.upsert({
    where: { docType_docId: { docType: input.docType, docId: input.docId } },
    update: data,
    create: { docType: input.docType, docId: input.docId, ...data },
  });

  // Direct-to-person gets a personal notification; the shared queue relies on the
  // doc's existing area broadcast (so every eligible approver still sees it).
  if (input.assigneeUserId) {
    await notify({
      area: input.area,
      event: "APPROVAL_ASSIGNED",
      title: "Approval request assigned to you",
      message: `${input.requestedByName ?? "A colleague"} asked you to approve ${input.docLabel}`,
      severity: "ACTION",
      entityType: input.docType,
      entityId: input.docId,
      href: input.href,
      recipientUserId: input.assigneeUserId,
    });
  }
}

// Mirror a decision from the doc's own approve/reject onto its request.
export async function resolveApprovalRequest(args: {
  docType: string;
  docId: string;
  status: "APPROVED" | "REJECTED" | "CANCELLED";
  decidedById?: string | null;
  decidedByName?: string | null;
  note?: string | null;
}) {
  const existing = await prisma.approvalRequest.findUnique({
    where: { docType_docId: { docType: args.docType, docId: args.docId } },
  });
  if (!existing) return; // nothing was raised (e.g. legacy doc) — no-op
  await prisma.approvalRequest.update({
    where: { id: existing.id },
    data: {
      status: args.status,
      decidedById: args.decidedById ?? null,
      decidedByName: args.decidedByName ?? null,
      decidedAt: new Date(),
      note: args.note ?? existing.note,
    },
  });
  // Tell the requester the outcome.
  if (existing.requestedById && args.status !== "CANCELLED") {
    await notify({
      area: existing.area,
      event: `APPROVAL_${args.status}`,
      title: `Your request was ${args.status.toLowerCase()}`,
      message: `${existing.docLabel} was ${args.status.toLowerCase()}${
        args.decidedByName ? ` by ${args.decidedByName}` : ""
      }`,
      severity: args.status === "APPROVED" ? "SUCCESS" : "WARNING",
      entityType: existing.docType,
      entityId: existing.docId,
      href: existing.href,
      recipientUserId: existing.requestedById,
    });
  }
}

// Reassign a pending request to another approver.
export async function reassignApprovalRequest(
  id: string,
  assigneeUserId: string | null,
  by: Viewer,
) {
  const req = await prisma.approvalRequest.findUnique({ where: { id } });
  if (!req) throw new Error("Approval request not found");
  if (req.status !== "PENDING")
    throw new Error("Only a pending request can be reassigned");
  await prisma.approvalRequest.update({
    where: { id },
    data: { assigneeUserId },
  });
  if (assigneeUserId) {
    await notify({
      area: req.area,
      event: "APPROVAL_ASSIGNED",
      title: "Approval request assigned to you",
      message: `${by.name ?? "A colleague"} forwarded ${req.docLabel} to you`,
      severity: "ACTION",
      entityType: req.docType,
      entityId: req.docId,
      href: req.href,
      recipientUserId: assigneeUserId,
    });
  }
  return { ok: true };
}

async function withNames(
  rows: Awaited<ReturnType<typeof prisma.approvalRequest.findMany>>,
): Promise<ApprovalRequestRow[]> {
  const ids = Array.from(
    new Set(rows.map((r) => r.assigneeUserId).filter(Boolean) as string[]),
  );
  const users = ids.length
    ? await prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      })
    : [];
  const nameBy = new Map(users.map((u) => [u.id, u.name]));
  return rows.map((r) => ({
    id: r.id,
    docType: r.docType,
    docId: r.docId,
    docLabel: r.docLabel,
    title: r.title,
    area: r.area,
    href: r.href,
    requestedById: r.requestedById,
    requestedByName: r.requestedByName,
    assigneeUserId: r.assigneeUserId,
    assigneeName: r.assigneeUserId
      ? (nameBy.get(r.assigneeUserId) ?? null)
      : null,
    assigneeRole: r.assigneeRole,
    status: r.status,
    note: r.note,
    decidedByName: r.decidedByName,
    decidedAt: r.decidedAt ? r.decidedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  }));
}

// Pending requests this user can act on: directed to them, or in the shared
// queue for a doc their role may approve (admin sees every shared request).
export async function listWaitingOnMe(
  user: Viewer,
): Promise<ApprovalRequestRow[]> {
  const rows = await prisma.approvalRequest.findMany({
    where: {
      status: "PENDING",
      OR: [{ assigneeUserId: user.id }, { assigneeUserId: null }],
    },
    orderBy: { createdAt: "asc" },
  });
  const mine = rows.filter(
    (r) =>
      r.assigneeUserId === user.id ||
      user.role === "ADMIN" ||
      approverRolesFor(r.docType).includes(user.role),
  );
  return withNames(mine);
}

export async function countWaitingOnMe(user: Viewer): Promise<number> {
  return (await listWaitingOnMe(user)).length;
}

// Requests this user raised — with their current status / who holds them.
export async function listMyRequests(
  userId: string,
): Promise<ApprovalRequestRow[]> {
  const rows = await prisma.approvalRequest.findMany({
    where: { requestedById: userId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return withNames(rows);
}
