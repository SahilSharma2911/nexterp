import type { Prisma, ActivityType, TestDriveStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACTIVITY_LABELS, TD_STATUS_LABELS } from "@/modules/crm/engagement/schema";
import type {
  ActivityRow, FollowUpRow, TestDriveRow, LeadEngagement, Customer360,
} from "@/modules/crm/engagement/schema";

const now = () => new Date();

// ── Activities ──────────────────────────────────────────────────────────────
export async function addActivity(v: {
  customerId: string; leadId?: string | null; type: string; summary: string; outcome?: string | null;
}) {
  return prisma.crmActivity.create({
    data: {
      customerId: v.customerId,
      leadId: v.leadId || null,
      type: v.type as ActivityType,
      summary: v.summary.trim(),
      outcome: v.outcome?.trim() || null,
    },
  });
}

// ── Follow-ups ──────────────────────────────────────────────────────────────
function fuRow(f: Prisma.FollowUpGetPayload<{ include: { lead: { select: { name: true } }; customer: { select: { name: true } } } }>): FollowUpRow {
  return {
    id: f.id, leadId: f.leadId, leadName: f.lead.name, customer: f.customer.name,
    type: f.type, scheduledAt: f.scheduledAt.toISOString(), status: f.status,
    priority: f.priority, description: f.description,
    overdue: f.status === "PENDING" && f.scheduledAt < now(),
  };
}

export async function createFollowUp(v: {
  leadId: string; customerId: string; type?: string | null; scheduledAt: string; priority?: string | null; description?: string | null;
}) {
  return prisma.followUp.create({
    data: {
      leadId: v.leadId, customerId: v.customerId, type: v.type?.trim() || null,
      scheduledAt: new Date(v.scheduledAt), priority: v.priority || "NORMAL",
      description: v.description?.trim() || null,
    },
  });
}

export async function completeFollowUp(id: string) {
  await prisma.followUp.update({ where: { id }, data: { status: "COMPLETED", completedAt: now() } });
}

export async function listFollowUps(filter: { scope?: string } = {}): Promise<FollowUpRow[]> {
  const where: Prisma.FollowUpWhereInput = {};
  if (filter.scope === "pending") where.status = "PENDING";
  else if (filter.scope === "overdue") { where.status = "PENDING"; where.scheduledAt = { lt: now() }; }
  else if (filter.scope === "today") {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(); end.setHours(23, 59, 59, 999);
    where.status = "PENDING"; where.scheduledAt = { gte: start, lte: end };
  }
  const rows = await prisma.followUp.findMany({
    where, orderBy: { scheduledAt: "asc" }, take: 200,
    include: { lead: { select: { name: true } }, customer: { select: { name: true } } },
  });
  return rows.map(fuRow);
}

// ── Test drives ─────────────────────────────────────────────────────────────
function tdRow(t: Prisma.TestDriveGetPayload<{ include: { customer: { select: { name: true } }; dealer: { select: { name: true } } } }>): TestDriveRow {
  return {
    id: t.id, name: t.name, customer: t.customer.name, model: t.model,
    dealer: t.dealer?.name ?? null, scheduledAt: t.scheduledAt.toISOString(),
    status: t.status, satisfaction: t.satisfaction,
  };
}

export async function scheduleTestDrive(v: {
  customerId: string; leadId?: string | null; dealerId?: string | null; model: string; scheduledAt: string;
}) {
  const year = new Date().getFullYear();
  const count = await prisma.testDrive.count();
  const name = `TD-${year}-${String(count + 1).padStart(5, "0")}`;
  return prisma.testDrive.create({
    data: {
      name, customerId: v.customerId, leadId: v.leadId || null, dealerId: v.dealerId || null,
      model: v.model.trim(), scheduledAt: new Date(v.scheduledAt),
    },
  });
}

