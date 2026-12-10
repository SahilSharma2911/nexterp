import type { Prisma, LeadStatus, LeadTemperature } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import { dealersForPin } from "@/lib/services/crm-geo";
import { notify } from "@/lib/services/crm-notifications";
import { scoreLead } from "@/lib/services/crm-analytics";
import {
  STATUS_LABELS,
  type CaptureLeadValues,
  type LeadRow,
  type LeadDetail,
  type LeadStats,
} from "@/modules/crm/leads/schema";

async function seq(model: "crmCustomer" | "lead", prefix: string) {
  const year = new Date().getFullYear();
  const count =
    model === "crmCustomer"
      ? await prisma.crmCustomer.count()
      : await prisma.lead.count();
  return `${prefix}-${year}-${String(count + 1).padStart(5, "0")}`;
}

// Capture a lead: dedup the customer by mobile (never overwriting their
// original acquisition source), create the lead, then auto-route by PIN.
export async function captureLead(
  v: CaptureLeadValues,
): Promise<{ id: string; name: string; dealer: string | null }> {
  const mobile = v.mobile.trim();
  let customer = await prisma.crmCustomer.findUnique({ where: { mobile } });
  if (!customer) {
    customer = await prisma.crmCustomer.create({
      data: {
        code: await seq("crmCustomer", "CUS"),
        name: v.name.trim(),
        mobile,
        email: v.email?.trim() || null,
        city: v.city?.trim() || null,
        state: v.state?.trim() || null,
        pinCode: v.pinCode?.trim() || null,
        source: v.source, // original acquisition source — set once
      },
    });
  }

  // Route: primary dealer for the PIN, else unassigned queue.
  const pin = v.pinCode?.trim() || customer.pinCode || "";
  const eligible = pin ? await dealersForPin(pin) : [];
  const assigned = eligible[0] ?? null;

  const name = await seq("lead", "LEAD");
  const lead = await prisma.lead.create({
    data: {
      name,
      customerId: customer.id,
      source: v.source,
      interestedModel: v.interestedModel?.trim() || null,
      purchaseTimeline: v.purchaseTimeline?.trim() || null,
      priority: v.priority || "NORMAL",
      message: v.message?.trim() || null,
      status: assigned ? "ASSIGNED" : "NEW",
      dealerId: assigned?.dealerId ?? null,
      assignments: assigned
        ? {
            create: {
              toDealerId: assigned.dealerId,
              type: "AUTO",
              reason: `Auto-routed by PIN ${pin}`,
            },
          }
        : undefined,
    },
  });
  await notify({
    event: "LeadRouted",
    entityType: "Lead",
    entityId: lead.id,
    recipient: assigned?.dealer ?? null,
    message: assigned
      ? `${name} auto-routed to ${assigned.dealer}${v.interestedModel ? ` · ${v.interestedModel}` : ""}`
      : `${name} is unassigned (no dealer covers PIN ${pin || "—"})`,
  });
  return { id: lead.id, name, dealer: assigned?.dealer ?? null };
}

type Row = Prisma.LeadGetPayload<{
  include: {
    customer: { select: { name: true; mobile: true; pinCode: true } };
    dealer: { select: { name: true } };
  };
}>;

function toRow(r: Row): LeadRow {
  return {
    id: r.id,
    name: r.name,
    customer: r.customer.name,
    mobile: r.customer.mobile,
    source: r.source,
    interestedModel: r.interestedModel,
    status: r.status,
    temperature: r.temperature,
    dealer: r.dealer?.name ?? null,
    pinCode: r.customer.pinCode,
    createdAt: r.createdAt.toISOString(),
  };
}

export async function listLeads(
  p: ListParams,
  filters: { status?: string; dealerId?: string; unassigned?: boolean },
): Promise<ListResponse<LeadRow>> {
  const where: Prisma.LeadWhereInput = {};
  if (filters.unassigned) where.dealerId = null;
  else if (filters.dealerId) where.dealerId = filters.dealerId;
  if (filters.status && filters.status !== "all")
    where.status = filters.status as LeadStatus;
  if (p.search)
    where.OR = [
      { name: { contains: p.search, mode: "insensitive" } },
      { customer: { name: { contains: p.search, mode: "insensitive" } } },
      { customer: { mobile: { contains: p.search, mode: "insensitive" } } },
    ];
  const orderBy = parseSort(p.sort, ["name", "status", "createdAt"], {
    createdAt: "desc",
  });
  const [rows, total] = await Promise.all([
    prisma.lead.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        customer: { select: { name: true, mobile: true, pinCode: true } },
        dealer: { select: { name: true } },
      },
    }),
    prisma.lead.count({ where }),
  ]);
  return { rows: rows.map(toRow), total, page: p.page, limit: p.limit };
}

