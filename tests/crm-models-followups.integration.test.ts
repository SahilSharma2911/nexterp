import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, respondToAssignment, updateLead } from "@/lib/services/crm-leads";
import { createFollowUp, updateFollowUp } from "@/lib/services/crm-engagement";
import { importDirectCustomers } from "@/lib/services/crm-direct-customers";
import { leadHistory } from "@/lib/services/crm-lead-history";
import { vehicleModels } from "@/lib/services/crm-models";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// Vehicle models come from Seeka's product list; follow-ups are a plain
// Call / WhatsApp with what happened and an optional call recording.

describe("Vehicle models from Seeka's products", () => {
  beforeEach(resetDb);

  it("lists only active, sellable finished vehicles", async () => {
    await network();
    await prisma.item.create({ data: { itemCode: "VEH-OLD", itemName: "Old", operationalType: "FINISHED_GOOD", canSell: true, lifecycleStatus: "ACTIVE", disabled: true } });
    await prisma.item.create({ data: { itemCode: "PART-9", itemName: "Brake pad", canSell: true } });
    const names = (await vehicleModels()).map((m) => m.name);
    expect(names).toEqual(["Cargo", "City", "Pro"]);
  });

  it("staff must pick a listed model; website leads keep what they sent", async () => {
    const net = await network();
    await expect(captureLead(lead({ mobile: "9400000001", interestedModel: "Rocket" }), { scope: net.s.ownerA, createdBy: "Owner A" }))
      .rejects.toThrow(/product list/);
    const ok = await captureLead(lead({ mobile: "9400000002", interestedModel: "city" }), { scope: net.s.ownerA, createdBy: "Owner A" });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: ok.id } })).interestedModel).toBe("City");
    const web = await captureLead(lead({ mobile: "9400000003", interestedModel: "Rocket" }), { scope: null, createdBy: "Website", channel: "WEBSITE" });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: web.id } })).interestedModel).toBe("Rocket");
  });

  it("the model can be set or changed later, and the change shows in history", async () => {
    const net = await network();
    const r = await captureLead(lead({ mobile: "9400000004", interestedModel: null }), { scope: net.s.ownerA, createdBy: "Owner A" });
    await expect(updateLead(net.s.ownerA, r.id, { interestedModel: "Rocket" })).rejects.toThrow(/product list/);
    await updateLead(net.s.ownerA, r.id, { interestedModel: "Cargo" });
    await updateLead(net.s.ownerA, r.id, { interestedModel: "Pro" });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).interestedModel).toBe("Pro");
    const titles = (await leadHistory(net.s.ownerA, r.id)).map((h) => h.title);
    expect(titles).toContain("Model: not set → Cargo");
    expect(titles).toContain("Model: Cargo → Pro");
  });

  it("CSV import flags a model that isn't on the product list", async () => {
    const net = await network();
    const csv = "name,mobile,email,pin_code,model\nAsha,9400000005,a@x.in,411001,City\nRavi,9400000006,r@x.in,411001,Rocket\n";
    const res = await importDirectCustomers(net.s.ownerA, { csv, dryRun: true });
    expect(res.rows.map((x) => x.status)).toEqual(["ready", "error"]);
    expect(res.rows[1].reason).toMatch(/Rocket/);
  });
});

describe("Basic follow-ups with call recordings", () => {
  beforeEach(resetDb);

  it("done saves what happened, who did it and the recording — and history plays it", async () => {
    const net = await network();
    const r = await captureLead(lead({ mobile: "9400000007" }), { scope: null, createdBy: "Website" });
    await respondToAssignment(net.s.ownerA, r.id, { accept: true });
    const customerId = (await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).customerId;
    await createFollowUp(net.s.ownerA, { leadId: r.id, customerId, type: "Call", scheduledAt: new Date(Date.now() + 3600_000).toISOString() });
    const fu = await prisma.followUp.findFirstOrThrow({ where: { leadId: r.id } });

    await expect(updateFollowUp(net.s.ownerA, fu.id, { action: "complete", outcome: "x", recordingUrl: "javascript:alert(1)" })).rejects.toThrow();
    await updateFollowUp(net.s.ownerA, fu.id, { action: "complete", outcome: "Wants a test drive Saturday", recordingUrl: "/documents/call-1.mp3" });
    const done = await prisma.followUp.findUniqueOrThrow({ where: { id: fu.id } });
    expect(done).toMatchObject({ status: "COMPLETED", outcome: "Wants a test drive Saturday", recordingUrl: "/documents/call-1.mp3", completedBy: "Owner A" });

    const entry = (await leadHistory(net.s.ownerA, r.id)).find((h) => h.id === `fu-done-${fu.id}`);
    expect(entry).toMatchObject({ detail: "Wants a test drive Saturday", by: "Owner A", recordingUrl: "/documents/call-1.mp3" });
  });
});
