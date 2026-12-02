import { describe, it, expect, beforeEach } from "vitest";
import {
  createHandover,
  getVehicleHandover,
  updateHandoverDetails,
  updateHandoverItem,
  signHandover,
  completeHandover,
} from "@/lib/services/handover";
import { prisma } from "@/lib/prisma";
import { resetDb, makeVehicle } from "./helpers";

// Walk a handover to the point where every check is done + signed.
async function makeReady(vin: string) {
  const v = await makeVehicle(vin, { status: "PDI_DONE" });
  const { id } = await createHandover(v.id, { customerName: "Asha Rao" });
  const h = await getVehicleHandover(v.id);
  for (const it of h!.items) {
    await updateHandoverItem(it.id, { done: true });
  }
  await signHandover(id, { customerSignedName: "Asha Rao" });
  return { vehicleId: v.id, handoverId: id };
}

describe("Handover (delivery)", () => {
  beforeEach(resetDb);

  it("starts only when the vehicle has passed PDI", async () => {
    const v = await makeVehicle("HO-V-1", { status: "AT_DEALER" });
    await expect(createHandover(v.id, {})).rejects.toThrow(/PDI/i);
  });

  it("seeds the handover checklist", async () => {
    const v = await makeVehicle("HO-V-2", { status: "PDI_DONE" });
    await createHandover(v.id, { customerName: "Buyer" });
    const h = await getVehicleHandover(v.id);
    expect(h!.status).toBe("PENDING");
    expect(h!.items.length).toBeGreaterThan(8);
    expect(h!.name).toMatch(/^HO-\d{4}-00001$/);
    expect(h!.progress).toBe(0);
  });

  it("is idempotent — a second start returns the open handover", async () => {
    const v = await makeVehicle("HO-V-3", { status: "PDI_DONE" });
    const a = await createHandover(v.id, {});
    const b = await createHandover(v.id, {});
    expect(b.id).toBe(a.id);
  });

  it("won't complete with checks pending", async () => {
    const v = await makeVehicle("HO-V-4", { status: "PDI_DONE" });
    const { id } = await createHandover(v.id, { customerName: "Buyer" });
    await signHandover(id, { customerSignedName: "Buyer" });
    await expect(completeHandover(id)).rejects.toThrow(/remaining/i);
  });

  it("won't complete without a customer sign-off", async () => {
    const v = await makeVehicle("HO-V-5", { status: "PDI_DONE" });
    const { id } = await createHandover(v.id, { customerName: "Buyer" });
    const h = await getVehicleHandover(v.id);
    for (const it of h!.items) await updateHandoverItem(it.id, { done: true });
    await expect(completeHandover(id)).rejects.toThrow(/sign-off/i);
  });

  it("won't complete without a customer name", async () => {
    const v = await makeVehicle("HO-V-6", { status: "PDI_DONE" });
    const { id } = await createHandover(v.id, {});
    const h = await getVehicleHandover(v.id);
    for (const it of h!.items) await updateHandoverItem(it.id, { done: true });
    // sign-off sets a name, so clear the customer name afterwards
    await signHandover(id, { customerSignedName: "X" });
    await updateHandoverDetails(id, { customerName: null });
    await expect(completeHandover(id)).rejects.toThrow(/customer name/i);
  });

  it("completes a ready handover → vehicle DELIVERED + warranty activated", async () => {
    const { vehicleId, handoverId } = await makeReady("HO-V-7");
    await completeHandover(handoverId);

    const h = await getVehicleHandover(vehicleId);
    expect(h!.status).toBe("COMPLETED");
    expect(h!.completedAt).not.toBeNull();

    const veh = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
    expect(veh!.status).toBe("DELIVERED");
    expect(veh!.customerName).toBe("Asha Rao");

    const warranties = await prisma.warranty.count({ where: { vehicleId } });
    expect(warranties).toBeGreaterThan(0);
  });

  it("can't complete twice", async () => {
    const { handoverId } = await makeReady("HO-V-8");
    await completeHandover(handoverId);
    await expect(completeHandover(handoverId)).rejects.toThrow(/not open/i);
  });
});