export async function getLead(id: string): Promise<LeadDetail | null> {
  const r = await prisma.lead.findUnique({
    where: { id },
    include: {
      customer: true,
      dealer: { select: { name: true } },
      assignments: { orderBy: { at: "desc" } },
    },
  });
  if (!r) return null;
  const dealerNames = new Map<string, string>();
  const ids = [
    ...new Set(
      r.assignments.flatMap((a) => [a.fromDealerId, a.toDealerId]).filter(Boolean) as string[],
    ),
  ];
  if (ids.length) {
    const ds = await prisma.dealer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
    ds.forEach((d) => dealerNames.set(d.id, d.name));
  }
  return {
    id: r.id,
    name: r.name,
    status: r.status,
    temperature: r.temperature,
    source: r.source,
    interestedModel: r.interestedModel,
    purchaseTimeline: r.purchaseTimeline,
    priority: r.priority,
    message: r.message,
    lostReason: r.lostReason,
    dealerId: r.dealerId,
    dealer: r.dealer?.name ?? null,
    createdAt: r.createdAt.toISOString(),
    ...scoreLead(r.status, r.temperature),
    customer: {
      id: r.customer.id, code: r.customer.code, name: r.customer.name,
      mobile: r.customer.mobile, email: r.customer.email, city: r.customer.city,
      pinCode: r.customer.pinCode, source: r.customer.source,
    },
    assignments: r.assignments.map((a) => ({
      id: a.id,
      type: a.type,
      from: a.fromDealerId ? (dealerNames.get(a.fromDealerId) ?? "—") : null,
      to: a.toDealerId ? (dealerNames.get(a.toDealerId) ?? "—") : null,
      reason: a.reason,
      at: a.at.toISOString(),
    })),
  };
}

export async function assignLead(
  id: string,
  dealerId: string,
  reason?: string | null,
): Promise<void> {
  const lead = await prisma.lead.findUnique({ where: { id }, select: { dealerId: true } });
  if (!lead) throw new Error("Lead not found");
  const type = lead.dealerId ? "REASSIGN" : "MANUAL";
  await prisma.$transaction([
    prisma.leadAssignment.create({
      data: { leadId: id, fromDealerId: lead.dealerId, toDealerId: dealerId, type, reason: reason?.trim() || null },
    }),
    prisma.lead.update({
      where: { id },
      data: { dealerId, status: lead.dealerId ? undefined : "ASSIGNED" },
    }),
  ]);
}

export async function updateLeadStatus(
  id: string,
  v: { status?: string; temperature?: string | null; lostReason?: string | null },
): Promise<void> {
  const data: Prisma.LeadUpdateInput = {};
  if (v.status) data.status = v.status as LeadStatus;
  if (v.temperature !== undefined) data.temperature = (v.temperature || null) as LeadTemperature | null;
  if (v.status === "LOST") data.lostReason = v.lostReason?.trim() || "Other";
  await prisma.lead.update({ where: { id }, data });
}

export async function listCrmCustomers(
  p: ListParams,
): Promise<ListResponse<{ id: string; code: string; name: string; mobile: string; city: string | null; source: string | null; leadCount: number; createdAt: string }>> {
  const where: Prisma.CrmCustomerWhereInput = p.search
    ? {
        OR: [
          { name: { contains: p.search, mode: "insensitive" } },
          { mobile: { contains: p.search, mode: "insensitive" } },
          { email: { contains: p.search, mode: "insensitive" } },
        ],
      }
    : {};
  const [rows, total] = await Promise.all([
    prisma.crmCustomer.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: { _count: { select: { leads: true } } },
    }),
    prisma.crmCustomer.count({ where }),
  ]);
  return {
    rows: rows.map((c) => ({
      id: c.id, code: c.code, name: c.name, mobile: c.mobile, city: c.city,
      source: c.source, leadCount: c._count.leads, createdAt: c.createdAt.toISOString(),
    })),
    total, page: p.page, limit: p.limit,
  };
}

export async function leadStats(): Promise<LeadStats> {
  const [byStatus, byTemp, leads] = await Promise.all([
    prisma.lead.groupBy({ by: ["status"], _count: true }),
    prisma.lead.groupBy({ by: ["temperature"], _count: true }),
    prisma.lead.findMany({ select: { source: true } }),
  ]);
  const total = byStatus.reduce((s, g) => s + g._count, 0);
  const tempCount = (t: string) => byTemp.find((g) => g.temperature === t)?._count ?? 0;
  const srcMap = new Map<string, number>();
  for (const l of leads) srcMap.set(l.source, (srcMap.get(l.source) ?? 0) + 1);
  return {
    total,
    unassigned: byStatus.find((g) => g.status === "NEW")?._count ?? 0,
    hot: tempCount("HOT"),
    warm: tempCount("WARM"),
    cold: tempCount("COLD"),
    converted: byStatus.find((g) => g.status === "CONVERTED")?._count ?? 0,
    byStatus: byStatus
      .map((g) => ({ name: STATUS_LABELS[g.status as keyof typeof STATUS_LABELS] ?? g.status, value: g._count }))
      .sort((a, b) => b.value - a.value),
    bySource: [...srcMap.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
  };
}
