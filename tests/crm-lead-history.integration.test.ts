import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, respondToAssignment, setSalesperson, updateLead } from "@/lib/services/crm-leads";
import { addActivity, createFollowUp, scheduleTestDrive, updateFollowUp } from "@/lib/services/crm-engagement";
import { createBooking } from "@/lib/services/crm-sales";
import { leadHistory } from "@/lib/services/crm-lead-history";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// The lead's full history: one newest-first feed built from activities,
// messages, follow-ups, test drives, sales, routing and status changes.

async function workedLead() {
  const net = await network();
  const r = await captureLead(lead({ mobile: "9300000001" }), { scope: null, createdBy: "Website" }); // auto-routed to dealer A
  await respondToAssignment(net.s.ownerA, r.id, { accept: true });
  const customerId = (await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).customerId;
  return { net, leadId: r.id, customerId };
}

describe("Lead history", () => {
  beforeEach(resetDb);

  it("merges every kind of event, newest first, with who did it", async () => {
    const { net, leadId, customerId } = await workedLead();
    await setSalesperson(net.s.ownerA, leadId, net.execA.id);
    await addActivity(net.s.execA, { customerId, leadId, type: "CALL", summary: "Asked about range and EMI" });
    const fu = await createFollowUp(net.s.execA, { leadId, customerId, type: "Call", scheduledAt: new Date(Date.now() + 86400_000).toISOString() });
    await updateFollowUp(net.s.execA, (fu as { id: string }).id ?? (await prisma.followUp.findFirstOrThrow()).id, { action: "cancel" });
    await scheduleTestDrive(net.s.execA, { customerId, leadId, model: "City", scheduledAt: new Date(Date.now() + 2 * 86400_000).toISOString() });
    await updateLead(net.s.execA, leadId, { temperature: "HOT" });
    await prisma.communicationLog.create({
      data: { channel: "WHATSAPP", recipient: "9300000001", customerId, leadId, template: "BOOKING_CONFIRMED:x", body: "Your booking is confirmed", status: "FAILED", error: "Recipient not on WhatsApp", sentBy: "System" },
    });
    await createBooking(net.s.execA, { customerId, leadId, model: "City", amount: 95000 });

    const h = await leadHistory(net.s.execA, leadId);
    const kinds = new Set(h.map((x) => x.kind));
    for (const k of ["CREATED", "ASSIGNMENT", "SALESPERSON", "CALL", "FOLLOW_UP", "TEST_DRIVE", "TEMPERATURE", "MESSAGE", "BOOKING", "STATUS"])
      expect(kinds, k).toContain(k);
    // Newest first, and the inquiry itself is the oldest entry.
    expect([...h].sort((a, b) => b.at.localeCompare(a.at)).map((x) => x.id)).toEqual(h.map((x) => x.id));
    expect(h.at(-1)?.kind).toBe("CREATED");
    // Details carry the useful bits.
    expect(h.find((x) => x.kind === "CALL")).toMatchObject({ detail: expect.stringContaining("EMI"), by: "Exec A" });
    expect(h.find((x) => x.kind === "MESSAGE")).toMatchObject({ tone: "FAILED", detail: expect.stringContaining("Recipient not on WhatsApp") });
    expect(h.find((x) => x.title.includes("accepted the lead"))).toBeTruthy();
    expect(h.find((x) => x.title === "Follow-up cancelled" || x.title === "Follow-up cancelled".replace("Follow-up", "Call"))).toBeTruthy();
    expect(h.find((x) => x.kind === "TEMPERATURE")?.title).toContain("hot");
    expect(h.find((x) => x.kind === "SALESPERSON")?.title).toBe("Handed to Exec A");
  });

  it("a sent message shows once, not again as an activity", async () => {
    const { net, leadId, customerId } = await workedLead();
    await prisma.communicationLog.create({ data: { channel: "EMAIL", recipient: "x@y.in", customerId, leadId, body: "Hello from your dealer", status: "SENT", sentBy: "Owner A", sentAt: new Date() } });
    await prisma.crmActivity.create({ data: { customerId, leadId, type: "EMAIL", summary: "Hello from your dealer", createdBy: "Owner A", title: "Message" } });
    const msgs = (await leadHistory(net.s.ownerA, leadId)).filter((x) => x.kind === "MESSAGE");
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ tone: "SENT", by: "Owner A" });
  });

  it("a missed follow-up is flagged; another dealership can't read the history", async () => {
    const { net, leadId, customerId } = await workedLead();
    await prisma.followUp.create({ data: { leadId, customerId, type: "Call", scheduledAt: new Date(Date.now() - 3 * 3600_000) } });
    expect((await leadHistory(net.s.ownerA, leadId)).find((x) => x.tone === "MISSED")?.title).toBe("Call missed");
    await expect(leadHistory(net.s.ownerB, leadId)).rejects.toMatchObject({ status: 404 });
  });
});
