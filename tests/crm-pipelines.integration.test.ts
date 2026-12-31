import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, respondToAssignment, setSalesperson } from "@/lib/services/crm-leads";
import { createBooking, updateBooking } from "@/lib/services/crm-sales";
import { customer360, scheduleTestDrive, updateTestDrive } from "@/lib/services/crm-engagement";
import { linkBookingVehicle } from "@/lib/services/crm-fulfilment";
import {
  addComplaintNote, complaintDetail, createComplaint, escalateOverdueComplaints, listComplaints, updateComplaint,
} from "@/lib/services/crm-complaints";
import { routingDashboard, testDriveDashboard } from "@/lib/services/crm-dashboards";
import { listMessageTemplates, resetMessageTemplate, saveMessageTemplate } from "@/lib/services/crm-message-templates";
import { eventTemplateBody } from "@/lib/services/crm-comms";
import { deliverVehicle } from "@/lib/services/vehicle-lifecycle";
import { resetDb, makeVehicle } from "./helpers";
import { lead, network } from "./crm-fixtures";

// Complaints, Customer 360 after-sales history, routing & test-drive
// dashboards and editable customer-message templates.

const ctx = { scope: null, createdBy: "tester" };

async function customerWithBooking() {
  const net = await network();
  const r = await captureLead(lead(), ctx);
  await respondToAssignment(net.s.ownerA, r.id, { accept: true });
  await setSalesperson(net.s.ownerA, r.id, net.execA.id);
  const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
  const b = await createBooking(net.s.execA, { customerId: l.customerId, leadId: r.id, model: "City", amount: 120000 });
  await updateBooking(net.s.execA, b.id, { paymentStatus: "Token received", status: "CONFIRMED" });
  return { net, leadId: r.id, customerId: l.customerId, bookingId: b.id };
}

