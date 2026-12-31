import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, respondToAssignment, setSalesperson } from "@/lib/services/crm-leads";
import {
  addActivity,
  createFollowUp,
  customer360,
  leadEngagement,
  listFollowUps,
  scheduleTestDrive,
  updateFollowUp,
  updateTestDrive,
} from "@/lib/services/crm-engagement";
import {
  completeBookingsForVehicle,
  createBooking,
  createQuotation,
  leadSales,
  reviseQuotation,
  updateBooking,
  updateQuotationStatus,
  upsertPrice,
} from "@/lib/services/crm-sales";
import { bookingFulfilment, linkBookingVehicle, linkableVehicles } from "@/lib/services/crm-fulfilment";
import { dealerPerformance, setTarget } from "@/lib/services/crm-performance";
import { crmAnalytics } from "@/lib/services/crm-analytics";
import { deliverVehicle } from "@/lib/services/vehicle-lifecycle";
import { resetDb, makeVehicle } from "./helpers";
import { lead, network, setPrice } from "./crm-fixtures";

// CRM PRD §11–18 end-to-end through the services: engagement, test drives,
// quotations, bookings, ERP vehicle link, PDI, delivery → conversion, KPIs.

const ctx = { scope: null, createdBy: "tester" };
const iso = (minsFromNow: number) => new Date(Date.now() + minsFromNow * 60_000).toISOString();

async function acceptedLead() {
  const net = await network();
  const r = await captureLead(lead(), ctx);
  await respondToAssignment(net.s.ownerA, r.id, { accept: true });
  const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
  return { net, leadId: r.id, customerId: l.customerId };
}
const status = async (leadId: string) => (await prisma.lead.findUniqueOrThrow({ where: { id: leadId } })).status;

describe("CRM — activities & follow-ups (PRD §12–13)", () => {
  beforeEach(resetDb);

  it("logging a call moves the lead to Contacted and can schedule the next follow-up", async () => {
    const { net, leadId, customerId } = await acceptedLead();
    await addActivity(net.s.ownerA, { customerId, leadId, type: "CALL", summary: "Spoke to customer", nextFollowUpAt: iso(60) });
    expect(await status(leadId)).toBe("CONTACTED");
    const e = await leadEngagement(net.s.ownerA, leadId);
    expect(e.activities[0].by).toBe("Owner A");
    expect(e.followUps).toHaveLength(1);
  });

  it("follow-up can be rescheduled, cancelled, completed — and overdue is derived", async () => {
    const { net, leadId, customerId } = await acceptedLead();
    const f = await createFollowUp(net.s.ownerA, { leadId, customerId, scheduledAt: iso(-120), type: "Call" });
    let list = await listFollowUps(net.s.ownerA, { scope: "overdue" });
    expect(list.map((x) => x.id)).toContain(f.id);
    await updateFollowUp(net.s.ownerA, f.id, { action: "reschedule", scheduledAt: iso(120) });
    list = await listFollowUps(net.s.ownerA, { scope: "overdue" });
    expect(list).toHaveLength(0);
    await updateFollowUp(net.s.ownerA, f.id, { action: "complete" });
    await expect(updateFollowUp(net.s.ownerA, f.id, { action: "cancel" })).rejects.toThrow(/closed/);
    // another dealer can't touch it
    const g = await createFollowUp(net.s.ownerA, { leadId, customerId, scheduledAt: iso(30) });
    await expect(updateFollowUp(net.s.ownerB, g.id, { action: "complete" })).rejects.toThrow(/not found/i);
  });
});

