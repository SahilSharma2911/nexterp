import { describe, it, expect, beforeEach } from "vitest";
import {
  createPdi,
  getPdi,
  updatePdiItem,
  setPdiSignoff,
  addPdiDefect,
  updatePdiDefect,
} from "@/lib/services/pdi";
import { SIGNOFF_ROLES } from "@/modules/dms/pdi/schema";
import { prisma } from "@/lib/prisma";
import { resetDb, makeVehicle } from "./helpers";

// Mark every checklist item PASS and sign every role — the two conditions that
// together drive a PDI to SIGNED_OFF.
async function passAll(pdiId: string) {
  const d = await getPdi(pdiId);
  for (const it of d!.items) {
    await updatePdiItem(it.id, { status: "PASS" });
  }
  for (const role of SIGNOFF_ROLES) {
    await setPdiSignoff(pdiId, { role, signed: true });
  }
}

describe("PDI workspace", () => {
  beforeEach(resetDb);

  it("seeds the template checklist + sign-off roles on create", async () => {
    const v = await makeVehicle("PDI-V-1");
    const { id } = await createPdi({ vehicleId: v.id, inspector: "Ravi" });
    const d = await getPdi(id);
    expect(d).not.toBeNull();
    expect(d!.status).toBe("SCHEDULED");
    expect(d!.items.length).toBeGreaterThan(10);
    expect(d!.signoffs).toHaveLength(SIGNOFF_ROLES.length);
    expect(d!.signoffs.every((s) => !s.signed)).toBe(true);
    expect(d!.progress).toBe(0);
    // name is PDI-<year>-00001
    expect(d!.name).toMatch(/^PDI-\d{4}-00001$/);
  });

  it("advances to IN_PROGRESS and tracks progress as items are marked", async () => {
    const v = await makeVehicle("PDI-V-2");
    const { id } = await createPdi({ vehicleId: v.id });
    const before = await getPdi(id);
    await updatePdiItem(before!.items[0].id, { status: "PASS" });
    const after = await getPdi(id);
    expect(after!.status).toBe("IN_PROGRESS");
    expect(after!.passCount).toBe(1);
    expect(after!.progress).toBeGreaterThan(0);
  });

  it("marks FAILED when all items decided but one fails", async () => {
    const v = await makeVehicle("PDI-V-3");
    const { id } = await createPdi({ vehicleId: v.id });
    const d = await getPdi(id);
    for (let i = 0; i < d!.items.length; i++) {
      await updatePdiItem(d!.items[i].id, {
        status: i === 0 ? "FAIL" : "PASS",
      });
    }
    const out = await getPdi(id);
    expect(out!.status).toBe("FAILED");
    expect(out!.failCount).toBe(1);
  });

  it("signs off a fully-passed PDI and advances the vehicle to PDI_DONE", async () => {
    const v = await makeVehicle("PDI-V-4", { status: "AT_DEALER" });
    const { id } = await createPdi({ vehicleId: v.id });
    await passAll(id);

    const out = await getPdi(id);
    expect(out!.status).toBe("SIGNED_OFF");
    expect(out!.signedCount).toBe(SIGNOFF_ROLES.length);

    const veh = await prisma.vehicle.findUnique({ where: { id: v.id } });
    expect(veh!.status).toBe("PDI_DONE");
  });

  it("does not advance a vehicle that isn't AT_DEALER", async () => {
    const v = await makeVehicle("PDI-V-5", { status: "IN_STOCK" });
    const { id } = await createPdi({ vehicleId: v.id });
    await passAll(id);
    const out = await getPdi(id);
    expect(out!.status).toBe("SIGNED_OFF");
    const veh = await prisma.vehicle.findUnique({ where: { id: v.id } });
    expect(veh!.status).toBe("IN_STOCK");
  });

  it("revoking a sign-off drops it back out of SIGNED_OFF", async () => {
    const v = await makeVehicle("PDI-V-6", { status: "AT_DEALER" });
    const { id } = await createPdi({ vehicleId: v.id });
    await passAll(id);
    expect((await getPdi(id))!.status).toBe("SIGNED_OFF");

    await setPdiSignoff(id, { role: SIGNOFF_ROLES[0], signed: false });
    const out = await getPdi(id);
    expect(out!.status).toBe("IN_PROGRESS");
    expect(out!.signedCount).toBe(SIGNOFF_ROLES.length - 1);
  });

  it("tracks open defects and clears them when resolved", async () => {
    const v = await makeVehicle("PDI-V-7");
    const { id } = await createPdi({ vehicleId: v.id });
    const { id: defectId } = await addPdiDefect(id, {
      title: "Scratch on left panel",
      severity: "HIGH",
    });
    expect((await getPdi(id))!.openDefects).toBe(1);

    await updatePdiDefect(defectId, { status: "RESOLVED" });
    const out = await getPdi(id);
    expect(out!.openDefects).toBe(0);
    expect(out!.defects[0].resolvedAt).not.toBeNull();
  });
});
