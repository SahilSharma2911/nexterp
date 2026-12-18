import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { getSession } from "@/lib/auth";
import { getCrmScope, requireCentral } from "@/lib/crm-scope";
import { rerouteDealerLeads } from "@/lib/services/crm-leads";
import { DEALER_FLOW, dealerTransitionError, type DealerStatus } from "@/lib/dealer-lifecycle";

// Dealer onboarding & lifecycle (PRD §4.2) with documents. Only ACTIVE dealers
// are enabled — they receive leads and their portal logins work.

async function actor() {
  const s = await getCrmScope();
  requireCentral(s);
  const session = await getSession();
  const isAdmin = session?.role === "ADMIN" || s.crmRole === "CENTRAL_ADMIN";
  return { name: s.userName, isAdmin };
}

export async function dealerLifecycle(dealerId: string) {
  const d = await prisma.dealer.findUnique({
    where: { id: dealerId },
    select: {
      lifecycleStatus: true,
      statusEvents: { orderBy: { at: "desc" } },
      documents: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!d) throw new HttpError(404, "Dealer not found");
  const me = await actor().catch(() => null);
  return {
    status: d.lifecycleStatus as DealerStatus,
    next: DEALER_FLOW[d.lifecycleStatus as DealerStatus] ?? [],
    canManage: !!me,
    isAdmin: !!me?.isAdmin,
    events: d.statusEvents.map((e) => ({ id: e.id, from: e.fromStatus, to: e.toStatus, reason: e.reason, by: e.by, at: e.at.toISOString() })),
    documents: d.documents.map((x) => ({ id: x.id, type: x.type, name: x.name, url: x.url, uploadedBy: x.uploadedBy, createdAt: x.createdAt.toISOString() })),
  };
}

export async function changeDealerStatus(dealerId: string, to: string, reason?: string | null) {
  const me = await actor();
  const d = await prisma.dealer.findUnique({
    where: { id: dealerId },
    select: { name: true, lifecycleStatus: true, documents: { select: { type: true } } },
  });
  if (!d) throw new HttpError(404, "Dealer not found");
  const err = dealerTransitionError(d.lifecycleStatus, to, {
    isAdmin: me.isAdmin, reason, docTypes: d.documents.map((x) => x.type),
  });
  if (err) throw new HttpError(422, err);

  // Claim on the current status so two people can't move it at once.
  const claim = await prisma.dealer.updateMany({
    where: { id: dealerId, lifecycleStatus: d.lifecycleStatus },
    data: { lifecycleStatus: to, disabled: to !== "ACTIVE" },
  });
  if (!claim.count) throw new HttpError(409, "The dealer's status just changed — refresh and try again.");
  await prisma.dealerStatusEvent.create({
    data: { dealerId, fromStatus: d.lifecycleStatus, toStatus: to, reason: reason?.trim() || null, by: me.name },
  });
  await recordAudit(prisma, {
    entity: "Dealer", entityId: dealerId, entityLabel: d.name, action: to, actor: me.name, reason,
    detail: { from: d.lifecycleStatus },
  });
  // A dealer leaving ACTIVE stops receiving leads: anything still waiting for
  // its acceptance goes to the next eligible dealer.
  if (d.lifecycleStatus === "ACTIVE" && to !== "ACTIVE")
    await rerouteDealerLeads(dealerId, `Dealer ${to.toLowerCase()}`);
}

export async function addDealerDocument(dealerId: string, v: { type: string; name: string; url: string }) {
  const me = await actor();
  if (!(await prisma.dealer.findUnique({ where: { id: dealerId }, select: { id: true } })))
    throw new HttpError(404, "Dealer not found");
  await prisma.dealerDocument.create({
    data: { dealerId, type: v.type, name: v.name.trim() || v.type, url: v.url, uploadedBy: me.name },
  });
}

export async function removeDealerDocument(dealerId: string, docId: string) {
  await actor();
  await prisma.dealerDocument.deleteMany({ where: { id: docId, dealerId } });
}

/** New dealers start in SUBMITTED — inactive until approved and activated. */
export async function recordDealerCreated(dealerId: string, by: string | null) {
  await prisma.dealerStatusEvent.create({
    data: { dealerId, fromStatus: null, toStatus: "SUBMITTED", reason: "Dealer created", by },
  });
}