describe("CRM — test drives (PRD §14)", () => {
  beforeEach(resetDb);

  it("inherits the lead's dealer, blocks a double-booked demo vehicle, needs feedback to complete", async () => {
    const { net, leadId, customerId } = await acceptedLead();
    const t1 = await scheduleTestDrive(net.s.ownerA, { customerId, leadId, model: "City", scheduledAt: iso(60), vehicleRef: "MH12-DEMO" });
    expect(t1.dealerId).toBe(net.dealerA.id);
    expect(await status(leadId)).toBe("TEST_DRIVE_SCHEDULED");
    await expect(
      scheduleTestDrive(net.s.ownerA, { customerId, leadId, model: "City", scheduledAt: iso(90), vehicleRef: "mh12-demo" }),
    ).rejects.toThrow(/already booked/);
    // back-to-back slot is fine
    await scheduleTestDrive(net.s.ownerA, { customerId, leadId, model: "City", scheduledAt: iso(120), vehicleRef: "MH12-DEMO" });

    await expect(updateTestDrive(net.s.ownerA, t1.id, { status: "COMPLETED" })).rejects.toThrow(/feedback/);
    await updateTestDrive(net.s.ownerA, t1.id, { status: "COMPLETED", feedback: "Loved the pickup", satisfaction: 5 });
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } });
    expect(l.status).toBe("TEST_DRIVE_COMPLETED");
    expect(l.temperature).toBe("HOT"); // satisfaction 5 → hot
    await expect(updateTestDrive(net.s.ownerA, t1.id, { status: "CANCELLED" })).rejects.toThrow(/can't/);
  });

  it("no-show then reschedule moves the slot", async () => {
    const { net, leadId, customerId } = await acceptedLead();
    const t = await scheduleTestDrive(net.s.ownerA, { customerId, leadId, model: "City", scheduledAt: iso(60) });
    await updateTestDrive(net.s.ownerA, t.id, { status: "NO_SHOW" });
    const when = iso(24 * 60);
    await updateTestDrive(net.s.ownerA, t.id, { status: "RESCHEDULED", scheduledAt: when });
    const row = await prisma.testDrive.findUniqueOrThrow({ where: { id: t.id } });
    expect(row.status).toBe("RESCHEDULED");
    expect(row.scheduledAt.toISOString()).toBe(when);
  });
});

