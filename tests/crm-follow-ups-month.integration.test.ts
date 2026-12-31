import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, respondToAssignment } from "@/lib/services/crm-leads";
import { createFollowUp, listFollowUps, updateFollowUp } from "@/lib/services/crm-engagement";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// The Follow-ups page's month picker narrows any tab to follow-ups due in that
// month (India time); "Done" and "All" tabs show finished ones too.

describe("Follow-ups by month", () => {
  beforeEach(resetDb);

  it("filters by the month they're due in, across tabs", async () => {
    const net = await network();
    const r = await captureLead(lead({ mobile: "9700000001" }), { scope: null, createdBy: "Website", channel: "WEBSITE" });
    await respondToAssignment(net.s.ownerA, r.id, { accept: true });
    const customerId = (await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).customerId;
    const add = (iso: string) => createFollowUp(net.s.ownerA, { leadId: r.id, customerId, type: "Call", scheduledAt: iso });
    await add("2099-03-31T19:00:00.000Z"); // 1 Apr 2099, 00:30 IST — April in India, March in UTC
    await add("2099-04-15T05:00:00.000Z");
    await add("2099-05-02T05:00:00.000Z");
    const may = await prisma.followUp.findFirstOrThrow({ where: { scheduledAt: new Date("2099-05-02T05:00:00.000Z") } });
    await updateFollowUp(net.s.ownerA, may.id, { action: "complete", outcome: "Spoke to them" });

    expect(await listFollowUps(net.s.ownerA, { scope: "all", period: "2099-04" })).toHaveLength(2);
    expect(await listFollowUps(net.s.ownerA, { scope: "all", period: "2099-04-01" })).toHaveLength(1); // the IST day
    expect(await listFollowUps(net.s.ownerA, { scope: "all", period: "2099-03" })).toHaveLength(0);
    expect(await listFollowUps(net.s.ownerA, { scope: "all", period: "2099" })).toHaveLength(3);
    expect(await listFollowUps(net.s.ownerA, { scope: "pending", period: "2099-05" })).toHaveLength(0);
    expect((await listFollowUps(net.s.ownerA, { scope: "done", period: "2099-05" })).map((f) => f.outcome)).toEqual(["Spoke to them"]);
    expect(await listFollowUps(net.s.ownerB, { scope: "all", period: "2099-04" })).toHaveLength(0);
  });
});
