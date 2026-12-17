import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { dealerRecordWhere, followUpWhere, type CrmScope } from "@/lib/crm-access";
import { notify } from "@/lib/services/crm-notifications";
import { istTime, notifyCustomer } from "@/lib/services/crm-comms";

// Follow-up escalation, appointment reminders and the CRM calendar
// (PRD §13.4–13.5, §12.4). Runs lazily on follow-up reads and from the
// /api/cron/crm-sla scheduler endpoint.

/** Hours a follow-up may stay overdue before it escalates (env, default 24). */
export const ESCALATION_HOURS = Math.max(1, Number(process.env.CRM_FOLLOWUP_ESCALATION_HOURS) || 24);
const MANAGER_ROLES = ["DEALER_OWNER", "DEALER_MANAGER", "SALES_MANAGER"];

/**
 * Overdue follow-ups: remind the salesperson and escalate to the dealership's
 * managers (or the central team when the lead has no dealer). Each follow-up
 * escalates once; rescheduling it re-arms the escalation.
 */
export async function escalateOverdueFollowUps(): Promise<number> {
  const cutoff = new Date(Date.now() - ESCALATION_HOURS * 3600_000);
  const due = await prisma.followUp.findMany({
    where: { status: "PENDING", scheduledAt: { lt: cutoff }, escalatedAt: null },
    select: {
      id: true, scheduledAt: true, type: true,
      lead: { select: { id: true, name: true, dealerId: true, salespersonId: true } },
      customer: { select: { name: true } },
    },
    take: 100,
  });
  let n = 0;
  for (const f of due) {
    // Claim first so concurrent sweeps never double-notify.
    const claim = await prisma.followUp.updateMany({ where: { id: f.id, escalatedAt: null }, data: { escalatedAt: new Date() } });
    if (!claim.count) continue;
    n++;
    const msg = `${f.type ?? "Follow-up"} with ${f.customer.name} (${f.lead.name}) is overdue since ${istTime(f.scheduledAt)}`;
    if (f.lead.salespersonId)
      await notify({ event: "FollowUpOverdue", entityType: "Lead", entityId: f.lead.id, userIds: [f.lead.salespersonId], central: false, severity: "WARNING", message: msg });
    if (f.lead.dealerId) {
      const managers = await prisma.user.findMany({
        where: { dealerId: f.lead.dealerId, disabled: false, OR: [{ crmRole: null }, { crmRole: { in: MANAGER_ROLES } }] },
        select: { id: true },
      });
      await notify({
        event: "FollowUpEscalated", entityType: "Lead", entityId: f.lead.id, userIds: managers.map((m) => m.id),
        central: managers.length === 0, severity: "ACTION", message: `Escalated: ${msg}`,
      });
    } else {
      await notify({ event: "FollowUpEscalated", entityType: "Lead", entityId: f.lead.id, central: true, severity: "ACTION", message: `Escalated: ${msg}` });
    }
  }
  return n;
}

/** Customer reminder for test drives in the next 24 hours (once each). */
export async function sendTestDriveReminders(): Promise<number> {
  const now = new Date();
  const soon = new Date(now.getTime() + 24 * 3600_000);
  const tds = await prisma.testDrive.findMany({
    where: { scheduledAt: { gte: now, lte: soon }, status: { in: ["SCHEDULED", "CONFIRMED", "RESCHEDULED"] } },
    select: { id: true, customerId: true, leadId: true, model: true, scheduledAt: true, dealer: { select: { name: true } } },
    take: 200,
  });
  for (const t of tds)
    await notifyCustomer("TEST_DRIVE_REMINDER", {
      customerId: t.customerId, leadId: t.leadId,
      // Keyed by slot, so a rescheduled drive gets a fresh reminder.
      dedupeKey: `${t.id}:${t.scheduledAt.toISOString()}`,
      data: { model: t.model, when: istTime(t.scheduledAt), dealer: t.dealer?.name ?? "" },
    });
  return tds.length;
}

// ── Calendar ────────────────────────────────────────────────────────────────
export type CalendarEvent = {
  id: string;
  kind: "FOLLOW_UP" | "TEST_DRIVE";
  at: string;
  title: string;
  subtitle: string;
  status: string;
  overdue: boolean;
  href: string;
};

/** Follow-ups + test drives in a month (IST), inside the viewer's scope. */
export async function crmCalendar(s: CrmScope, month: string, opts: { mine?: boolean } = {}): Promise<CalendarEvent[]> {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new HttpError(422, "Use YYYY-MM for the month");
  const [y, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1) - 5.5 * 3600_000);
  const end = new Date(Date.UTC(y, m, 1) - 5.5 * 3600_000);
  const fuAnd: Prisma.FollowUpWhereInput[] = [followUpWhere(s) as Prisma.FollowUpWhereInput, { scheduledAt: { gte: start, lt: end } }, { status: { not: "CANCELLED" } }];
  const tdAnd: Prisma.TestDriveWhereInput[] = [dealerRecordWhere(s) as Prisma.TestDriveWhereInput, { scheduledAt: { gte: start, lt: end } }, { status: { not: "CANCELLED" } }];
  if (opts.mine) {
    fuAnd.push({ lead: { salespersonId: s.userId } });
    tdAnd.push({ lead: { salespersonId: s.userId } });
  }
  const [fus, tds] = await Promise.all([
    prisma.followUp.findMany({
      where: { AND: fuAnd }, take: 1000,
      select: { id: true, scheduledAt: true, type: true, status: true, leadId: true, customer: { select: { name: true } }, lead: { select: { dealer: { select: { name: true } } } } },
    }),
    prisma.testDrive.findMany({
      where: { AND: tdAnd }, take: 1000,
      select: { id: true, scheduledAt: true, model: true, status: true, leadId: true, vehicleRef: true, customer: { select: { name: true } }, dealer: { select: { name: true } } },
    }),
  ]);
  const now = new Date();
  return [
    ...fus.map((f) => ({
      id: f.id, kind: "FOLLOW_UP" as const, at: f.scheduledAt.toISOString(),
      title: `${f.type ?? "Follow-up"} · ${f.customer.name}`, subtitle: f.lead.dealer?.name ?? "",
      status: f.status, overdue: f.status === "PENDING" && f.scheduledAt < now, href: `/crm/leads/${f.leadId}`,
    })),
    ...tds.map((t) => ({
      id: t.id, kind: "TEST_DRIVE" as const, at: t.scheduledAt.toISOString(),
      title: `Test drive · ${t.customer.name}`, subtitle: [t.model, t.vehicleRef, t.dealer?.name].filter(Boolean).join(" · "),
      status: t.status, overdue: false, href: t.leadId ? `/crm/leads/${t.leadId}` : "/crm/test-drives",
    })),
  ].sort((a, b) => (a.at < b.at ? -1 : 1));
}
