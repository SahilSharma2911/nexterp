/**
 * Additive demo for BOM · Material Planning · (feeds) Production/Work Orders.
 *
 * Adds ONE e-scooter BOM, component stock, an approved supplier and an incoming
 * PO — tuned so a plan for 50 units shows all three states (Available / Await
 * receipt / Purchase). Nothing is deleted; safe to re-run (it bails if already
 * seeded). Remove later with:  npm run seed:mrp-demo -- --clean
 *
 * Run:  npm run seed:mrp-demo
 */
import "dotenv/config";
import { prisma } from "../lib/prisma";
import { postStockLedger } from "../lib/stock-ledger";
import {
  createBom,
  submitBomForApproval,
  approveBom,
} from "../lib/services/bom";
import { saveMaterialPlanRun } from "../lib/services/material-planning";
import { createProductionPlan } from "../lib/services/production-plans";
import { createSupplier, approveSupplier } from "../lib/services/suppliers";
import { addSupplierItem } from "../lib/services/supplier-items";
import {
  createPurchaseOrder,
  submitPurchaseOrder,
  approvePurchaseOrder,
} from "../lib/services/purchase-order";
import { emptySupplier } from "../features/suppliers/schema";

const PREFIX = "DEMO-";

async function upsertItem(
  itemCode: string,
  itemName: string,
  valuationRate: number,
) {
  return prisma.item.upsert({
    where: { itemCode },
    update: { itemName, valuationRate },
    create: { itemCode, itemName, stockUom: "Nos", valuationRate },
  });
}

async function stockIn(
  itemId: string,
  warehouseId: string,
  qty: number,
  rate: number,
) {
  await prisma.$transaction(async (tx) => {
    await postStockLedger(tx, {
      itemId,
      warehouseId,
      actualQty: qty,
      incomingRate: rate,
      voucherType: "Opening Stock",
      voucherNo: `OPEN-${PREFIX}`,
      postingAt: new Date(),
    });
  });
}

