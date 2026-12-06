/**
 * Adds a serial-genealogy demo record to the latest demo work order:
 * registers a serial for a few components, then links them to a finished VIN.
 * Run after seed-flow-demo.ts.
 */
import { prisma } from "../lib/prisma";
import { recordWorkOrderGenealogy } from "../lib/services/genealogy";

async function main() {
  const scooter = await prisma.item.findUnique({ where: { itemCode: "DEMO-SCOOTER" } });
  if (!scooter) {
    console.log("⚠️  Run seed-mrp-demo + seed-flow-demo first.");
    return;
  }
  const wo = await prisma.workOrder.findFirst({
    where: { productionItemId: scooter.id },
    orderBy: { createdAt: "desc" },
    include: { items: { include: { item: true } } },
  });
  if (!wo) {
    console.log("⚠️  No demo work order found.");
    return;
  }
  if ((await prisma.serialGenealogy.count({ where: { workOrderId: wo.id } })) > 0) {
    console.log("✅ Genealogy demo already present.");
    return;
  }

  const wh = await prisma.warehouse.findFirst({ where: { warehouseName: "Main Store" } });
  // Register one in-stock serial for the first three components, then install them.
  const comps = wo.items.slice(0, 3);
  const components: { itemId: string; serial: string }[] = [];
  for (const c of comps) {
    const serial = `${c.item.itemCode}-SN-${1000 + components.length}`;
    await prisma.serialNo.upsert({
      where: { itemId_serialNo: { itemId: c.itemId, serialNo: serial } },
      update: { status: "IN_STOCK" },
      create: {
        serialNo: serial,
        itemId: c.itemId,
        warehouseId: wh?.id ?? null,
        status: "IN_STOCK",
      },
    });
    components.push({ itemId: c.itemId, serial });
  }

  await recordWorkOrderGenealogy(
    wo.id,
    { finishedSerial: "SEEKA-VIN-DEMO-001", components },
    "demo@seeka.test",
  );
  console.log(
    `✅ Genealogy: VIN SEEKA-VIN-DEMO-001 ← ${components
      .map((c) => c.serial)
      .join(", ")}`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
