/**
 * Seeds one vehicle at EACH lifecycle stage so every situation is visible on
 * /dms/vehicles: at Seeka, allocated-to-dealer, in-transit, received-at-dealer,
 * PDI-done (ready, before sale), and delivered-to-customer.
 *
 * Run:  npm run seed:vehicle-lifecycle   (local dev DB)
 * Safe to re-run: skips any VIN that already exists.
 */
import "dotenv/config";
import { prisma } from "../lib/prisma";
import {
  allocateVehicle,
  dispatchVehicle,
  receiveVehicleAtDealer,
  recordPdi,
  deliverVehicle,
} from "../lib/services/vehicle-lifecycle";

const PDI = [
  { label: "Battery State of Health", ok: true, note: "" },
  { label: "Motor & controller", ok: true, note: "" },
  { label: "Brakes", ok: true, note: "" },
  { label: "Lights & indicators", ok: true, note: "" },
];

const STAGES = [
  { seq: "0001", target: "IN_STOCK", desc: "At Seeka warehouse — not yet allocated" },
  { seq: "0002", target: "ALLOCATED", desc: "Allocated to a dealer (still at Seeka, not dispatched)" },
  { seq: "0003", target: "IN_TRANSIT", desc: "Dispatched — in transit to the dealer" },
  { seq: "0004", target: "AT_DEALER", desc: "Received at the dealer showroom" },
  { seq: "0005", target: "PDI_DONE", desc: "PDI done — ready, before sale to the end customer" },
  { seq: "0006", target: "DELIVERED", desc: "Sold & delivered to the end customer" },
] as const;

async function main() {
  const fg = await prisma.item.findFirst({
    where: { boms: { some: {} } },
    select: { id: true, itemName: true },
  });
  const warehouse = await prisma.warehouse.findFirst({ select: { id: true, warehouseName: true } });
  const dealers = await prisma.dealer.findMany({
    where: { partyType: "DEALER" },
    select: { id: true, name: true },
  });
  if (!warehouse) throw new Error("No warehouse — run `npm run seed:dms` first.");
  if (!dealers.length) throw new Error("No dealer — run `npm run seed:dms` first.");

  const plan = await prisma.warrantyPlan.upsert({
    where: { code: "WP-STD" },
    update: {},
    create: { code: "WP-STD", name: "Standard OEM Warranty", description: "Default factory warranty" },
  });
  const by = "Lifecycle demo";
  const today = new Date().toISOString().slice(0, 10);
  const model = fg?.itemName ?? "Volt City";

  console.log(`\nModel: ${model} · warehouse: ${warehouse.warehouseName}\n`);

  for (let i = 0; i < STAGES.length; i++) {
    const s = STAGES[i];
    const vin = `MD9EVLC26A${s.seq}`;
    const existing = await prisma.vehicle.findFirst({ where: { vin }, select: { status: true } });
    if (existing) {
      console.log(`  • ${vin}  (exists, status=${existing.status}) — skipped`);
      continue;
    }
    const dealer = dealers[i % dealers.length];
    const v = await prisma.vehicle.create({
      data: {
        vin,
        itemId: fg?.id ?? null,
        model,
        variant: "Standard",
        color: ["Pearl White", "Graphite Grey", "Ocean Teal", "Midnight Blue"][i % 4],
        motorSerial: `MOT-LC-${s.seq}`,
        batterySerial: `BAT-LC-${s.seq}`,
        batterySoH: 98,
        purchaseRate: 650000,
        sellingRate: 799000,
        warehouseId: warehouse.id,
        status: "IN_STOCK",
      },
    });

    // Walk to the target stage, stopping where each stage wants.
    const t = s.target;
    if (t !== "IN_STOCK") {
      await allocateVehicle(v.id, { dealerId: dealer.id, warrantyPlanId: plan.id }, by);
      if (t !== "ALLOCATED") {
        await dispatchVehicle(
          v.id,
          { transporter: "VRL Logistics", dispatchVehicleNo: "GJ01AB1234", dispatchDate: today },
          by,
        );
        if (t !== "IN_TRANSIT") {
          await receiveVehicleAtDealer(v.id, "Unloaded at showroom", by);
          if (t !== "AT_DEALER") {
            await recordPdi(v.id, { inspector: "A. Khan", items: PDI }, by);
            if (t !== "PDI_DONE") {
              await deliverVehicle(v.id, { customerName: "Rahul Mehta" }, by);
            }
          }
        }
      }
    }
    console.log(`  • ${vin}  → ${t.padEnd(12)} ${t === "IN_STOCK" ? "" : `(${dealer.name})`}  — ${s.desc}`);
  }

  console.log(`\nDone. Open /dms/vehicles — filter by status to see each situation.\n`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error("FAILED:", e.message ?? e);
    await prisma.$disconnect();
    process.exit(1);
  });
