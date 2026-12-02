import { describe, it, expect, beforeEach } from "vitest";
import {
  createGatePass,
  getGatePass,
  listVehicleGatePasses,
  updateGatePassItem,
  arriveGatePass,
  cancelGatePass,
} from "@/lib/services/gate-pass";
import { prisma } from "@/lib/prisma";
import { resetDb, makeVehicle } from "./helpers";

function allocated(vin: string) {
  return makeVehicle(vin, { status: "ALLOCATED" });
}

describe("Gate Pass (transport)", () => {
  beforeEach(resetDb);

  it("dispatching creates a gate pass and moves the vehicle to IN_TRANSIT", async () => {
    const v = await allocated("GP-V-1");
    const { id } = await createGatePass(v.id, {
      transporter: "BlueDart",
      destination: "Pune",
    });
    const gp = await getGatePass(id);
    expect(gp!.status).toBe("IN_TRANSIT");
    expect(gp!.transporter).toBe("BlueDart");
    expect(gp!.dispatchedAt).not.toBeNull();
    // seeds both phases of the condition checklist
    expect(gp!.dispatchTotal).toBeGreaterThan(3);
    expect(gp!.arrivalTotal).toBe(gp!.dispatchTotal);
    expect(gp!.name).toMatch(/^GP-\d{4}-00001$/);

    const veh = await prisma.vehicle.findUnique({ where: { id: v.id } });
    expect(veh!.status).toBe("IN_TRANSIT");
  });

  it("refuses to dispatch a vehicle that isn't allocated", async () => {
    const v = await makeVehicle("GP-V-2", { status: "IN_STOCK" });
    await expect(createGatePass(v.id, {})).rejects.toThrow(/allocated/i);
  });

  it("marking arrived advances the vehicle to AT_DEALER", async () => {
    const v = await allocated("GP-V-3");
    const { id } = await createGatePass(v.id, {});
    await arriveGatePass(id, { receivedBy: "Store Manager" });
    const gp = await getGatePass(id);
    expect(gp!.status).toBe("ARRIVED");
    expect(gp!.receivedBy).toBe("Store Manager");
    expect(gp!.arrivedAt).not.toBeNull();

    const veh = await prisma.vehicle.findUnique({ where: { id: v.id } });
    expect(veh!.status).toBe("AT_DEALER");
  });

  it("can't arrive a gate pass that isn't in transit", async () => {
    const v = await allocated("GP-V-4");
    const { id } = await createGatePass(v.id, {});
    await arriveGatePass(id, {});
    await expect(arriveGatePass(id, {})).rejects.toThrow(/in-transit/i);
  });

  it("cancelling an in-transit pass reverts the vehicle to ALLOCATED", async () => {
    const v = await allocated("GP-V-5");
    const { id } = await createGatePass(v.id, {});
    await cancelGatePass(id);
    const gp = await getGatePass(id);
    expect(gp!.status).toBe("CANCELLED");
    const veh = await prisma.vehicle.findUnique({ where: { id: v.id } });
    expect(veh!.status).toBe("ALLOCATED");
  });

  it("can't cancel an arrived gate pass", async () => {
    const v = await allocated("GP-V-6");
    const { id } = await createGatePass(v.id, {});
    await arriveGatePass(id, {});
    await expect(cancelGatePass(id)).rejects.toThrow(/arrived/i);
  });

  it("tracks condition checks and counts damage", async () => {
    const v = await allocated("GP-V-7");
    const { id } = await createGatePass(v.id, {});
    const gp = await getGatePass(id);
    const firstDispatch = gp!.dispatchItems[0];
    await updateGatePassItem(firstDispatch.id, { status: "FAIL", note: "scratch" });
    const after = await getGatePass(id);
    expect(after!.damageCount).toBe(1);
    expect(after!.dispatchChecked).toBe(1);
  });

  it("lists a vehicle's gate passes newest-first", async () => {
    const v = await allocated("GP-V-8");
    const { id } = await createGatePass(v.id, {});
    await cancelGatePass(id); // back to ALLOCATED
    await createGatePass(v.id, {}); // second pass
    const rows = await listVehicleGatePasses(v.id);
    expect(rows).toHaveLength(2);
    expect(rows[0].name).toMatch(/00002$/);
  });
});
