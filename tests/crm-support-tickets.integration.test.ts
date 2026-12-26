import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, respondToAssignment, setSalesperson } from "@/lib/services/crm-leads";
import { createBooking, updateBooking } from "@/lib/services/crm-sales";
import {
  addComplaintNote, complaintDetail, createComplaint, escalateOverdueComplaints, listComplaints, ticketContext, updateComplaint,
} from "@/lib/services/crm-complaints";
import { raisePublicTicket, replyPublicTicket, trackPublicTicket, PUBLIC_TICKETS_PER_DAY } from "@/lib/services/crm-support-public";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// Support tickets: stages, waiting states that pause the SLA, first response,
// customer rating — and tickets customers raise / track / answer themselves.

const ctx = { scope: null, createdBy: "tester" };

async function customerWithBooking() {
  const net = await network();
  const r = await captureLead(lead(), ctx);
  await respondToAssignment(net.s.ownerA, r.id, { accept: true });
  await setSalesperson(net.s.ownerA, r.id, net.execA.id);
  const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
  const b = await createBooking(net.s.execA, { customerId: l.customerId, leadId: r.id, model: "City", amount: 120000 });
  await updateBooking(net.s.execA, b.id, { paymentStatus: "Token received", status: "CONFIRMED" });
  const bk = await prisma.booking.findUniqueOrThrow({ where: { id: b.id }, select: { name: true } });
  return { net, customerId: l.customerId, bookingId: b.id, bookingNo: bk.name };
}

