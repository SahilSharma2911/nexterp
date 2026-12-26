import { prisma } from "@/lib/prisma";
import { notify } from "@/lib/services/notifications";
import { APPROVER_ROLES, DOC_AREA, type ApprovalDoc, type Role } from "@/lib/permissions";
import { approverRolesForArea } from "@/lib/services/rbac";

// Which roles may approve each document type. Mirrors the per-doc gates
// (BoM is Super Admin or Director; stock-trade is Director/Finance, admin always).
const APPROVER_ROLES_BY_DOC: Record<string, Role[]> = {
  Bom: ["ADMIN", "DIRECTOR"],
  PurchaseOrder: ["ADMIN", "DIRECTOR", "ACCOUNTS"],
  SalesOrder: ["ADMIN", "DIRECTOR", "ACCOUNTS"],
  StockEntry: ["ADMIN", "DIRECTOR", "ACCOUNTS"],
};

export function approverRolesFor(docType: string): Role[] {
  return APPROVER_ROLES_BY_DOC[docType] ?? APPROVER_ROLES;
}

// Map a document type (PascalCase docType, or the lower ApprovalDoc key) to its
// gating area, so approver lookups follow the same areas as the Role Access
// matrix. Unknown docs fall back to stock.
export function areaForDoc(docType: string): string {
  const key = (docType.charAt(0).toLowerCase() + docType.slice(1)) as ApprovalDoc;
  return DOC_AREA[key] ?? DOC_AREA[docType as ApprovalDoc] ?? "stock";
}

// ACTION requests: "please create/do X for me". Each type maps to the team that
// owns it + a quick link to the create-form the assignee uses to fulfil it.
export const ACTION_REQUEST_TYPES: Record<
  string,
  { label: string; area: string; role: Role | null; createHref: string | null }
> = {
  CREATE_BOM: {
    label: "Create a BoM",
    area: "manufacturing",
    role: "PRODUCTION",
    createHref: "/manufacturing/bom/new",
  },
  RAISE_PURCHASE_ORDER: {
    label: "Raise a Purchase Order",
    area: "buying",
    role: "RND", // R&D raises purchases (MoM); no separate Buying role in use
    createHref: "/buying/purchase-order/new",
  },
  RAISE_STOCK_ENTRY: {
    label: "Raise a Stock Entry",
    area: "stock",
    role: "STORE",
    createHref: "/stock/stock-entry/new",
  },
  OTHER: { label: "Other request", area: "system", role: null, createHref: null },
};

// Teams a request can be sent to (the shared-queue option in "Send to") — the
// real, assignable roles only (external DEALER / read-only VIEWER excluded).
export const REQUEST_TEAMS: { role: Role; label: string }[] = [
  { role: "PRODUCTION", label: "Production" },
  { role: "STORE", label: "Store / Inventory" },
  { role: "RND", label: "R&D" },
  { role: "SELLING", label: "Sales" },
  { role: "ACCOUNTS", label: "Finance / Accounts" },
  { role: "CRM", label: "CRM" },
  { role: "DIRECTOR", label: "Director" },
  { role: "ADMIN", label: "Super Admin" },
];

export type ApprovalRequestRow = {
  id: string;
  kind: string;
  docType: string | null;
  docId: string | null;
  docLabel: string | null;
  title: string;
  area: string;
  href: string | null;
  requestType: string | null;
  subject: string | null;
  details: string | null;
  refItemId: string | null;
  draft: unknown;
  resultDocType: string | null;
  resultDocId: string | null;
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

// Eligible approvers for a doc type — for the "Send to" picker. Dynamic: pulls
// the roles that have Approve rights for the doc's area from the Role Access
// matrix, so changing the matrix changes who shows up here.
export async function listApproverUsers(docType?: string) {
  const roles = docType
    ? await approverRolesForArea(areaForDoc(docType) as never)
    : APPROVER_ROLES;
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
      entityType: existing.docType ?? undefined,
      entityId: existing.docId ?? undefined,
      href: existing.href ?? undefined,
      recipientUserId: existing.requestedById,
    });
  }
}

