import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { notify } from "@/lib/services/crm-notifications";
import { canApproveDiscount, type CrmScope } from "@/lib/crm-access";

// Inside a dealership a lead reaches a salesperson one of two ways, chosen per
// dealership (CRM Settings → Lead assignment):
//   MANUAL — the owner / manager picks someone on the lead;
//   AUTO   — as soon as the dealership has the lead (its own channel, a lead
//            its manager adds, or a routed lead it accepts) it goes to the
//            active sales executive with the fewest open leads; ties go to
//            whoever was handed a lead longest ago.
// A manual pick always wins, and every hand-over is recorded.

export type AssignMode = "MANUAL" | "AUTO";
export const ASSIGN_MODES: AssignMode[] = ["MANUAL", "AUTO"];

/** Lead statuses that no longer need a salesperson's time. */
const CLOSED = ["CONVERTED", "LOST"] as const;

/** Record one hand-over (manual or automatic) in the lead's history. */
export async function logSalesAssignment(v: {
  leadId: string; userId: string | null; userName: string | null; mode: AssignMode; reason?: string | null; by: string;
}) {
  await prisma.leadSalesAssignment.create({
    data: { leadId: v.leadId, userId: v.userId, userName: v.userName, mode: v.mode, reason: v.reason ?? null, by: v.by },
  });
}

/**
 * Hand an accepted, unowned lead to the least-loaded salesperson when its
 * dealership runs on AUTO. Safe to call from anywhere: it does nothing when the
 * dealership is MANUAL, the lead isn't accepted, is closed, or already has
 * someone. Returns the salesperson's name, or null.
 */
export async function autoAssignSalesperson(leadId: string): Promise<string | null> {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    select: {
      name: true, dealerId: true, salespersonId: true, status: true, acceptanceStatus: true,
      dealer: { select: { leadAssignMode: true, disabled: true } },
    },
  });
  if (!lead?.dealerId || !lead.dealer || lead.dealer.disabled) return null;
  if (lead.dealer.leadAssignMode !== "AUTO") return null;
  if (lead.salespersonId || lead.acceptanceStatus !== "ACCEPTED") return null;
  if ((CLOSED as readonly string[]).includes(lead.status)) return null;

  const pick = await leastLoadedSalesperson(lead.dealerId);
  if (!pick) {
    // Nobody to give it to — tell the owner / managers, who can fix that.
    const managers = await prisma.user.findMany({
      where: { dealerId: lead.dealerId, disabled: false, crmRole: { in: ["DEALER_OWNER", "DEALER_MANAGER"] } },
      select: { id: true },
    });
    await notify({
      event: "LeadNeedsSalesperson", entityType: "Lead", entityId: leadId,
      ...(managers.length ? { userIds: managers.map((m) => m.id), central: false } : { dealerId: lead.dealerId, central: false }),
      severity: "ACTION",
      message: `${lead.name} couldn't be auto-assigned — the dealership has no active sales executive. Assign it by hand.`,
    });
    return null;
  }

  // Conditional write: if two hand-overs race, only the first lands.
  const won = await prisma.lead.updateMany({
    where: { id: leadId, salespersonId: null },
    data: { salespersonId: pick.id, salesperson: pick.name },
  });
  if (!won.count) return null;

  const reason = `Fewest open leads (${pick.open})`;
  await logSalesAssignment({ leadId, userId: pick.id, userName: pick.name, mode: "AUTO", reason, by: "System" });
  await recordAudit(prisma, {
    entity: "Lead", entityId: leadId, entityLabel: lead.name, action: "SALESPERSON_SET",
    actor: "System", reason, detail: { salesperson: pick.name, mode: "AUTO" },
  });
  await notify({
    event: "LeadAssignedToYou", entityType: "Lead", entityId: leadId, userIds: [pick.id], central: false,
    message: `${lead.name} is now yours (auto-assigned)`,
  });
  return pick.name;
}