describe("CRM — complaints", () => {
  beforeEach(resetDb);

  it("register → SLA from priority → assign → resolve → close, with notes", async () => {
    const { net, customerId, bookingId } = await customerWithBooking();
    const c = await createComplaint(net.s.execA, {
      customerId, bookingId, category: "CHARGING", priority: "HIGH", subject: "Charging port not working", channel: "CALL",
    });
    expect(c.name).toMatch(/^TKT-\d{4}-00001$/);
    let d = await complaintDetail(net.s.ownerA, c.id);
    expect(d.dealer?.name).toBe(net.dealerA.name);
    expect(d.assignedTo?.id).toBe(net.execA.id); // a salesperson owns what they raise
    expect(new Date(d.dueAt!).getTime() - new Date(d.createdAt).getTime()).toBeCloseTo(48 * 3600_000, -4);
    expect(await prisma.notification.count({ where: { event: "ComplaintRaised" } })).toBeGreaterThan(0);

    await expect(updateComplaint(net.s.execA, c.id, { assignedToId: net.ownerA.id })).rejects.toThrow(/manager/);
    await updateComplaint(net.s.ownerA, c.id, { assignedToId: net.ownerA.id, status: "IN_PROGRESS" });
    await expect(updateComplaint(net.s.ownerA, c.id, { status: "RESOLVED" })).rejects.toThrow(/resolved/);
    await updateComplaint(net.s.ownerA, c.id, { status: "RESOLVED", resolution: "Port replaced under warranty" });
    await expect(updateComplaint(net.s.execA, c.id, { status: "CLOSED" })).rejects.toThrow(/dealer owner/);
    await updateComplaint(net.s.ownerA, c.id, { status: "CLOSED" });
    await addComplaintNote(net.s.ownerA, c.id, "Customer confirmed on call");
    d = await complaintDetail(net.s.ownerA, c.id);
    expect(d.status).toBe("CLOSED");
    expect(d.resolution).toBe("Port replaced under warranty");
    expect(d.notes.map((n) => n.body)).toEqual(expect.arrayContaining([
      "Ticket raised (after booking)", "Customer confirmed on call", expect.stringMatching(/Resolved: Port replaced/),
    ]));
  });

  it("reopen needs a reason and restarts the SLA; priority change resets it", async () => {
    const { net, customerId } = await customerWithBooking();
    const c = await createComplaint(net.s.ownerA, { customerId, category: "SERVICE", priority: "LOW", subject: "Brake noise after service" });
    await updateComplaint(net.s.ownerA, c.id, { priority: "CRITICAL" });
    let d = await complaintDetail(net.s.ownerA, c.id);
    expect(new Date(d.dueAt!).getTime() - Date.now()).toBeLessThanOrEqual(24 * 3600_000);
    await updateComplaint(net.s.ownerA, c.id, { status: "RESOLVED", resolution: "Pads re-seated" });
    await expect(updateComplaint(net.s.ownerA, c.id, { status: "REOPENED" })).rejects.toThrow(/reason/);
    await updateComplaint(net.s.ownerA, c.id, { status: "REOPENED", reason: "Noise is back" });
    d = await complaintDetail(net.s.ownerA, c.id);
    expect(d).toMatchObject({ status: "REOPENED", reopenCount: 1, resolvedAt: null });
  });

  it("scoping: another dealer can't see it; list KPIs and filters; SLA escalation once", async () => {
    const { net, customerId } = await customerWithBooking();
    const c = await createComplaint(net.s.ownerA, { customerId, category: "PRODUCT", priority: "MEDIUM", subject: "Display flickers" });
    await expect(complaintDetail(net.s.ownerB, c.id)).rejects.toThrow(/not found/i);
    await expect(updateComplaint(net.s.ownerB, c.id, { status: "IN_PROGRESS" })).rejects.toThrow(/not found/i);
    expect((await listComplaints(net.s.ownerB)).rows).toHaveLength(0);
    await expect(createComplaint(net.s.ownerB, { customerId, category: "OTHER", priority: "LOW", subject: "Not my customer" })).rejects.toThrow(/not found/i);

    await prisma.crmComplaint.update({ where: { id: c.id }, data: { dueAt: new Date(Date.now() - 3600_000) } });
    const list = await listComplaints(net.s.central);
    expect(list.kpis).toMatchObject({ open: 1, overdue: 1 });
    expect((await listComplaints(net.s.central, { overdue: true })).rows).toHaveLength(1);
    expect((await listComplaints(net.s.central, { status: "CLOSED" })).rows).toHaveLength(0);
    expect((await listComplaints(net.s.central, { search: "flicker" })).rows).toHaveLength(1);
    expect(await escalateOverdueComplaints()).toBe(1);
    expect(await escalateOverdueComplaints()).toBe(0);
  });

  it("numbers tickets in sequence (TKT-YYYY-00001, 00002 …)", async () => {
    const { net, customerId } = await customerWithBooking();
    const a = await createComplaint(net.s.ownerA, { customerId, category: "OTHER", priority: "LOW", subject: "First issue" });
    const b = await createComplaint(net.s.ownerA, { customerId, category: "OTHER", priority: "LOW", subject: "Second issue" });
    expect(a.name).toMatch(/-00001$/);
    expect(b.name).toMatch(/-00002$/);
  });

  it("vehicle must belong to the customer", async () => {
    const { net, customerId } = await customerWithBooking();
    const stranger = await makeVehicle("VIN-NOT-HIS", { model: "City" });
    await expect(createComplaint(net.s.ownerA, { customerId, vehicleId: stranger.id, category: "PRODUCT", priority: "LOW", subject: "Range low" })).rejects.toThrow(/isn't one of this customer's/);
  });
});

describe("CRM — Customer 360 after-sales", () => {
  beforeEach(resetDb);

  it("shows owned vehicle, service visits, complaints, lifetime value and next service", async () => {
    const { net, customerId, bookingId } = await customerWithBooking();
    const v = await makeVehicle("VIN-360-1", { model: "City", dealerId: net.dealerA.id, status: "PDI_DONE" });
    await linkBookingVehicle(net.s.execA, bookingId, v.id);
    await prisma.booking.update({ where: { id: bookingId }, data: { kycStatus: "VERIFIED", paymentStatus: "Fully paid" } }); // delivery needs KYC + payment done
    await deliverVehicle(v.id, { customerName: "Ravi Kumar" });
    await prisma.jobCard.create({ data: { name: "JOB-T-1", vehicleId: v.id, total: 2450, status: "COMPLETED", odometer: 1200, complaint: "Periodic service" } as never });
    await createComplaint(net.s.ownerA, { customerId, vehicleId: v.id, category: "BATTERY", priority: "HIGH", subject: "Range dropped" });
    await prisma.crmCustomer.update({ where: { id: customerId }, data: { preferredChannel: "WHATSAPP", preferredContactTime: "10 AM – 12 PM" } });

    const d = await customer360(net.s.ownerA, customerId);
    expect(d.vehicles[0]).toMatchObject({ vin: "VIN-360-1", id: v.id });
    expect(d.counts).toMatchObject({ vehicles: 1, serviceVisits: 1, openComplaints: 1 });
    expect(d.service[0]).toMatchObject({ name: "JOB-T-1", total: 2450 });
    expect(d.complaints[0].subject).toBe("Range dropped");
    expect(d.summary.serviceSpend).toBe(2450);
    expect(d.summary.purchaseValue).toBe(120000);
    expect(d.summary.totalSpent).toBe(122450);
    expect(d.summary.nextServiceDue).not.toBeNull();
    expect(d.customer.preferredChannel).toBe("WHATSAPP");
    const kinds = d.timeline.map((t) => t.kind);
    expect(kinds).toEqual(expect.arrayContaining(["Ticket", "Delivery"]));
    expect(kinds).not.toContain("Service"); // service visits are left to the ERP, not the CRM timeline
  });
});