describe("CRM — quotations & bookings (PRD §15–16)", () => {
  beforeEach(resetDb);

  it("quotation needs a master price; over-limit discount needs a manager's approval", async () => {
    const { net, leadId, customerId } = await acceptedLead();
    await expect(createQuotation(net.s.ownerA, { customerId, leadId, model: "City", discount: 0, additionalCharges: 0 })).rejects.toThrow(/No authorised price/);
    await setPrice("City", 120000, 5000);
    const ok = await createQuotation(net.s.ownerA, { customerId, leadId, model: "city", discount: 2000, additionalCharges: 1000 });
    expect(ok.needsApproval).toBe(false);
    const q = await prisma.quotation.findUniqueOrThrow({ where: { id: ok.id } });
    expect(Number(q.basePrice)).toBe(120000); // from the master, never typed
    expect(Number(q.total)).toBe(119000);
    expect(q.dealerId).toBe(net.dealerA.id);

    const big = await createQuotation(net.s.ownerA, { customerId, leadId, model: "City", discount: 9000, additionalCharges: 0 });
    expect(big.needsApproval).toBe(true);
    await setSalesperson(net.s.ownerA, leadId, net.execA.id);
    await expect(updateQuotationStatus(net.s.execA, big.id, "APPROVED")).rejects.toThrow(/Only/);
    await updateQuotationStatus(net.s.ownerA, big.id, "APPROVED");
    await updateQuotationStatus(net.s.ownerA, big.id, "SHARED");
    expect(await status(leadId)).toBe("QUOTATION_SHARED");
    // can't share the draft-over-limit path skipping approval
    const big2 = await createQuotation(net.s.ownerA, { customerId, leadId, model: "City", discount: 9000, additionalCharges: 0 });
    await expect(updateQuotationStatus(net.s.ownerA, big2.id, "SHARED")).rejects.toThrow(/can't/);
  });

  it("revision replaces a shared quote", async () => {
    const { net, leadId, customerId } = await acceptedLead();
    await setPrice("City", 100000, 5000);
    const q = await createQuotation(net.s.ownerA, { customerId, leadId, model: "City", discount: 1000, additionalCharges: 0 });
    await updateQuotationStatus(net.s.ownerA, q.id, "SHARED");
    const rev = await reviseQuotation(net.s.ownerA, q.id, { discount: 3000, additionalCharges: 0 });
    expect((await prisma.quotation.findUniqueOrThrow({ where: { id: q.id } })).status).toBe("REVISED");
    expect((await prisma.quotation.findUniqueOrThrow({ where: { id: rev.id } })).notes).toMatch(/Revision of/);
  });

  it("booking: only from a bookable quote, one open booking per lead, payment before confirm, reasoned cancel", async () => {
    const { net, leadId, customerId } = await acceptedLead();
    await setPrice("City", 100000, 5000);
    const draft = await createQuotation(net.s.ownerA, { customerId, leadId, model: "City", discount: 0, additionalCharges: 0 });
    await expect(
      createBooking(net.s.ownerA, { customerId, leadId, quotationId: draft.id, model: "City", amount: 5000 }),
    ).rejects.toThrow(/only an approved, shared or accepted/);
    await updateQuotationStatus(net.s.ownerA, draft.id, "SHARED");
    const b = await createBooking(net.s.ownerA, { customerId, leadId, quotationId: draft.id, model: "ignored", amount: 5000 });
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
    expect(row.model).toBe("City"); // taken from the quote
    expect(row.dealerId).toBe(net.dealerA.id);
    expect((await prisma.quotation.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe("ACCEPTED");
    expect(await status(leadId)).toBe("BOOKING_INITIATED");
    await expect(createBooking(net.s.ownerA, { customerId, leadId, model: "City", amount: 1 })).rejects.toThrow(/already has an open booking/);

    await expect(updateBooking(net.s.ownerA, b.id, { status: "CONFIRMED" })).rejects.toThrow(/payment/);
    await expect(updateBooking(net.s.ownerA, b.id, { status: "COMPLETED" })).rejects.toThrow(/delivered/);
    await updateBooking(net.s.ownerA, b.id, { paymentStatus: "Token received" });
    await updateBooking(net.s.ownerA, b.id, { status: "CONFIRMED" });
    await expect(updateBooking(net.s.ownerA, b.id, { status: "CANCELLED" })).rejects.toThrow(/reason/);
    await updateBooking(net.s.ownerA, b.id, { status: "CANCELLED", reason: "Customer postponed" });
    expect(await status(leadId)).toBe("NEGOTIATION"); // back to negotiation, not converted
    await expect(updateBooking(net.s.ownerA, b.id, { status: "CONFIRMED" })).rejects.toThrow(/can't/);
  });

  it("a booking without a test drive is allowed (PRD rule 13)", async () => {
    const { net, leadId, customerId } = await acceptedLead();
    const b = await createBooking(net.s.ownerA, { customerId, leadId, model: "City", amount: 1000 });
    expect(b.name).toMatch(/^BKG-/);
  });

  it("a lost lead can't get a new quotation or booking", async () => {
    const { net, leadId, customerId } = await acceptedLead();
    await prisma.lead.update({ where: { id: leadId }, data: { status: "LOST", lostReason: "Duplicate" } });
    await setPrice("City", 100000, 0);
    await expect(createQuotation(net.s.ownerA, { customerId, leadId, model: "City", discount: 0, additionalCharges: 0 })).rejects.toThrow(/lost/);
  });

  it("price master is central-only", async () => {
    const { net } = await acceptedLead();
    await expect(upsertPrice(net.s.ownerA, { model: "X", exShowroom: 1, maxDiscount: 0 })).rejects.toThrow(/central/);
    await upsertPrice(net.s.central, { model: "X", exShowroom: 1, maxDiscount: 0 });
  });
});

describe("CRM — ERP vehicle link, PDI and delivery (PRD §16.5, §17)", () => {
  beforeEach(resetDb);

  async function bookedLead() {
    const base = await acceptedLead();
    const b = await createBooking(base.net.s.ownerA, { customerId: base.customerId, leadId: base.leadId, model: "City", amount: 5000 });
    return { ...base, bookingId: b.id };
  }

  it("vehicle link validates model, dealer and double allocation", async () => {
    const { net, bookingId, customerId } = await bookedLead();
    const wrongModel = await makeVehicle("VIN-CARGO", { model: "Cargo" });
    const otherDealer = await makeVehicle("VIN-OTHER", { model: "City", dealerId: net.dealerB.id });
    const good = await makeVehicle("VIN-GOOD", { model: "City", dealerId: net.dealerA.id });
    await expect(linkBookingVehicle(net.s.ownerA, bookingId, wrongModel.id)).rejects.toThrow(/Cargo/);
    await expect(linkBookingVehicle(net.s.ownerA, bookingId, otherDealer.id)).rejects.toThrow(/another dealer/);
    await linkBookingVehicle(net.s.ownerA, bookingId, good.id);
    // a second booking can't take the same VIN
    const l2 = await captureLead(lead({ mobile: "9222222222" }), ctx);
    await respondToAssignment(net.s.ownerA, l2.id, { accept: true });
    const c2 = (await prisma.lead.findUniqueOrThrow({ where: { id: l2.id } })).customerId;
    const b2 = await createBooking(net.s.ownerA, { customerId: c2, leadId: l2.id, model: "City", amount: 1 });
    await expect(linkBookingVehicle(net.s.ownerA, b2.id, good.id)).rejects.toThrow(/already allocated/);
    // another dealer can't even see the booking
    await expect(linkBookingVehicle(net.s.ownerB, bookingId, good.id)).rejects.toThrow(/not found/i);
    expect(customerId).toBeTruthy();
  });

  it("linkable vehicles: own dealer's free stock of the booked model, scoped like the booking", async () => {
    const { net, bookingId, leadId } = await bookedLead();
    await makeVehicle("VIN-CARGO", { model: "Cargo", dealerId: net.dealerA.id });
    await makeVehicle("VIN-OTHER", { model: "City", dealerId: net.dealerB.id });
    await makeVehicle("VIN-DONE", { model: "City", dealerId: net.dealerA.id, status: "DELIVERED" });
    const good = await makeVehicle("VIN-GOOD", { model: "City", dealerId: net.dealerA.id });
    const list = await linkableVehicles(net.s.ownerA, bookingId);
    expect(list.map((v) => v.vin)).toEqual(["VIN-GOOD"]);
    // the sales exec sees it only once the lead is theirs (no ERP access needed)
    await expect(linkableVehicles(net.s.execA, bookingId)).rejects.toThrow(/not found/i);
    await setSalesperson(net.s.ownerA, leadId, net.execA.id);
    expect((await linkableVehicles(net.s.execA, bookingId)).map((v) => v.id)).toEqual([good.id]);
    // linked to this booking it stays listed; another dealer can't see the booking
    await linkBookingVehicle(net.s.ownerA, bookingId, good.id);
    expect((await linkableVehicles(net.s.ownerA, bookingId)).map((v) => v.vin)).toEqual(["VIN-GOOD"]);
    await expect(linkableVehicles(net.s.ownerB, bookingId)).rejects.toThrow(/not found/i);
  });

  it("a failed PDI blocks Ready-for-handover; a signed-off one clears it", async () => {
    const { net, bookingId } = await bookedLead();
    const v = await makeVehicle("VIN-PDI", { model: "City", dealerId: net.dealerA.id });
    await linkBookingVehicle(net.s.ownerA, bookingId, v.id);
    const pdi = await prisma.pdi.create({ data: { name: "PDI-T-1", vehicleId: v.id, status: "FAILED", completedAt: new Date() } });
    let f = await bookingFulfilment(net.s.ownerA, bookingId);
    expect(f.stages.find((s) => s.label === "PDI")?.state).toBe("blocked");
    expect(f.stages.find((s) => s.label === "Ready for handover")?.state).toBe("blocked");
    await prisma.pdi.update({ where: { id: pdi.id }, data: { status: "SIGNED_OFF" } });
    f = await bookingFulfilment(net.s.ownerA, bookingId);
    expect(f.stages.find((s) => s.label === "PDI")?.state).toBe("done");
  });

  it("ERP delivery completes the booking and converts the lead — once", async () => {
    const { net, bookingId, leadId } = await bookedLead();
    const v = await makeVehicle("VIN-DEL", { model: "City", dealerId: net.dealerA.id, status: "PDI_DONE" });
    await linkBookingVehicle(net.s.ownerA, bookingId, v.id);
    // Delivery is blocked until the buyer's KYC is complete…
    await expect(deliverVehicle(v.id, { customerName: "Ravi Kumar" }, "Yard")).rejects.toThrow(/KYC/);
    await prisma.booking.update({ where: { id: bookingId }, data: { kycStatus: "VERIFIED" } });
    // …and until payment & finance is marked done.
    await expect(deliverVehicle(v.id, { customerName: "Ravi Kumar" }, "Yard")).rejects.toThrow(/payment & finance/);
    await prisma.booking.update({ where: { id: bookingId }, data: { paymentStatus: "Fully paid" } });
    await deliverVehicle(v.id, { customerName: "Ravi Kumar" }, "Yard");
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).status).toBe("COMPLETED");
    expect(await status(leadId)).toBe("CONVERTED");
    await completeBookingsForVehicle(v.id); // duplicate delivery event
    expect(await prisma.auditLog.count({ where: { entity: "Booking", entityId: bookingId, action: "COMPLETED" } })).toBe(1);
    const c360 = await customer360(net.s.ownerA, (await prisma.lead.findUniqueOrThrow({ where: { id: leadId } })).customerId);
    expect(c360.vehicles[0].vin).toBe("VIN-DEL");
    expect(c360.timeline.some((t) => t.kind === "Delivery")).toBe(true);
    const sales = await leadSales(net.s.ownerA, leadId);
    expect(sales.bookings[0].status).toBe("COMPLETED");
  });
});

describe("CRM — performance & analytics (PRD §18, §20)", () => {
  beforeEach(resetDb);

  it("counts test drives and bookings per dealer for the selected month", async () => {
    const { net, leadId, customerId } = await acceptedLead();
    await scheduleTestDrive(net.s.ownerA, { customerId, leadId, model: "City", scheduledAt: iso(10) });
    await createBooking(net.s.ownerA, { customerId, leadId, model: "City", amount: 1 });
    const d = new Date();
    const period = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    await setTarget(net.s.central, { dealerId: net.dealerA.id, period, leads: 10, testDrives: 5, bookings: 3, deliveries: 2 });
    await expect(setTarget(net.s.ownerA, { dealerId: net.dealerA.id, period, leads: 1, testDrives: 1, bookings: 1, deliveries: 1 })).rejects.toThrow(/central/);
    const perf = await dealerPerformance(net.s.central, period);
    const a = perf.dealers.find((r) => r.dealerId === net.dealerA.id)!;
    expect(a.leads).toBe(1);
    expect(a.accepted).toBe(1);
    expect(a.testDrives).toBe(1);
    expect(a.bookings).toBe(1);
    expect(a.target?.bookings).toBe(3);
    // a past month shows nothing for this activity
    const old = await dealerPerformance(net.s.central, "2020-01");
    // central still lists the dealer (to set targets / assign managers), with nothing counted that month
    expect(old.dealers.find((r) => r.dealerId === net.dealerA.id)).toMatchObject({ leads: 0, bookings: 0, testDrives: 0 });
    // a dealer only sees itself
    const own = await dealerPerformance(net.s.ownerB, period);
    expect(own.dealers.every((r) => r.dealerId === net.dealerB.id)).toBe(true);
  });

  it("analytics filters and unassigned count", async () => {
    const net = await network();
    await captureLead(lead(), ctx);
    await captureLead(lead({ mobile: "9333333333", pinCode: "000000", source: "Referral" }), ctx);
    const all = await crmAnalytics(net.s.central);
    expect(all.totals.leads).toBe(2);
    expect(all.totals.unassigned).toBe(1);
    const ref = await crmAnalytics(net.s.central, { source: "Referral" });
    expect(ref.totals.leads).toBe(1);
    const dealerView = await crmAnalytics(net.s.ownerA);
    expect(dealerView.totals.leads).toBe(1);
    expect(dealerView.totals.unassigned).toBe(0);
  });
});