describe("CRM — support tickets", () => {
  beforeEach(resetDb);

  it("stage is worked out from what the ticket is about, or the customer's journey", async () => {
    const { net, customerId, bookingId } = await customerWithBooking();
    const c = await ticketContext(net.s.ownerA, customerId);
    expect(c.suggestedStage).toBe("BOOKING");
    expect(c.bookings[0]).toMatchObject({ id: bookingId, stage: "BOOKING" });

    const a = await createComplaint(net.s.ownerA, { customerId, bookingId, category: "FINANCE", priority: "MEDIUM", subject: "Loan papers pending" });
    const b = await createComplaint(net.s.ownerA, { customerId, stage: "PRE_SALE", ticketType: "QUERY", category: "PRODUCT_INFO", priority: "LOW", subject: "Colour options?" });
    expect((await complaintDetail(net.s.ownerA, a.id)).stage).toBe("BOOKING");
    expect(await complaintDetail(net.s.ownerA, b.id)).toMatchObject({ stage: "PRE_SALE", ticketType: "QUERY" });

    const list = await listComplaints(net.s.central, { stage: "BOOKING" });
    expect(list.rows.map((r) => r.id)).toEqual([a.id]);
    expect(list.byStage.find((x) => x.stage === "PRE_SALE")?.open).toBe(1);
    expect((await listComplaints(net.s.central, { type: "QUERY" })).rows).toHaveLength(1);
  });

  it("waiting pauses the SLA and pushes the due date out by the time spent waiting", async () => {
    const { net, customerId } = await customerWithBooking();
    const t = await createComplaint(net.s.ownerA, { customerId, category: "BATTERY", priority: "HIGH", subject: "Range dropped" });
    await expect(updateComplaint(net.s.ownerA, t.id, { status: "WAITING_INTERNAL" })).rejects.toThrow(/waiting for/);
    await updateComplaint(net.s.ownerA, t.id, { status: "WAITING_INTERNAL", waitingOn: "Battery module from OEM" });
    let d = await complaintDetail(net.s.ownerA, t.id);
    expect(d).toMatchObject({ status: "WAITING_INTERNAL", waitingOn: "Battery module from OEM" });
    expect(d.pausedAt).not.toBeNull();
    const due = new Date(d.dueAt!).getTime();

    // Pretend we waited 10 hours, and the original SLA has already passed.
    await prisma.crmComplaint.update({ where: { id: t.id }, data: { pausedAt: new Date(Date.now() - 10 * 3600_000), dueAt: new Date(Date.now() - 3600_000) } });
    d = await complaintDetail(net.s.ownerA, t.id);
    expect(d.overdue).toBe(false); // paused tickets are never overdue
    expect(await escalateOverdueComplaints()).toBe(0);

    await updateComplaint(net.s.ownerA, t.id, { status: "IN_PROGRESS" });
    d = await complaintDetail(net.s.ownerA, t.id);
    expect(d).toMatchObject({ status: "IN_PROGRESS", pausedAt: null, waitingOn: null, overdue: false });
    // was due 1 h ago, 10 h of waiting added → due in ~9 h
    expect(new Date(d.dueAt!).getTime() - Date.now()).toBeGreaterThan(8.9 * 3600_000);
    expect(due).toBeGreaterThan(Date.now());
  });

  it("first response: a staff note or any status change counts; missed ones alert once", async () => {
    const { net, customerId } = await customerWithBooking();
    const a = await createComplaint(net.s.ownerA, { customerId, category: "OTHER", priority: "CRITICAL", subject: "Urgent" });
    let d = await complaintDetail(net.s.ownerA, a.id);
    expect(new Date(d.firstResponseDueAt!).getTime() - new Date(d.createdAt).getTime()).toBeCloseTo(2 * 3600_000, -4);
    expect(d.firstResponseAt).toBeNull();
    await addComplaintNote(net.s.ownerA, a.id, "Called the customer");
    d = await complaintDetail(net.s.ownerA, a.id);
    expect(d.firstResponseAt).not.toBeNull();

    const b = await createComplaint(net.s.ownerA, { customerId, category: "OTHER", priority: "LOW", subject: "Nobody picked this up" });
    await prisma.crmComplaint.update({ where: { id: b.id }, data: { firstResponseDueAt: new Date(Date.now() - 60_000) } });
    expect((await complaintDetail(net.s.ownerA, b.id)).firstResponseOverdue).toBe(true);
    expect((await listComplaints(net.s.central)).kpis.firstResponseOverdue).toBe(1);
    expect(await escalateOverdueComplaints()).toBe(1);
    expect(await escalateOverdueComplaints()).toBe(0);
  });

  it("close captures the customer's rating; reopening clears it", async () => {
    const { net, customerId } = await customerWithBooking();
    const t = await createComplaint(net.s.ownerA, { customerId, category: "SERVICE", priority: "MEDIUM", subject: "Brake noise" });
    await updateComplaint(net.s.ownerA, t.id, { status: "RESOLVED", resolution: "Pads replaced" });
    await expect(updateComplaint(net.s.ownerA, t.id, { status: "CLOSED", rating: 9 })).rejects.toThrow(/1 to 5/);
    await updateComplaint(net.s.ownerA, t.id, { status: "CLOSED", rating: 4, feedback: "Quick fix" });
    expect(await complaintDetail(net.s.ownerA, t.id)).toMatchObject({ status: "CLOSED", rating: 4, feedback: "Quick fix" });
    expect((await listComplaints(net.s.central)).kpis.avgRating).toBe(4);
    await updateComplaint(net.s.ownerA, t.id, { status: "REOPENED", reason: "Noise is back" });
    expect(await complaintDetail(net.s.ownerA, t.id)).toMatchObject({ status: "REOPENED", rating: null });
  });
});