async function clean() {
  const items = await prisma.item.findMany({
    where: { itemCode: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = items.map((i) => i.id);
  await prisma.materialPlanRun.deleteMany({
    where: { finishedItemCode: { startsWith: PREFIX } },
  });
  // Plan (cascades its lines) → work orders (by the demo BOMs) → BOMs.
  await prisma.productionPlan.deleteMany({
    where: { items: { some: { itemId: { in: ids } } } },
  });
  const demoBoms = await prisma.bom.findMany({
    where: { itemId: { in: ids } },
    select: { id: true },
  });
  await prisma.workOrder.deleteMany({
    where: { bomId: { in: demoBoms.map((b) => b.id) } },
  });
  await prisma.bom.deleteMany({ where: { itemId: { in: ids } } });
  await prisma.purchaseOrder.deleteMany({
    where: { remarks: { contains: "[mrp-demo]" } },
  });
  await prisma.supplier.deleteMany({
    where: { supplierName: "Volt Components Pvt Ltd (demo)" },
  });
  // ledger + bins for demo items
  await prisma.stockLedgerEntry.deleteMany({ where: { itemId: { in: ids } } });
  await prisma.bin.deleteMany({ where: { itemId: { in: ids } } });
  await prisma.item.deleteMany({ where: { id: { in: ids } } });
  console.log("🧹 Removed the MRP demo data.");
}

async function main() {
  if (process.argv.includes("--clean")) {
    await clean();
    return;
  }

  // Warehouse (reuse "Main Store" if it exists).
  const wh =
    (await prisma.warehouse.findFirst({ where: { warehouseName: "Main Store" } })) ??
    (await prisma.warehouse.create({ data: { warehouseName: "Main Store" } }));

  // Finished good + components.
  const scooter = await upsertItem(`${PREFIX}SCOOTER`, "E-Scooter City (Demo)", 0);
  const motor = await upsertItem(`${PREFIX}MOTOR`, "BLDC Hub Motor 1200W", 6000);
  const battery = await upsertItem(`${PREFIX}BATT`, "Li-ion Battery 60V 30Ah", 22000);
  const frame = await upsertItem(`${PREFIX}FRAME`, "Scooter Frame & Body", 4000);
  const tyre = await upsertItem(`${PREFIX}TYRE`, "Tubeless Tyre 90/90-12", 900);
  const ctrl = await upsertItem(`${PREFIX}CTRL`, "Motor Controller", 2500);

  // Already seeded? (an approved BOM exists for the scooter) → bail.
  const existing = await prisma.bom.findFirst({ where: { itemId: scooter.id } });
  if (existing) {
    console.log(
      "✅ MRP demo already present. Re-run with `-- --clean` first to reset it.",
    );
    return;
  }

  // ---- BOM: recipe for 1 scooter (battery carries 2% scrap) ----
  const { id: bomId } = await createBom({
    itemId: scooter.id,
    quantity: 1,
    remarks: "Demo BOM for the MRP walkthrough",
    items: [
      { itemId: motor.id, qty: 1, rate: 6000 },
      { itemId: battery.id, qty: 1, rate: 22000 },
      { itemId: frame.id, qty: 1, rate: 4000 },
      { itemId: tyre.id, qty: 2, rate: 900 },
      { itemId: ctrl.id, qty: 1, rate: 2500 },
    ],
  });
  await submitBomForApproval(bomId);
  await approveBom(bomId, "demo@seeka.test");

  // ---- Stock, tuned for a build of 50 ----
  await stockIn(motor.id, wh.id, 60, 6000); // enough     → Available
  await stockIn(ctrl.id, wh.id, 50, 2500); // exactly 50  → Available
  await stockIn(frame.id, wh.id, 40, 4000); // short 10    → Await receipt (PO below)
  await stockIn(battery.id, wh.id, 10, 22000); // very short → Purchase
  await stockIn(tyre.id, wh.id, 30, 900); // very short   → Purchase

  // ---- Approved supplier for the short items (so Create-draft-POs works) ----
  const sup = await createSupplier({
    ...emptySupplier,
    supplierName: "Volt Components Pvt Ltd (demo)",
    category: "Battery",
  });
  await approveSupplier(sup.id, "demo@seeka.test", "ADMIN");
  await addSupplierItem(sup.id, {
    itemId: battery.id,
    purchasePrice: 21500,
    minOrderQty: 20,
    preferred: true,
  });
  await addSupplierItem(sup.id, {
    itemId: tyre.id,
    purchasePrice: 850,
    preferred: true,
  });
  await addSupplierItem(sup.id, {
    itemId: frame.id,
    purchasePrice: 3900,
    preferred: true,
  });

  // ---- An approved, incoming PO for 20 frames → shows as "expected receipts" ----
  const po = await createPurchaseOrder(
    {
      supplierId: sup.id,
      warehouseId: wh.id,
      requiredBy: null,
      requirementSource: "Manual",
      taxPercent: null,
      remarks: "[mrp-demo] incoming frames",
      items: [{ itemId: frame.id, qty: 20, rate: 3900 }],
    },
    "demo@seeka.test",
  );
  await submitPurchaseOrder(po.id);
  await approvePurchaseOrder(po.id, "mgr@seeka.test", "ADMIN");

  // ---- Save a plan snapshot for 50 units so the Saved Plans page isn't empty ----
  await saveMaterialPlanRun({
    bomId,
    targetQty: 50,
    warehouseId: wh.id,
    runBy: "demo@seeka.test",
    note: "Demo: build 50 city scooters",
  });

  // ---- A DRAFT Production Plan to build 50 scooters (generate WOs from the UI) ----
  await createProductionPlan({
    fromDate: null,
    toDate: null,
    remarks: "Demo production plan — click Generate Work Orders",
    items: [{ itemId: scooter.id, bomId, qty: 50 }],
  });

  console.log("✅ MRP demo seeded.");
  console.log("   • Manufacturing → BOM:   'E-Scooter City (Demo)'  (approved)");
  console.log("   • Manufacturing → Material Planning: pick that BOM, qty 50");
  console.log("        Motor/Controller = Available · Frame = Await receipt · Battery/Tyre = Purchase");
  console.log("   • Material Planning → Saved plans: one snapshot (build 50)");
  console.log("        open it → 'Create draft POs' drafts a PO to Volt Components");
  console.log("   • Manufacturing → Production Plans: a DRAFT plan (build 50)");
  console.log("        open it → 'Generate Work Orders' creates a Work Order");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
