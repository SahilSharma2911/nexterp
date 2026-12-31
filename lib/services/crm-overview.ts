import type { LeadStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  canRespondToAssignment, complaintWhere, dealerRecordWhere, followUpWhere, leadWhere, type CrmScope,
} from "@/lib/crm-access";
import { bookingPipelineSummary } from "@/lib/services/crm-booking-pipeline";
import { isOverdue } from "@/lib/complaint-rules";
import type { CrmOverview } from "@/modules/crm/overview-schema";

// CRM command centre: one call that tells any user — central, regional,
// dealer or salesperson — what is happening in *their* part of the CRM.

const AFTER = (from: LeadStatus): LeadStatus[] => {
  const order: LeadStatus[] = [
    "NEW", "ASSIGNED", "ACCEPTED", "CONTACT_PENDING", "CONTACTED", "INTERESTED", "TEST_DRIVE_SCHEDULED",
    "TEST_DRIVE_COMPLETED", "QUOTATION_SHARED", "NEGOTIATION", "BOOKING_INITIATED", "CONVERTED",
  ];
  return order.slice(order.indexOf(from));
};

export async function crmOverview(s: CrmScope, f: { days?: number | null } = {}): Promise<CrmOverview> {
  const days = Math.min(365, Math.max(1, Number(f.days) || 30));
  const from = new Date(Date.now() - days * 86400_000);
  const lw = leadWhere(s) as Prisma.LeadWhereInput;
  const period: Prisma.LeadWhereInput = { AND: [lw, { createdAt: { gte: from } }] };
  const inPeriod = (extra: Prisma.LeadWhereInput) => prisma.lead.count({ where: { AND: [period, extra] } });
  const rec = dealerRecordWhere(s);
  const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
  const endToday = new Date(startToday.getTime() + 86400_000);

  // ── customer journey (leads captured in the period, how far each got) ──
  const [captured, accepted, contacted, tdDone, quoted, booked, delivered, lost, hot] = await Promise.all([
    inPeriod({}),
    inPeriod({ OR: [{ status: { in: AFTER("ACCEPTED") } }, { acceptanceStatus: "ACCEPTED" }] }),
    inPeriod({ status: { in: AFTER("CONTACTED") } }),
    inPeriod({ OR: [{ status: { in: AFTER("TEST_DRIVE_COMPLETED") } }, { testDrives: { some: { status: "COMPLETED" } } }] }),
    inPeriod({ OR: [{ status: { in: AFTER("QUOTATION_SHARED") } }, { quotations: { some: {} } }] }),
    inPeriod({ bookings: { some: { status: { not: "CANCELLED" } } } }),
    inPeriod({ status: "CONVERTED" }),
    inPeriod({ status: "LOST" }),
    inPeriod({ temperature: "HOT", status: { notIn: ["CONVERTED", "LOST"] } }),
  ]);
  const pct = (n: number) => (captured ? Math.round((n / captured) * 1000) / 10 : 0);
  const journey = [
    { key: "captured", label: "Leads captured", count: captured },
    { key: "accepted", label: "Accepted by dealer", count: accepted },
    { key: "contacted", label: "Contacted", count: contacted },
    { key: "testDrive", label: "Test drive done", count: tdDone },
    { key: "quoted", label: "Quotation shared", count: quoted },
    { key: "booked", label: "Booked", count: booked },
    { key: "delivered", label: "Delivered", count: delivered },
  ].map((x) => ({ ...x, pct: pct(x.count) }));

  // ── bookings pipeline + complaints ──
  const pipe = await bookingPipelineSummary(s);
  const complaints = await prisma.crmComplaint.findMany({
    where: { AND: [complaintWhere(s) as Prisma.CrmComplaintWhereInput, { status: { in: ["OPEN", "IN_PROGRESS", "REOPENED"] } }] },
    select: { status: true, dueAt: true, priority: true },
  });
  const complaintsOverdue = complaints.filter((c) => isOverdue(c)).length;

  // ── needs attention now ──
  const [unassigned, awaiting, overdueFu, kycToVerify, loansRejected, testDrivesToday, followUpsToday] = await Promise.all([
    s.level === "central" ? prisma.lead.count({ where: { AND: [lw, { dealerId: null, status: { notIn: ["LOST", "CONVERTED"] } }] } }) : Promise.resolve(0),
    canRespondToAssignment(s) ? prisma.lead.count({ where: { AND: [lw, { acceptanceStatus: "PENDING" }] } }) : Promise.resolve(0),
    prisma.followUp.count({ where: { AND: [followUpWhere(s) as Prisma.FollowUpWhereInput, { status: "PENDING", scheduledAt: { lt: new Date() } }] } }),
    // Open bookings whose KYC isn't complete yet (delivery is blocked until it is).
    prisma.booking.count({ where: { AND: [rec as Prisma.BookingWhereInput, { kycStatus: { not: "VERIFIED" }, status: { in: ["CONFIRMED", "UNDER_PROCESSING"] } }] } }),
    prisma.booking.count({ where: { AND: [rec as Prisma.BookingWhereInput, { financeStatus: "REJECTED", status: { notIn: ["CANCELLED", "COMPLETED"] } }] } }),
    prisma.testDrive.findMany({
      where: { AND: [rec as Prisma.TestDriveWhereInput, { scheduledAt: { gte: startToday, lt: endToday }, status: { in: ["REQUESTED", "SCHEDULED", "CONFIRMED", "RESCHEDULED"] } }] },
      orderBy: { scheduledAt: "asc" }, take: 8,
      select: { id: true, model: true, scheduledAt: true, leadId: true, customer: { select: { name: true } }, dealer: { select: { name: true } } },
    }),
    prisma.followUp.findMany({
      where: { AND: [followUpWhere(s) as Prisma.FollowUpWhereInput, { status: "PENDING", scheduledAt: { lt: endToday } }] },
      orderBy: { scheduledAt: "asc" }, take: 8,
      select: { id: true, type: true, scheduledAt: true, leadId: true, customer: { select: { name: true } } },
    }),
  ]);
  const attention = [
    { key: "unassigned", label: "Leads waiting for a dealer", count: unassigned, href: "/crm/leads?unassigned=1", tone: "warning" as const, show: s.level === "central" }, // the unassigned queue is central's
    { key: "awaiting", label: "Leads to accept / reject", count: awaiting, href: "/crm/leads?pending=1", tone: "warning" as const, show: canRespondToAssignment(s) },
    { key: "followups", label: "Overdue follow-ups", count: overdueFu, href: "/crm/follow-ups", tone: "negative" as const, show: true },
    { key: "kyc", label: "Confirmed bookings with KYC not done", count: kycToVerify, href: "/crm/bookings", tone: "warning" as const, show: true },
    { key: "loans", label: "Bookings with a rejected loan", count: loansRejected, href: "/crm/bookings", tone: "negative" as const, show: true },
    { key: "handover", label: "Vehicles ready for handover", count: pipe.kpis.readyForDelivery, href: "/crm/bookings", tone: "positive" as const, show: true },
    { key: "complaints", label: "Tickets past SLA", count: complaintsOverdue, href: "/crm/complaints?overdue=1", tone: "negative" as const, show: true },
  ].filter((a) => a.show).map((a) => ({ key: a.key, label: a.label, count: a.count, href: a.href, tone: a.tone }));

  // ── sources & dealers (network view for central / regional users) ──
  const bySourceRaw = await prisma.lead.groupBy({ by: ["source"], where: period, _count: true });
  const sources = bySourceRaw.map((x) => ({ name: x.source, value: x._count })).sort((a, b) => b.value - a.value);
  let dealers: CrmOverview["dealers"] = [];
  if (s.level === "central" || s.level === "region") {
    const [leadsBy, bookedBy, deliveredBy] = await Promise.all([
      prisma.lead.groupBy({ by: ["dealerId"], where: { AND: [period, { dealerId: { not: null } }] }, _count: true }),
      prisma.lead.groupBy({ by: ["dealerId"], where: { AND: [period, { dealerId: { not: null } }, { bookings: { some: { status: { not: "CANCELLED" } } } }] }, _count: true }),
      prisma.lead.groupBy({ by: ["dealerId"], where: { AND: [period, { dealerId: { not: null } }, { status: "CONVERTED" }] }, _count: true }),
    ]);
    const ids = leadsBy.map((x) => x.dealerId!).filter(Boolean);
    const info = new Map((await prisma.dealer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, city: true, state: true } })).map((d) => [d.id, d]));
    const get = (rows: { dealerId: string | null; _count: number }[], id: string) => rows.find((r) => r.dealerId === id)?._count ?? 0;
    dealers = ids
      .map((id) => {
        const leads = get(leadsBy, id);
        const deliveredN = get(deliveredBy, id);
        return {
          id, name: info.get(id)?.name ?? "Dealer", city: info.get(id)?.city ?? null, state: info.get(id)?.state ?? null,
          leads, booked: get(bookedBy, id), delivered: deliveredN, conversionPct: leads ? Math.round((deliveredN / leads) * 1000) / 10 : 0,
        };
      })
      .sort((a, b) => b.booked - a.booked || b.leads - a.leads);
  }

  // ── recent activity across the CRM ──
  const [recentLeads, recentBookings, recentComplaints] = await Promise.all([
    prisma.lead.findMany({
      where: lw, orderBy: { createdAt: "desc" }, take: 6,
      select: { id: true, name: true, source: true, interestedModel: true, createdAt: true, customer: { select: { name: true } }, dealer: { select: { name: true } } },
    }),
    prisma.booking.findMany({
      where: rec as Prisma.BookingWhereInput, orderBy: { updatedAt: "desc" }, take: 6,
      select: { id: true, name: true, model: true, status: true, updatedAt: true, customer: { select: { name: true } } },
    }),
    prisma.crmComplaint.findMany({
      where: complaintWhere(s) as Prisma.CrmComplaintWhereInput, orderBy: { createdAt: "desc" }, take: 4,
      select: { id: true, name: true, subject: true, createdAt: true, customer: { select: { name: true } } },
    }),
  ]);
  const activity = [
    ...recentLeads.map((l) => ({
      kind: "lead" as const, at: l.createdAt.toISOString(), href: `/crm/leads/${l.id}`, who: l.customer.name,
      text: `New enquiry${l.interestedModel ? ` for ${l.interestedModel}` : ""} via ${l.source}${l.dealer ? ` → ${l.dealer.name}` : " · unassigned"}`,
    })),
    ...recentBookings.map((b) => ({
      kind: "booking" as const, at: b.updatedAt.toISOString(), href: `/crm/bookings/${b.id}`, who: b.customer.name,
      text: `${b.name} · ${b.model} · ${b.status.replace(/_/g, " ").toLowerCase()}`,
    })),
    ...recentComplaints.map((c) => ({
      kind: "complaint" as const, at: c.createdAt.toISOString(), href: `/crm/complaints/${c.id}`, who: c.customer.name,
      text: `Ticket ${c.name}: ${c.subject}`,
    })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 12);

  return {
    days, level: s.level,
    kpis: {
      leads: captured, hot, lost,
      testDrives: tdDone, booked, delivered,
      conversionPct: pct(delivered),
      openComplaints: complaints.length, complaintsOverdue,
      attentionTotal: attention.reduce((t, a) => t + a.count, 0),
    },
    journey,
    pipeline: { stages: pipe.stages, kpis: pipe.kpis },
    attention,
    today: {
      testDrives: testDrivesToday.map((t) => ({ id: t.id, leadId: t.leadId, customer: t.customer.name, model: t.model, dealer: t.dealer?.name ?? null, at: t.scheduledAt.toISOString() })),
      followUps: followUpsToday.map((x) => ({ id: x.id, leadId: x.leadId, customer: x.customer.name, type: x.type, at: x.scheduledAt.toISOString(), overdue: x.scheduledAt.getTime() < Date.now() })),
    },
    sources, dealers, activity,
  };
}
