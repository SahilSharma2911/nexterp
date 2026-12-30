import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { inviteUser } from "@/lib/services/user-invites";
import { assignSalesManager, setTarget } from "@/lib/services/crm-performance";
import { captureLead } from "@/lib/services/crm-leads";
import { listSalesManagers, salesManagerDetail } from "@/lib/services/crm-sales-managers";
import { resetDb } from "./helpers";
import { lead, network, scopeFor } from "./crm-fixtures";

// Central's view of its own sales managers: their dealers, targets and to-dos.

const period = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })();

async function setup() {
  const net = await network();
  const a = await inviteUser(net.s.central, { name: "Priya SM", email: "priya@seeka.test", crmRole: "REGIONAL_MANAGER" }, "http://x");
  const b = await inviteUser(net.s.central, { name: "Rohit SM", email: "rohit@seeka.test", crmRole: "REGIONAL_MANAGER" }, "http://x");
  await assignSalesManager(net.s.central, net.dealerA.id, a.id);
  await assignSalesManager(net.s.central, net.dealerB.id, b.id);
  await captureLead(lead({ mobile: "9400000001" }), { scope: net.s.ownerA, createdBy: "A" });
  await setTarget(net.s.central, { dealerId: net.dealerA.id, period, leads: 10, testDrives: 4, bookings: 3, deliveries: 2 });
  return { ...net, priya: a.id, rohit: b.id };
}

describe("Seeka sales managers — central view", () => {
  beforeEach(resetDb);

  it("lists each manager with their dealers' month and open tasks", async () => {
    const net = await setup();
    const r = await listSalesManagers(net.s.central, period);
    const priya = r.rows.find((x) => x.name === "Priya SM")!;
    const rohit = r.rows.find((x) => x.name === "Rohit SM")!;
    expect(priya).toMatchObject({ dealers: 1, leads: 1, bookingTarget: 3, noTarget: 0 });
    expect(rohit).toMatchObject({ dealers: 1, bookingTarget: 0, noTarget: 1, openTasks: 1 }); // set B's target
    await expect(listSalesManagers(net.s.ownerA, period)).rejects.toMatchObject({ status: 403 });
  });

  it("detail: their dealers vs target, and a to-do list incl. requests sent to them", async () => {
    const net = await setup();
    await prisma.approvalRequest.create({
      data: { kind: "ACTION", requestType: "OTHER", title: "Visit", subject: "Visit Dealer B this week", area: "system", assigneeUserId: net.rohit, requestedByName: "Central" },
    });
    const d = await salesManagerDetail(net.s.central, net.rohit, period);
    expect(d.dealers.map((x) => x.name)).toEqual([net.dealerB.name]);
    expect(d.tasks.map((t) => t.kind).sort()).toEqual(["REQUEST", "SET_TARGET"]);
    expect(d.tasks.find((t) => t.kind === "REQUEST")?.title).toBe("Visit Dealer B this week");
    const p = await salesManagerDetail(net.s.central, net.priya, period);
    expect(p.dealers[0]).toMatchObject({ name: net.dealerA.name, leads: 1, target: { bookings: 3 } });
  });

  it("a manager opens only their own page; dealers can't open any", async () => {
    const net = await setup();
    const priya = await scopeFor(net.priya);
    await expect(salesManagerDetail(priya, net.priya, period)).resolves.toBeTruthy();
    await expect(salesManagerDetail(priya, net.rohit, period)).rejects.toMatchObject({ status: 404 });
    await expect(salesManagerDetail(net.s.ownerA, net.priya, period)).rejects.toMatchObject({ status: 404 });
  });
});
