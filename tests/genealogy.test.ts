import { describe, it, expect, beforeEach } from "vitest";
import { createBom } from "@/lib/services/bom";
import {
  recordWorkOrderGenealogy,
  getGenealogyByFinished,
  getGenealogyByComponent,
  getWorkOrderGenealogy,
} from "@/lib/services/genealogy";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse } from "./helpers";

async function setup(suffix: string) {
  const fg = await makeItem(`GEN-FG-${suffix}`, 0);
  const comp = await prisma.item.create({
    data: { itemCode: `GEN-C-${suffix}`, itemName: "Battery", hasSerialNo: true },
  });
  const { id: bomId } = await createBom({
    itemId: fg.id,
    quantity: 1,
    remarks: "",
    items: [{ itemId: comp.id, qty: 1, rate: 100 }],
  });
  const wo = await prisma.workOrder.create({
    data: {
      name: `WO-GEN-${suffix}`,
      productionItemId: fg.id,
      bomId,
      qty: 1,
    },
  });
  const wh = await makeWarehouse(`GEN-WH-${suffix}`);
  await prisma.serialNo.createMany({
    data: [
      { itemId: comp.id, serialNo: "BAT-1", warehouseId: wh.id, status: "IN_STOCK" },
      { itemId: comp.id, serialNo: "BAT-2", warehouseId: wh.id, status: "IN_STOCK" },
    ],
  });
  return { fg, comp, wo };
}

describe("serial genealogy (P1-3 · §13.3)", () => {
  beforeEach(resetDb);

  it("links a component serial to the finished VIN and marks it INSTALLED", async () => {
    const { comp, wo } = await setup("A");
    await recordWorkOrderGenealogy(wo.id, {
      finishedSerial: "VIN-A",
      components: [{ itemId: comp.id, serial: "BAT-1" }],
    });

    const chain = await getGenealogyByFinished("VIN-A");
    expect(chain).toHaveLength(1);
    expect(chain[0].componentSerial).toBe("BAT-1");
    expect(chain[0].componentStatus).toBe("INSTALLED");

    const sn = await prisma.serialNo.findFirst({
      where: { itemId: comp.id, serialNo: "BAT-1" },
    });
    expect(sn!.status).toBe("INSTALLED");
  });

  it("reverse lookup finds which VIN a component is in", async () => {
    const { comp, wo } = await setup("B");
    await recordWorkOrderGenealogy(wo.id, {
      finishedSerial: "VIN-B",
      components: [{ itemId: comp.id, serial: "BAT-1" }],
    });
    const rev = await getGenealogyByComponent("BAT-1");
    expect(rev).toHaveLength(1);
    expect(rev[0].finishedSerial).toBe("VIN-B");
  });

  it("won't install a component serial twice", async () => {
    const { comp, wo } = await setup("C");
    await recordWorkOrderGenealogy(wo.id, {
      finishedSerial: "VIN-C",
      components: [{ itemId: comp.id, serial: "BAT-1" }],
    });
    await expect(
      recordWorkOrderGenealogy(wo.id, {
        finishedSerial: "VIN-C2",
        components: [{ itemId: comp.id, serial: "BAT-1" }],
      }),
    ).rejects.toThrow(/already installed/i);
  });

  it("rejects a component serial that isn't in stock", async () => {
    const { comp, wo } = await setup("D");
    await expect(
      recordWorkOrderGenealogy(wo.id, {
        finishedSerial: "VIN-D",
        components: [{ itemId: comp.id, serial: "BAT-NOPE" }],
      }),
    ).rejects.toThrow(/isn't registered/i);
  });

  it("groups a work order's finished units with their components", async () => {
    const { comp, wo } = await setup("E");
    await recordWorkOrderGenealogy(wo.id, {
      finishedSerial: "VIN-E",
      components: [
        { itemId: comp.id, serial: "BAT-1" },
        { itemId: comp.id, serial: "BAT-2" },
      ],
    });
    const units = await getWorkOrderGenealogy(wo.id);
    expect(units).toHaveLength(1);
    expect(units[0].finishedSerial).toBe("VIN-E");
    expect(units[0].components).toHaveLength(2);
  });
});