describe("CRM — routing & test-drive dashboards", () => {
  beforeEach(resetDb);

  it("routing: auto vs unassigned, assignment time, acceptance, recent activity", async () => {
    const net = await network();
    const a = await captureLead(lead(), ctx);
    await respondToAssignment(net.s.ownerA, a.id, { accept: true });
    await captureLead(lead({ mobile: "9111111111", pinCode: "999999" }), ctx); // no dealer for this PIN
    const r = await routingDashboard(net.s.central);
    expect(r.kpis).toMatchObject({ total: 2, auto: 1, unassigned: 1, accepted: 1 });
    expect(r.kpis.avgAssign).toMatch(/^(\d{2}:\d{2}|Under 1 min)$/);
    expect(r.regions.find((x) => x.name === "Unassigned")?.count).toBe(1);
    expect(r.recent.length).toBeGreaterThan(0);
    expect(r.criteria.map((c) => c.title)).toContain("Acceptance SLA");
    // routing is central's — a dealer is refused
    await expect(routingDashboard(net.s.ownerB)).rejects.toMatchObject({ status: 403 });
  });

  it("test drives: funnel counts a completed drive that led to a booking", async () => {
    const { net, customerId, leadId } = await customerWithBooking();
    const when = new Date(Date.now() - 2 * 86400_000).toISOString();
    const td = await scheduleTestDrive(net.s.execA, { customerId, leadId, model: "City", scheduledAt: when });
    await updateTestDrive(net.s.execA, td.id, { status: "COMPLETED", feedback: "Loved it", satisfaction: 5 });
    await prisma.booking.updateMany({ where: { leadId }, data: { createdAt: new Date() } });
    const d = await testDriveDashboard(net.s.ownerA);
    expect(d.kpis).toMatchObject({ scheduled: 1, completed: 1, booked: 1, conversionRate: 100 });
    expect(d.funnel.map((f) => f.count)).toEqual([1, 1, 1, 1]);
    expect((await testDriveDashboard(net.s.ownerB)).kpis.scheduled).toBe(0);
  });
});

describe("CRM — customer message templates", () => {
  beforeEach(resetDb);

  it("central edits / switches off event templates and adds custom ones; others can't", async () => {
    const net = await network();
    expect(await eventTemplateBody("BOOKING_CONFIRMED")).toMatch(/is confirmed/);
    await expect(saveMessageTemplate(net.s.ownerA, { key: "BOOKING_CONFIRMED", name: "", body: "x x x x x", active: true })).rejects.toThrow(/central/);
    await saveMessageTemplate(net.s.central, { key: "BOOKING_CONFIRMED", name: "", body: "Namaste {{name}}, booking {{ref}} done!", active: true });
    expect(await eventTemplateBody("BOOKING_CONFIRMED")).toBe("Namaste {{name}}, booking {{ref}} done!");
    await saveMessageTemplate(net.s.central, { key: "DELIVERY_COMPLETED", name: "", body: "Delivered {{name}}", active: false });
    expect(await eventTemplateBody("DELIVERY_COMPLETED")).toBeNull();
    await resetMessageTemplate(net.s.central, "DELIVERY_COMPLETED");
    expect(await eventTemplateBody("DELIVERY_COMPLETED")).toMatch(/Congratulations/);

    await saveMessageTemplate(net.s.central, { name: "Festive offer", body: "Hi {{name}}, festive prices are live!", active: true });
    await expect(saveMessageTemplate(net.s.central, { name: "Festive offer", body: "dup dup dup", active: true })).rejects.toThrow(/already exists/);
    const all = await listMessageTemplates();
    expect(all.find((t) => t.key === "custom-festive-offer")).toMatchObject({ isEvent: false, active: true });
    expect(all.find((t) => t.key === "BOOKING_CONFIRMED")).toMatchObject({ customized: true });
  });
});
