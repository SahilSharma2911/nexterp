/**
 * Seed opening stock for the Seeka City EV work-order walkthrough.
 *
 * Stocks the three BOM-SEEKA-V1 components into Main Store so a manager can
 * exercise all four conditions on a Work Order:
 *   - Build full    → enough stock, produce the whole plan
 *   - Build less     → produce fewer than planned, leftover stays in store
 *   - Shortage       → Controller is deliberately short (6) so a plan for 10 flags it
 *   - Damaged unit   → record good + damaged on "Record production"
 *
 * Idempotent-ish: tops each component up to the target on-hand. Safe to re-run.
 * Run:  npx tsx scripts/seed-wo-demo.ts
 */
import "dotenv/config";
import { prisma } from "../lib/prisma";
import { postStockLedger } from "../lib/stock-ledger";

let MAIN_STORE = ""; // resolved to a real warehouse in main()

// Target on-hand per component. Controller is intentionally short.
const TARGETS: Record<string, { qty: number; rate: number }> = {
  "DEMO-BATT": { qty: 15, rate: 22000 },
  "DEMO-FRAME": { qty: 15, rate: 4000 },
  "DEMO-CTRL": { qty: 6, rate: 2500 },
};

async function main() {
  // Resolve a real stores warehouse (the hardcoded id was author-DB-specific).
  const wh =
    (await prisma.warehouse.findFirst({ where: { warehouseName: "Main Store" } })) ??
    (await prisma.warehouse.findFirst({ where: { warehouseType: "Stores" } })) ??
    (await prisma.warehouse.findFirst());
  if (!wh) throw new Error("No warehouse found — run `npm run seed:dms` first.");
  MAIN_STORE = wh.id;

  for (const [itemCode, { qty, rate }] of Object.entries(TARGETS)) {
    const item = await prisma.item.findUnique({ where: { itemCode } });
    if (!item) {
      console.log(`! ${itemCode} not found — skipping`);
      continue;
    }
    // Give each component a Default Warehouse (Main Store) so a Work Order knows
    // where to pull it from — the Work Order no longer asks for a source.
    if (item.defaultWarehouseId !== MAIN_STORE) {
      await prisma.item.update({
        where: { id: item.id },
        data: { defaultWarehouseId: MAIN_STORE },
      });
      console.log(`  ${itemCode}: default warehouse → Main Store`);
    }
    const bin = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: item.id, warehouseId: MAIN_STORE } },
    });
    const current = bin?.actualQty ?? 0;
    const delta = qty - current;
    if (delta <= 0) {
      console.log(`= ${itemCode}: already ${current} (target ${qty}) — no change`);
      continue;
    }
    await prisma.$transaction(async (tx) => {
      await postStockLedger(tx, {
        itemId: item.id,
        warehouseId: MAIN_STORE,
        actualQty: delta,
        incomingRate: rate,
        voucherType: "Opening Stock",
        voucherNo: `OPEN-WO-DEMO-${itemCode}`,
        postingAt: new Date(),
      });
    });
    console.log(`+ ${itemCode}: ${current} → ${qty} @ ₹${rate}`);
  }

  console.log("\nMain Store balances now:");
  const rows = await prisma.bin.findMany({
    where: {
      warehouseId: MAIN_STORE,
      item: { itemCode: { in: Object.keys(TARGETS) } },
    },
    include: { item: { select: { itemCode: true, itemName: true } } },
  });
  for (const r of rows) {
    console.log(`  ${r.item.itemCode.padEnd(11)} ${String(r.actualQty).padStart(4)}  @ ₹${r.valuationRate}`);
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
