import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead } from "@/lib/services/crm-leads";
import { createBooking } from "@/lib/services/crm-sales";
import { dealerList } from "@/lib/services/crm-dealer-list";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// Dealer Analytics list: every dealership with its numbers; central / region only.

describe("Dealer list", () => {
  beforeEach(resetDb);

  it("central sees every dealership with leads, bookings and conversion; most bookings first", async () => {
    const net = await network();
    const a1 = await captureLead(lead({ mobile: "9600000001" }), { scope: net.s.ownerA, createdBy: "A" });
    await captureLead(lead({ mobile: "9600000002" }), { scope: net.s.ownerA, createdBy: "A" });
    await captureLead(lead({ mobile: "9600000003" }), { scope: net.s.ownerB, createdBy: "B" });
    const cust = (await prisma.lead.findUniqueOrThrow({ where: { id: a1.id } })).customerId;
    await createBooking(net.s.ownerA, { customerId: cust, leadId: a1.id, model: "City", amount: 90000 });

    const r = await dealerList(net.s.central, {});
    expect(r.rows.map((x) => x.code)).toEqual(["DLR-A", "DLR-B"]);
    expect(r.rows[0]).toMatchObject({ leads: 2, openLeads: 2, bookings: 1, conversion: 50, salespeople: 1 });
    expect(r.rows[1]).toMatchObject({ leads: 1, bookings: 0, conversion: 0 });
    expect(r.summary).toMatchObject({ dealers: 2, leads: 3, bookings: 1, conversion: 33.3 });
    expect((await dealerList(net.s.central, { q: "dlr-b" })).rows.map((x) => x.code)).toEqual(["DLR-B"]);
  });

  it("has a trend over the period and the same totals for the period before", async () => {
    const net = await network();
    const a1 = await captureLead(lead({ mobile: "9600000011" }), { scope: net.s.ownerA, createdBy: "A" });
    await captureLead(lead({ mobile: "9600000012" }), { scope: net.s.ownerB, createdBy: "B" });
    const r = await dealerList(net.s.central, { days: 7 });
    expect(r.seriesUnit).toBe("day");
    expect(r.series.reduce((t, p) => t + p.leads, 0)).toBe(r.summary.leads);
    expect(r.previous).toMatchObject({ leads: 0, bookings: 0 });

    await prisma.lead.update({ where: { id: a1.id }, data: { createdAt: new Date(Date.now() - 10 * 86400_000) } });
    const again = await dealerList(net.s.central, { days: 7 });
    expect(again.summary.leads).toBe(1);
    expect(again.previous.leads).toBe(1);
    // Narrowed to dealer B, the earlier lead (dealer A) is not counted.
    expect((await dealerList(net.s.central, { days: 7, q: "dlr-b" })).previous.leads).toBe(0);
  });

  it("inactive dealerships are hidden unless asked for; dealer logins can't open the list", async () => {
    const net = await network();
    await prisma.dealer.update({ where: { id: net.dealerB.id }, data: { disabled: true } });
    expect((await dealerList(net.s.central, { status: "active" })).rows.map((x) => x.code)).toEqual(["DLR-A"]);
    expect((await dealerList(net.s.central, { status: "all" })).rows).toHaveLength(2);
    await expect(dealerList(net.s.ownerA, {})).rejects.toMatchObject({ status: 403 });
    await expect(dealerList(net.s.execA, {})).rejects.toMatchObject({ status: 403 });
  });
});
