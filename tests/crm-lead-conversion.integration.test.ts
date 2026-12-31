import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, customerStats, listCrmCustomers, listLeads, respondToAssignment, updateLead } from "@/lib/services/crm-leads";
import { convertLeadToCustomer } from "@/lib/services/crm-conversion";
import { createBooking } from "@/lib/services/crm-sales";
import { createDirectCustomer } from "@/lib/services/crm-direct-customers";
import { createFollowUp, customerFollowUps, updateFollowUp } from "@/lib/services/crm-engagement";
import { leadHistory } from "@/lib/services/crm-lead-history";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// A lead is only a contact until someone converts it; only then is the person
// listed under Customers. A booking or a direct sale converts on the spot.

const page = { page: 1, limit: 50, search: "", sort: "" };
const details = { name: "Ravi Kumar", email: "ravi@example.in", pinCode: "411001" };

async function acceptedLead(mobile: string) {
  const net = await network();
  const r = await captureLead(lead({ mobile }), { scope: null, createdBy: "Website", channel: "WEBSITE" });
  return { net, leadId: r.id };
}

describe("Converting a lead into a customer", () => {
  beforeEach(resetDb);

  it("a new lead isn't a customer until someone converts it", async () => {
    const { net, leadId } = await acceptedLead("9600000001");
    expect((await listCrmCustomers(net.s.central, page)).total).toBe(0);
    // The dealership has to accept it first.
    await expect(convertLeadToCustomer(net.s.ownerA, leadId, details)).rejects.toThrow(/accept/);
    await respondToAssignment(net.s.ownerA, leadId, { accept: true });
    await expect(convertLeadToCustomer(net.s.ownerA, leadId, { ...details, email: "" })).rejects.toThrow(/Email is required/);

    const c = await convertLeadToCustomer(net.s.ownerA, leadId, { ...details, city: "Pune" });
    const rows = (await listCrmCustomers(net.s.ownerA, page)).rows;
    expect(rows.map((r) => r.id)).toEqual([c.customerId]);
    expect(await prisma.crmCustomer.findUniqueOrThrow({ where: { id: c.customerId } })).toMatchObject({ name: "Ravi Kumar", email: "ravi@example.in", city: "Pune", convertedBy: "Owner A", convertedLeadId: leadId });
    await expect(convertLeadToCustomer(net.s.ownerA, leadId, details)).rejects.toThrow(/Already a customer/);

    const titles = (await leadHistory(net.s.ownerA, leadId)).map((h) => h.title);
    expect(titles.some((t) => t.startsWith("Converted to customer"))).toBe(true);
    const listed = (await listLeads(net.s.ownerA, page, { converted: "YES" })).rows;
    expect(listed.map((l) => [l.id, l.isCustomer])).toEqual([[leadId, true]]);
    expect((await listLeads(net.s.ownerA, page, { converted: "NO" })).rows).toHaveLength(0);
  });

  it("another dealership can't convert it, and a lost lead must be re-opened first", async () => {
    const { net, leadId } = await acceptedLead("9600000002");
    await respondToAssignment(net.s.ownerA, leadId, { accept: true });
    await expect(convertLeadToCustomer(net.s.ownerB, leadId, details)).rejects.toThrow(/not found/i);
    await updateLead(net.s.ownerA, leadId, { status: "LOST", lostReason: "Price too high" });
    await expect(convertLeadToCustomer(net.s.ownerA, leadId, details)).rejects.toThrow(/lost/);
  });

  it("a booking or a direct sale makes them a customer straight away", async () => {
    const { net, leadId } = await acceptedLead("9600000003");
    await respondToAssignment(net.s.ownerA, leadId, { accept: true });
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } });
    await prisma.crmCustomer.update({ where: { id: l.customerId }, data: { email: "a@b.in" } });
    await createBooking(net.s.ownerA, { customerId: l.customerId, leadId, model: "City", amount: 90000 });
    expect((await prisma.crmCustomer.findUniqueOrThrow({ where: { id: l.customerId } })).convertedAt).not.toBeNull();

    const d = await createDirectCustomer(net.s.ownerA, { name: "Asha", mobile: "9600000004", email: "asha@x.in", pinCode: "411001" });
    expect((await listCrmCustomers(net.s.ownerA, page)).rows.map((r) => r.id)).toEqual(expect.arrayContaining([l.customerId, d.customerId]));
    // The Customers page cards: one booked, one not booked yet; a dealer B sees neither.
    expect(await customerStats(net.s.ownerA)).toMatchObject({ total: 2, booked: 1, notBooked: 1, bought: 0, newThisMonth: 2, incomplete: 0 });
    expect((await customerStats(net.s.ownerB)).total).toBe(0);
  });

  it("after converting, the customer is followed up from their profile — general or about a booking", async () => {
    const { net, leadId } = await acceptedLead("9600000005");
    await respondToAssignment(net.s.ownerA, leadId, { accept: true });
    const { customerId } = await convertLeadToCustomer(net.s.ownerA, leadId, details);
    const b = await createBooking(net.s.ownerA, { customerId, leadId, model: "City", amount: 90000 });
    const soon = new Date(Date.now() + 3600_000).toISOString();

    await createFollowUp(net.s.ownerA, { customerId, type: "Call", scheduledAt: soon, description: "Thank them for converting" });
    await createFollowUp(net.s.ownerA, { customerId, bookingId: b.id, type: "WhatsApp", scheduledAt: soon, description: "Ask for KYC documents" });
    const rows = await customerFollowUps(net.s.ownerA, customerId);
    expect(rows.map((r) => [r.type, r.booking, r.leadId])).toEqual(expect.arrayContaining([["Call", null, leadId], ["WhatsApp", b.name, leadId]]));

    const kyc = rows.find((r) => r.booking)!;
    await updateFollowUp(net.s.ownerA, kyc.id, { action: "complete", outcome: "Sent Aadhaar and PAN", recordingUrl: "/documents/kyc-call.mp3" });
    expect((await customerFollowUps(net.s.ownerA, customerId)).find((r) => r.id === kyc.id)).toMatchObject({ status: "COMPLETED", outcome: "Sent Aadhaar and PAN" });

    // Another dealership sees none of it and can't add one.
    await expect(customerFollowUps(net.s.ownerB, customerId)).rejects.toThrow(/not found/i);
    await expect(createFollowUp(net.s.ownerB, { customerId, bookingId: b.id, scheduledAt: soon })).rejects.toThrow(/not found/i);
  });
});
