import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead } from "@/lib/services/crm-leads";
import { getRoutingSettings, saveRoutingSettings } from "@/lib/services/crm-routing-settings";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// Lead routing across several dealers on one PIN: scored by default, the old
// primary-first rule on request; settings are central-only.

const web = { scope: null, createdBy: "Website", channel: "WEBSITE" as const };
const W = { capacity: 30, conversion: 25, speed: 20, fairShare: 15, primary: 10 };

describe("Lead routing settings", () => {
  beforeEach(resetDb);

  it("only central changes them; weights must add up to 100", async () => {
    const net = await network();
    expect(await getRoutingSettings(net.s.central)).toMatchObject({ mode: "SCORE", weights: W, fairCapPct: 60 });
    await expect(getRoutingSettings(net.s.ownerA)).rejects.toThrow(/central/);
    await expect(saveRoutingSettings(net.s.ownerA, { mode: "PRIMARY", weights: W, fairCapPct: 60 })).rejects.toThrow(/central/);
    await expect(saveRoutingSettings(net.s.central, { mode: "SCORE", weights: { ...W, primary: 20 }, fairCapPct: 60 })).rejects.toThrow(/add up to 100/);
    const saved = await saveRoutingSettings(net.s.central, { mode: "SCORE", weights: { ...W, capacity: 20, primary: 20 }, fairCapPct: 50 });
    expect(saved).toMatchObject({ weights: { capacity: 20, primary: 20 }, fairCapPct: 50, updatedBy: "Central" });
  });

  it("scored routing spreads a busy PIN's leads instead of filling the primary, and says why", async () => {
    await network(); // dealers A (primary) and B serve 411001
    const to: string[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await captureLead(lead({ mobile: `95000000${10 + i}` }), web);
      to.push((await prisma.lead.findUniqueOrThrow({ where: { id: r.id }, select: { dealer: { select: { code: true } } } })).dealer!.code);
    }
    expect(to[0]).toBe("DLR-A"); // equal history: the primary edge decides
    expect(to.filter((d) => d === "DLR-B").length).toBeGreaterThanOrEqual(2);
    const reasons = await prisma.leadAssignment.findMany({ where: { type: "AUTO" }, select: { reason: true } });
    expect(reasons.some((r) => /Scored \d+\/100/.test(r.reason ?? ""))).toBe(true);
  });

  it("primary-first mode keeps the old rule", async () => {
    const net = await network();
    await saveRoutingSettings(net.s.central, { mode: "PRIMARY", weights: W, fairCapPct: 60 });
    for (let i = 0; i < 4; i++) await captureLead(lead({ mobile: `95000000${30 + i}` }), web);
    expect(await prisma.lead.count({ where: { dealerId: net.dealerB.id } })).toBe(0);
  });
});