describe("CRM — tickets raised by customers (public form)", () => {
  beforeEach(resetDb);

  it("an existing customer raises a ticket about their booking; the dealer gets it", async () => {
    const { net, bookingNo } = await customerWithBooking();
    const r = await raisePublicTicket(
      { name: "Ravi", mobile: "+91 98765 43210", topic: "FINANCE", reference: bookingNo.toLowerCase(), subject: "Loan not approved yet" },
      { channel: "WEBSITE", source: "Support form" },
    );
    expect(r.ticket).toMatch(/^TKT-/);
    const t = await prisma.crmComplaint.findFirstOrThrow({ where: { name: r.ticket } });
    expect(t).toMatchObject({ stage: "BOOKING", category: "FINANCE", channel: "WEBSITE", dealerId: net.dealerA.id, priority: "MEDIUM" });
    expect(t.bookingId).not.toBeNull();
    expect((await listComplaints(net.s.ownerA)).rows.map((x) => x.name)).toContain(r.ticket);
    expect(await prisma.crmCustomer.count()).toBe(1); // matched, not duplicated
  });

  it("a first-time contact becomes a customer; urgent → high priority; a wrong reference is refused", async () => {
    await network();
    await expect(raisePublicTicket(
      { name: "Neha", mobile: "9000011111", topic: "VEHICLE", reference: "BKG-1999-99999", subject: "Brakes" },
      { channel: "WEBSITE", source: "Support form" },
    )).rejects.toThrow(/couldn't find that booking/);
    const r = await raisePublicTicket(
      { name: "Neha", mobile: "9000011111", topic: "PRODUCT_INFO", subject: "Do you have a 2-seater?", urgent: true, consent: true },
      { channel: "WEBSITE", source: "Support form" },
    );
    const t = await prisma.crmComplaint.findFirstOrThrow({ where: { name: r.ticket }, include: { customer: true } });
    expect(t).toMatchObject({ stage: "PRE_SALE", ticketType: "QUERY", priority: "HIGH" });
    expect(t.customer).toMatchObject({ name: "Neha", mobile: "9000011111", consent: true, source: "Support form" });
  });

  it("track shows only the customer's own ticket, without internal notes; a reply resumes the SLA", async () => {
    const { net } = await customerWithBooking();
    const r = await raisePublicTicket({ name: "Ravi", mobile: "9876543210", topic: "CHARGING", subject: "Charger hot" }, { channel: "WEBSITE", source: "Support form" });
    const t = await prisma.crmComplaint.findFirstOrThrow({ where: { name: r.ticket } });
    await addComplaintNote(net.s.ownerA, t.id, "INTERNAL: customer may have used a 3rd-party charger");
    await expect(trackPublicTicket(r.ticket, "9999999999")).rejects.toThrow(/No ticket found/);

    let view = await trackPublicTicket(r.ticket.toLowerCase(), "9876543210");
    expect(view).toMatchObject({ ticket: r.ticket, statusLabel: "Received", canReply: false });
    expect(JSON.stringify(view)).not.toMatch(/INTERNAL/);
    await expect(replyPublicTicket(r.ticket, "9876543210", "hello")).rejects.toThrow(/isn't waiting/);

    await updateComplaint(net.s.ownerA, t.id, { status: "WAITING_CUSTOMER", waitingOn: "A photo of the charger label" });
    view = await trackPublicTicket(r.ticket, "9876543210");
    expect(view).toMatchObject({ canReply: true, needed: "A photo of the charger label" });
    view = await replyPublicTicket(r.ticket, "9876543210", "It's the original Seeka charger, photo attached");
    expect(view.status).toBe("IN_PROGRESS");
    const d = await complaintDetail(net.s.ownerA, t.id);
    expect(d).toMatchObject({ status: "IN_PROGRESS", pausedAt: null });
    expect(d.notes.some((n) => n.by === "Customer (website)" && /original Seeka charger/.test(n.body))).toBe(true);
    expect(await prisma.notification.count({ where: { event: "ComplaintCustomerReplied" } })).toBeGreaterThan(0);
  });

  it(`a mobile can raise at most ${PUBLIC_TICKETS_PER_DAY} tickets a day`, async () => {
    await network();
    for (let i = 0; i < PUBLIC_TICKETS_PER_DAY; i++)
      await raisePublicTicket({ name: "Spam", mobile: "9000022222", topic: "OTHER", subject: `Ticket ${i}` }, { channel: "WEBSITE", source: "Support form" });
    await expect(raisePublicTicket({ name: "Spam", mobile: "9000022222", topic: "OTHER", subject: "One more" }, { channel: "WEBSITE", source: "Support form" }))
      .rejects.toThrow(/several tickets today/);
  });
});
