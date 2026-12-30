import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, updateLead } from "@/lib/services/crm-leads";
import { createBooking } from "@/lib/services/crm-sales";
import { listSalespeople, salespersonDetail } from "@/lib/services/crm-salespeople";
import { resetDb } from "./helpers";
import { lead, makeUser, network, scopeFor } from "./crm-fixtures";

// Salespeople across the network with their numbers; who may see whom.

let n = 0;
const mobile = () => `97${String(10_000_000 + ++n).slice(-8)}`;

async function setup() {
  const net = await network();
  const execB = await makeUser("DEALER", { dealerId: net.dealerB.id, crmRole: "SALES_EXECUTIVE", name: "Exec B" });
  // Exec A: 3 leads of their own, one booked, one lost.
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) ids.push((await captureLead(lead({ mobile: mobile() }), { scope: net.s.execA, createdBy: "Exec A" })).id);
  const cust = (await prisma.lead.findUniqueOrThrow({ where: { id: ids[0] } })).customerId;
  await createBooking(net.s.execA, { customerId: cust, leadId: ids[0], model: "City", amount: 95000 });
  await updateLead(net.s.ownerA, ids[1], { status: "LOST", lostReason: "Price too high" });
  // Exec B: one lead, nothing more.
  await captureLead(lead({ mobile: mobile() }), { scope: await scopeFor(execB.id), createdBy: "Exec B" });
  return { ...net, execB, ids };
}

describe("Salespeople", () => {
  beforeEach(resetDb);

  it("central sees everyone with their numbers", async () => {
    const net = await setup();
    const r = await listSalespeople(net.s.central, {});
    expect(r.rows.map((x) => x.name)).toEqual(["Exec A", "Exec B"]); // most bookings first
    expect(r.rows[0]).toMatchObject({ dealer: net.dealerA.name, assigned: 3, openLeads: 2, bookings: 1, lost: 1, conversion: 33.3, bookedValue: 95000 }); // booked-not-delivered is still open work
    expect(r.summary).toMatchObject({ salespeople: 2, assigned: 4, bookings: 1 });
    expect((await listSalespeople(net.s.central, { dealerId: net.dealerB.id })).rows.map((x) => x.name)).toEqual(["Exec B"]);
  });

  it("a dealer owner sees only their own team; a sales exec can't open the list", async () => {
    const net = await setup();
    expect((await listSalespeople(net.s.ownerA, {})).rows.map((x) => x.name)).toEqual(["Exec A"]);
    await expect(listSalespeople(net.s.ownerA, { dealerId: net.dealerB.id })).rejects.toMatchObject({ status: 403 });
    await expect(listSalespeople(net.s.execA, {})).rejects.toMatchObject({ status: 403 });
  });

  it("detail: profile, numbers, open leads, bookings — and another dealer's exec is 'not found'", async () => {
    const net = await setup();
    const d = await salespersonDetail(net.s.central, net.execA.id, 30);
    expect(d.person).toMatchObject({ name: "Exec A", dealer: net.dealerA.name, active: true });
    expect(d.kpis).toMatchObject({ bookings: 1, lost: 1, openLeads: 2 });
    expect(d.bookings).toHaveLength(1);
    expect(d.trend).toHaveLength(6);
    expect(d.trend.at(-1)).toMatchObject({ leads: 3, bookings: 1 });
    await expect(salespersonDetail(net.s.ownerA, net.execB.id)).rejects.toMatchObject({ status: 404 });
    await expect(salespersonDetail(net.s.ownerA, net.execA.id)).resolves.toBeTruthy();
  });

  it("disabled salespeople are hidden unless asked for", async () => {
    const net = await setup();
    await prisma.user.update({ where: { id: net.execB.id }, data: { disabled: true } });
    expect((await listSalespeople(net.s.central, { status: "active" })).rows.map((x) => x.name)).toEqual(["Exec A"]);
    expect((await listSalespeople(net.s.central, { status: "disabled" })).rows.map((x) => x.name)).toEqual(["Exec B"]);
  });
});