// Reassign an open request to another person or team (shared queue).
export async function reassignApprovalRequest(
  id: string,
  target: { assigneeUserId?: string | null; assigneeRole?: string | null },
  by: Viewer,
) {
  const req = await prisma.approvalRequest.findUnique({ where: { id } });
  if (!req) throw new Error("Request not found");
  if (req.status === "APPROVED" || req.status === "REJECTED")
    throw new Error("A closed request can't be reassigned");
  const assigneeUserId = target.assigneeUserId ?? null;
  // A role target routes to that team's shared queue; a person target is direct.
  const assigneeRole = assigneeUserId ? null : (target.assigneeRole ?? req.assigneeRole);
  await prisma.approvalRequest.update({
    where: { id },
    data: { assigneeUserId, assigneeRole },
  });
  const label = req.docLabel ?? req.subject ?? "a request";
  if (assigneeUserId) {
    await notify({
      area: req.area,
      event: req.kind === "ACTION" ? "ACTION_REQUEST" : "APPROVAL_ASSIGNED",
      title: "Request assigned to you",
      message: `${by.name ?? "A colleague"} forwarded ${label} to you`,
      severity: "ACTION",
      entityType: req.docType ?? "ActionRequest",
      entityId: req.docId ?? req.id,
      href: req.href ?? "/approvals",
      recipientUserId: assigneeUserId,
    });
  } else if (assigneeRole) {
    await notify({
      area: req.area,
      event: req.kind === "ACTION" ? "ACTION_REQUEST" : "APPROVAL_ASSIGNED",
      title: `Request for the ${assigneeRole} team`,
      message: `${by.name ?? "A colleague"} forwarded ${label}`,
      severity: "ACTION",
      entityType: req.docType ?? "ActionRequest",
      entityId: req.docId ?? req.id,
      href: req.href ?? "/approvals",
      recipientRole: assigneeRole,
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
    kind: r.kind,
    docType: r.docType,
    docId: r.docId,
    docLabel: r.docLabel,
    title: r.title,
    area: r.area,
    href: r.href,
    requestType: r.requestType,
    subject: r.subject,
    details: r.details,
    refItemId: r.refItemId,
    draft: r.draft,
    resultDocType: r.resultDocType,
    resultDocId: r.resultDocId,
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
      status: { in: ["PENDING", "IN_PROGRESS"] },
      OR: [{ assigneeUserId: user.id }, { assigneeUserId: null }],
    },
    orderBy: { createdAt: "asc" },
  });
  const mine = rows.filter((r) => {
    if (user.role === "ADMIN") return true; // super-user sees every open item
    if (r.assigneeUserId) return r.assigneeUserId === user.id; // directed to me
    // shared queue: ACTION → my team role; APPROVAL → a role that may approve it
    if (r.kind === "ACTION") return r.assigneeRole === user.role;
    return approverRolesFor(r.docType ?? "").includes(user.role);
  });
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

// Requests this user decided — their own record of what they approved/fulfilled
// or rejected/declined (with the reason).
export async function listHandledByMe(
  userId: string,
): Promise<ApprovalRequestRow[]> {
  const rows = await prisma.approvalRequest.findMany({
    where: { decidedById: userId, status: { in: ["APPROVED", "REJECTED"] } },
    orderBy: { decidedAt: "desc" },
    take: 100,
  });
  return withNames(rows);
}

// Single request (with its optional draft) — used by a create-form to pre-fill.
export async function getApprovalRequest(
  id: string,
): Promise<ApprovalRequestRow | null> {
  const row = await prisma.approvalRequest.findUnique({ where: { id } });
  if (!row) return null;
  return (await withNames([row]))[0] ?? null;
}

// ---- ACTION requests ("please create/do X for me") ----

// Everyone who can be a request recipient — for the "Send to a person" picker.
export async function listTeamUsers() {
  return prisma.user.findMany({
    where: { disabled: false, role: { notIn: ["DEALER", "VIEWER"] as never[] } },
    select: { id: true, name: true, email: true, role: true },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
}

type CreateActionInput = {
  requestType: string;
  subject: string;
  forTitle: string;
  details?: string | null;
  refItemId?: string | null; // the product/item this is about (pre-fills the create form)
  draft?: unknown; // optional pre-filled doc draft (BoM qty/remarks/components)
  // Exactly one of these targets it: a person, or a team role (shared queue).
  assigneeUserId?: string | null;
  assigneeRole?: string | null;
  requestedById?: string | null;
  requestedByName?: string | null;
};

export async function createActionRequest(input: CreateActionInput) {
  const cfg = ACTION_REQUEST_TYPES[input.requestType] ?? ACTION_REQUEST_TYPES.OTHER;
  // Fall back to the type's default team when no explicit target is given.
  const role = input.assigneeUserId
    ? null
    : (input.assigneeRole ?? cfg.role ?? null);
  const row = await prisma.approvalRequest.create({
    data: {
      kind: "ACTION",
      title: input.forTitle,
      area: cfg.area,
      requestType: input.requestType,
      subject: input.subject,
      details: input.details ?? null,
      refItemId: input.refItemId ?? null,
      ...(input.draft ? { draft: input.draft as never } : {}),
      requestedById: input.requestedById ?? null,
      requestedByName: input.requestedByName ?? null,
      assigneeUserId: input.assigneeUserId ?? null,
      assigneeRole: role,
      status: "PENDING",
    },
  });
  const msg = `${input.requestedByName ?? "A colleague"}: ${input.subject}`;
  if (input.assigneeUserId) {
    await notify({
      area: cfg.area,
      event: "ACTION_REQUEST",
      title: "New request for you",
      message: msg,
      severity: "ACTION",
      entityType: "ActionRequest",
      entityId: row.id,
      href: "/approvals",
      recipientUserId: input.assigneeUserId,
    });
  } else if (role) {
    await notify({
      area: cfg.area,
      event: "ACTION_REQUEST",
      title: `New request for the ${role} team`,
      message: msg,
      severity: "ACTION",
      entityType: "ActionRequest",
      entityId: row.id,
      href: "/approvals",
      recipientRole: role,
    });
  }
  return { id: row.id };
}

// The assignee works an action request: fulfil it (optionally linking the
// document they created) or decline it.
export async function actOnActionRequest(
  id: string,
  action: "fulfil" | "decline",
  by: Viewer,
  opts?: { note?: string | null; resultDocType?: string; resultDocId?: string },
) {
  const req = await prisma.approvalRequest.findUnique({ where: { id } });
  if (!req) throw new Error("Request not found");
  if (req.kind !== "ACTION") throw new Error("Not an action request");

  const status = action === "fulfil" ? "APPROVED" : "REJECTED";
  // Atomic claim: only act while still open, so two people can't both close it
  // (e.g. two teammates each creating a doc for the same request).
  const claimed = await prisma.approvalRequest.updateMany({
    where: { id, status: { in: ["PENDING", "IN_PROGRESS"] } },
    data: {
      status,
      decidedById: by.id,
      decidedByName: by.name ?? null,
      decidedAt: new Date(),
      note: opts?.note ?? req.note,
      ...(action === "fulfil"
        ? {
            resultDocType: opts?.resultDocType ?? null,
            resultDocId: opts?.resultDocId ?? null,
            href: opts?.resultDocId
              ? hrefForDoc(opts.resultDocType, opts.resultDocId)
              : req.href,
          }
        : {}),
    },
  });
  if (claimed.count === 0) throw new Error("This request is already closed");
  // Keep the requester informed.
  if (req.requestedById) {
    const label = action === "fulfil" ? "fulfilled" : "declined";
    await notify({
      area: req.area,
      event: `ACTION_REQUEST_${status}`,
      title: `Your request was ${label}`,
      message: `${req.subject ?? "Request"} — ${label}${by.name ? ` by ${by.name}` : ""}`,
      severity: action === "decline" ? "WARNING" : "SUCCESS",
      entityType: "ActionRequest",
      entityId: req.id,
      href: "/approvals",
      recipientUserId: req.requestedById,
    });
  }
  return { ok: true };
}

function hrefForDoc(docType?: string, id?: string): string | null {
  if (!docType || !id) return null;
  switch (docType) {
    case "Bom":
      return `/manufacturing/bom/${id}`;
    case "PurchaseOrder":
      return `/buying/purchase-order/${id}`;
    case "SalesOrder":
      return `/selling/sales-order/${id}`;
    case "StockEntry":
      return `/stock/stock-entry/${id}`;
    default:
      return null;
  }
}
