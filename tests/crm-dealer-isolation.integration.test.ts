import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, listCrmCustomers, listLeads } from "@/lib/services/crm-leads";
import { customer360 } from "@/lib/services/crm-engagement";
import { createComplaint, listComplaints } from "@/lib/services/crm-complaints";
import { COMPLAINT_CATEGORIES } from "@/lib/complaint-rules";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// A dealer login sees only its own dealership's leads, customers and their
// history — never central's or another dealer's, even for a shared customer.

const page = { page: 1, limit: 50, search: "", sort: "" };

async function sharedCustomer() {
  const net = await network();
  // Same person: a walk-in at dealer A, and an inquiry dealer B captured itself.
  const a = await captureLead(lead({ mobile: "9811100001" }), { scope: net.s.ownerA, createdBy: "Owner A" });
  const b = await captureLead(lead({ mobile: "9811100001" }), { scope: net.s.ownerB, createdBy: "Owner B" });
  const customerId = (await prisma.lead.findUniqueOrThrow({ where: { id: a.id } })).customerId;
  // Messages each dealership sent, and one central sent with no lead.
  await prisma.communicationLog.createMany({
    data: [
      { channel: "EMAIL", recipient: "x", customerId, leadId: a.id, body: "from A", sentBy: "Owner A", status: "SENT" },
      { channel: "EMAIL", recipient: "x", customerId, leadId: b.id, body: "from B", sentBy: "Owner B", status: "SENT" },
      { channel: "EMAIL", recipient: "x", customerId, body: "from central", sentBy: "Central", status: "SENT" },
    ],
  });
  return { net, a, b, customerId };
}

describe("Dealer data isolation", () => {
  beforeEach(resetDb);

  it("leads list: own dealership only — no central queue, no other dealer", async () => {
    const { net } = await sharedCustomer();
    await captureLead(lead({ mobile: "9811100009", pinCode: "999999" }), { scope: null, createdBy: "Web" }); // unassigned (central)
    expect((await listLeads(net.s.ownerA, page, {})).rows.map((r) => r.dealer)).toEqual([net.dealerA.name]);
    expect((await listLeads(net.s.central, page, {})).total).toBe(3);
  });

  it("customers list: a shared customer shows, but counts only the dealer's own leads; central-only customers don't show", async () => {
    const { net } = await sharedCustomer();
    await captureLead(lead({ mobile: "9811100009", pinCode: "999999" }), { scope: null, createdBy: "Web" });
    await prisma.crmCustomer.updateMany({ data: { convertedAt: new Date() } }); // Customers lists converted people only
    const rowsA = (await listCrmCustomers(net.s.ownerA, page)).rows;
    expect(rowsA).toHaveLength(1);
    expect(rowsA[0].leadCount).toBe(1); // not 2 — B's inquiry stays hidden
    expect((await listCrmCustomers(net.s.central, page)).rows.find((r) => r.mobile === "9811100001")?.leadCount).toBe(2);
  });

  it("Customer 360: only the dealer's own leads and messages", async () => {
    const { net, customerId } = await sharedCustomer();
    const d = await customer360(net.s.ownerA, customerId);
    expect(d.leads.map((l) => l.dealer)).toEqual([net.dealerA.name]);
    expect(d.communications.map((m) => m.body)).toEqual(["from A"]);
    const c = await customer360(net.s.central, customerId);
    expect(c.communications).toHaveLength(3);
  });

  it("support tickets another dealership (or central) handles stay theirs", async () => {
    const { net, customerId } = await sharedCustomer();
    const base = { customerId, category: COMPLAINT_CATEGORIES[0], priority: "MEDIUM" as const, subject: "Brake noise" };
    await createComplaint(net.s.ownerB, base);
    await createComplaint(net.s.central, { ...base, subject: "Central handled" });
    const mine = await createComplaint(net.s.ownerA, { ...base, subject: "Dealer A ticket" });
    const seen = (await listComplaints(net.s.ownerA)).rows.map((r) => r.subject);
    expect(seen).toEqual(["Dealer A ticket"]);
    expect((await customer360(net.s.ownerA, customerId)).complaints.map((x) => x.subject)).toEqual(["Dealer A ticket"]);
    expect(mine).toBeTruthy();
  });
});