export async function updateTestDrive(id: string, v: {
  status?: string; feedback?: string | null; satisfaction?: number | null; outcome?: string | null;
}) {
  const data: Prisma.TestDriveUpdateInput = {};
  if (v.status) data.status = v.status as TestDriveStatus;
  if (v.feedback !== undefined) data.feedback = v.feedback?.trim() || null;
  if (v.satisfaction !== undefined) data.satisfaction = v.satisfaction ?? null;
  if (v.outcome !== undefined) data.outcome = v.outcome?.trim() || null;
  await prisma.testDrive.update({ where: { id }, data });
}

export async function listTestDrives(filter: { status?: string } = {}): Promise<TestDriveRow[]> {
  const where: Prisma.TestDriveWhereInput = {};
  if (filter.status && filter.status !== "all") where.status = filter.status as TestDriveStatus;
  const rows = await prisma.testDrive.findMany({
    where, orderBy: { scheduledAt: "desc" }, take: 200,
    include: { customer: { select: { name: true } }, dealer: { select: { name: true } } },
  });
  return rows.map(tdRow);
}

// ── Lead engagement panel ───────────────────────────────────────────────────
export async function leadEngagement(leadId: string): Promise<LeadEngagement> {
  const [acts, fus, tds] = await Promise.all([
    prisma.crmActivity.findMany({ where: { leadId }, orderBy: { at: "desc" }, take: 50 }),
    prisma.followUp.findMany({
      where: { leadId }, orderBy: { scheduledAt: "asc" },
      include: { lead: { select: { name: true } }, customer: { select: { name: true } } },
    }),
    prisma.testDrive.findMany({
      where: { leadId }, orderBy: { scheduledAt: "desc" },
      include: { customer: { select: { name: true } }, dealer: { select: { name: true } } },
    }),
  ]);
  return {
    activities: acts.map((a): ActivityRow => ({ id: a.id, type: a.type, summary: a.summary, outcome: a.outcome, at: a.at.toISOString() })),
    followUps: fus.map(fuRow),
    testDrives: tds.map(tdRow),
  };
}

// ── Customer 360 ────────────────────────────────────────────────────────────
export async function customer360(customerId: string): Promise<Customer360 | null> {
  const c = await prisma.crmCustomer.findUnique({ where: { id: customerId } });
  if (!c) return null;
  const [leads, acts, fus, tds] = await Promise.all([
    prisma.lead.findMany({ where: { customerId }, orderBy: { createdAt: "desc" }, include: { dealer: { select: { name: true } } } }),
    prisma.crmActivity.findMany({ where: { customerId }, orderBy: { at: "desc" }, take: 100 }),
    prisma.followUp.findMany({ where: { customerId, status: "PENDING" } }),
    prisma.testDrive.findMany({ where: { customerId }, orderBy: { scheduledAt: "desc" }, include: { customer: { select: { name: true } }, dealer: { select: { name: true } } } }),
  ]);
  // Unified timeline (leads + activities + test drives).
  const timeline = [
    ...leads.map((l) => ({ at: l.createdAt.toISOString(), kind: "Lead", text: `${l.name} · ${l.source}` })),
    ...acts.map((a) => ({ at: a.at.toISOString(), kind: ACTIVITY_LABELS[a.type] ?? a.type, text: a.summary ?? "" })),
    ...tds.map((t) => ({ at: t.scheduledAt.toISOString(), kind: "Test drive", text: `${t.model} · ${TD_STATUS_LABELS[t.status] ?? t.status}` })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 40);

  return {
    customer: {
      id: c.id, code: c.code, name: c.name, mobile: c.mobile, email: c.email,
      city: c.city, state: c.state, pinCode: c.pinCode, source: c.source, createdAt: c.createdAt.toISOString(),
    },
    counts: { leads: leads.length, testDrives: tds.length, activities: acts.length, openFollowUps: fus.length },
    leads: leads.map((l) => ({ id: l.id, name: l.name, status: l.status, source: l.source, dealer: l.dealer?.name ?? null, createdAt: l.createdAt.toISOString() })),
    testDrives: tds.map(tdRow),
    timeline,
  };
}
