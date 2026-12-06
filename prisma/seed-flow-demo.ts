/**
 * Flow demo seed — populates the NEW end-to-end entities on top of the MRP demo
 * so every screen has real data: Purchase Requisition, Build Requests
 * (dealer/distributor → production), Finished Goods, and a Work Order that runs
 * reserve → issue → quality inspection → genealogy.
 *
 * Run the MRP demo first:  npx tsx prisma/seed-mrp-demo.ts
 * Then:                    npx tsx prisma/seed-flow-demo.ts
 */
import { prisma } from "../lib/prisma";
import { postStockLedger } from "../lib/stock-ledger";
import { createRequisitionFromPlanRun } from "../lib/services/purchase-requisition";
import {
  createAllocationRequest,
  sendRequestToProduction,
} from "../lib/services/allocation";
import {
  createWorkOrder,
  releaseWorkOrder,
  issueWorkOrderMaterials,
  receiveWorkOrderFG,
} from "../lib/services/work-order";
import { recordWorkOrderGenealogy } from "../lib/services/genealogy";

async function stockIn(itemId: string, warehouseId: string, qty: number, rate: number) {
  await prisma.$transaction(async (tx) => {
    await postStockLedger(tx, {
      itemId,
      warehouseId,
      actualQty: qty,
      incomingRate: rate,
      voucherType: "Opening",
      voucherNo: "FLOW-DEMO",
      postingAt: new Date(),
    });
  });
}

async function main() {
  const scooter = await prisma.item.findUnique({ where: { itemCode: "DEMO-SCOOTER" } });
  const wh = await prisma.warehouse.findFirst({ where: { warehouseName: "Main Store" } });
  const bom = scooter
    ? await prisma.bom.findFirst({
        where: { itemId: scooter.id, approvalStatus: "APPROVED" },
      })
    : null;
  const run = await prisma.materialPlanRun.findFirst({ orderBy: { createdAt: "desc" } });
  if (!scooter || !wh || !bom || !run) {
    console.log("⚠️  Run `npx tsx prisma/seed-mrp-demo.ts` first.");
    return;
  }
  if ((await prisma.purchaseRequisition.count()) > 0) {
    console.log("✅ Flow demo already present.");
    return;
  }

  // 1) Purchase Requisition raised from the saved material plan ------------------
  const req = await createRequisitionFromPlanRun(run.id, "demo@seeka.test");
  console.log(`   • Purchase Requisition: ${req.name} (${req.itemCount} items)`);

  // 2) Finished Goods — mark the scooter a finished good + stock finished units --
  await prisma.item.update({
    where: { id: scooter.id },
    data: { operationalType: "FINISHED_GOOD", salesRate: 85000 },
  });
  const showroom =
    (await prisma.warehouse.findFirst({ where: { warehouseName: "Akluj Showroom" } })) ??
    (await prisma.warehouse.create({ data: { warehouseName: "Akluj Showroom" } }));
  await stockIn(scooter.id, wh.id, 8, 36300);
  await stockIn(scooter.id, showroom.id, 4, 36300);
  console.log("   • Finished Goods: 12 scooters (8 Main Store · 4 Akluj Showroom)");

  // 3) Build Requests — dealer + distributor demand handed to production ---------
  const dealers = await prisma.dealer.findMany({ take: 2, orderBy: { name: "asc" } });
  if (dealers[1]) {
    await prisma.dealer.update({
      where: { id: dealers[1].id },
      data: { partyType: "DISTRIBUTOR" },
    });
  }
  const r1 = await createAllocationRequest({
    dealerId: dealers[0].id,
    model: "E-Scooter City",
    variant: "Silver",
    qty: 20,
    priority: 1,
    note: "Festival season demand",
  });
  const r2 = await createAllocationRequest({
    dealerId: (dealers[1] ?? dealers[0]).id,
    model: "E-Scooter City",
    variant: "Black",
    qty: 15,
    priority: 2,
    note: "Distributor stocking order",
  });
  await prisma.allocationRequest.update({
    where: { id: r2.id },
    data: { qtyAllocated: 5, status: "PARTIAL" },
  });
  await sendRequestToProduction(r1.id);
  await sendRequestToProduction(r2.id);
  console.log("   • Build Requests: 2 sent to Production (1 dealer, 1 distributor)");

  // 4) Work Order — reserve → issue → quality inspection → genealogy -------------
  const comps = await prisma.bomItem.findMany({
    where: { bomId: bom.id },
    include: { item: true },
  });
  for (const c of comps) {
    await stockIn(c.itemId, wh.id, Math.ceil(c.qty * 6), Number(c.rate));
  }
  const wo = await createWorkOrder({
    bomId: bom.id,
    qty: 5,
    sourceWarehouseId: wh.id,
    fgWarehouseId: wh.id,
    useMultiLevelBom: false,
  });
  await releaseWorkOrder(wo.id);
  await issueWorkOrderMaterials(wo.id);
  await receiveWorkOrderFG(wo.id, 4, 1); // 4 pass QC, 1 rejected
  await recordWorkOrderGenealogy(
    wo.id,
    {
      finishedSerial: "SEEKA-VIN-DEMO-001",
      components: comps.slice(0, 3).map((c, i) => ({
        itemId: c.itemId,
        serial: `${c.item.itemCode}-SN-${1000 + i}`,
      })),
    },
    "demo@seeka.test",
  );
  console.log(`   • Work Order: ${wo.name} — 4 accepted, 1 rejected (QC), 1 VIN genealogy`);

  console.log("✅ Flow demo seeded.");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