/** Active sales executives of a dealership, ranked: fewest open leads, then longest since their last lead. */
export async function salesLoad(dealerId: string) {
  const people = await prisma.user.findMany({
    where: { dealerId, disabled: false, crmRole: "SALES_EXECUTIVE" },
    select: { id: true, name: true },
  });
  if (!people.length) return [];
  const ids = people.map((p) => p.id);
  const [open, last] = await Promise.all([
    prisma.lead.groupBy({
      by: ["salespersonId"], _count: true,
      where: { salespersonId: { in: ids }, status: { notIn: [...CLOSED] } },
    }),
    prisma.leadSalesAssignment.groupBy({ by: ["userId"], _max: { at: true }, where: { userId: { in: ids } } }),
  ]);
  const openBy = new Map(open.map((r) => [r.salespersonId, r._count]));
  const lastBy = new Map(last.map((r) => [r.userId, r._max.at?.getTime() ?? 0]));
  return people
    .map((p) => ({ ...p, open: openBy.get(p.id) ?? 0, lastAt: lastBy.get(p.id) ?? 0 }))
    .sort((a, b) => a.open - b.open || a.lastAt - b.lastAt || a.name.localeCompare(b.name));
}

async function leastLoadedSalesperson(dealerId: string) {
  return (await salesLoad(dealerId))[0] ?? null;
}

// ── Settings (CRM Settings → Lead assignment) ────────────────────────────────
/** The dealership this user may set the mode for: their own; central picks any. */
function settingsDealer(s: CrmScope, dealerId: string | null) {
  if (s.level === "central") {
    if (!dealerId) throw new HttpError(422, "Pick a dealership.");
    return dealerId;
  }
  if (s.level !== "dealer" || !canApproveDiscount(s) || !s.dealerId)
    throw new HttpError(403, "Only the dealer owner / manager or the central team can change this.");
  if (dealerId && dealerId !== s.dealerId) throw new HttpError(403, "Not your dealership.");
  return s.dealerId;
}

export async function getAssignSettings(s: CrmScope, dealerId: string | null) {
  const id = settingsDealer(s, dealerId);
  const d = await prisma.dealer.findUnique({ where: { id }, select: { id: true, name: true, leadAssignMode: true } });
  if (!d) throw new HttpError(404, "Dealership not found");
  const load = await salesLoad(id);
  const unassigned = await prisma.lead.count({
    where: { dealerId: id, salespersonId: null, acceptanceStatus: "ACCEPTED", status: { notIn: [...CLOSED] } },
  });
  return {
    dealerId: d.id, dealer: d.name, mode: d.leadAssignMode as AssignMode, unassigned,
    team: load.map((p) => ({ id: p.id, name: p.name, open: p.open })),
  };
}

export async function setAssignSettings(
  s: CrmScope,
  dealerId: string | null,
  v: { mode: AssignMode; assignWaiting?: boolean },
) {
  const id = settingsDealer(s, dealerId);
  if (!ASSIGN_MODES.includes(v.mode)) throw new HttpError(422, "Pick Manual or Automatic.");
  const before = await prisma.dealer.findUnique({ where: { id }, select: { name: true, leadAssignMode: true } });
  if (!before) throw new HttpError(404, "Dealership not found");
  await prisma.dealer.update({ where: { id }, data: { leadAssignMode: v.mode } });
  if (before.leadAssignMode !== v.mode)
    await recordAudit(prisma, {
      entity: "Dealer", entityId: id, entityLabel: before.name, action: "LEAD_ASSIGN_MODE",
      actor: s.userName, detail: { from: before.leadAssignMode, to: v.mode },
    });
  // Optionally hand out the leads already waiting without a salesperson, oldest first.
  let assigned = 0;
  if (v.mode === "AUTO" && v.assignWaiting) {
    const waiting = await prisma.lead.findMany({
      where: { dealerId: id, salespersonId: null, acceptanceStatus: "ACCEPTED", status: { notIn: [...CLOSED] } },
      orderBy: { createdAt: "asc" }, take: 500, select: { id: true },
    });
    for (const l of waiting) if (await autoAssignSalesperson(l.id)) assigned++;
  }
  return { ...(await getAssignSettings(s, id)), assigned };
}
