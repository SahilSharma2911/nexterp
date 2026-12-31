/**
 * Demo transporters (carriers) + a bit of dispatch history, so
 * /dms/transporters and each transporter's detail page have something to show.
 *
 * Run:  npm run seed:transporters   (local dev DB)
 * Safe to re-run: upserts carriers by name; dispatches whatever is still ALLOCATED.
 */
import "dotenv/config";
import { prisma } from "../lib/prisma";
import { dispatchVehicle } from "../lib/services/vehicle-lifecycle";

const CARRIERS = [
  { name: "VRL Logistics", vehicleNo: "GJ01AB1234", contactPerson: "Ramesh Patel", phone: "98980 12345", gstin: "24AAAAA0000A1Z5", notes: "Primary carrier for west-zone dealers." },
  { name: "Gati Ltd", vehicleNo: "MH12XY4321", contactPerson: "Suresh Kumar", phone: "98111 22233", gstin: "27BBBBB1111B2Z6", notes: null },
  { name: "Delhivery Surface", vehicleNo: "DL01CC7788", contactPerson: "Anita Rao", phone: "98000 11122", gstin: "07CCCCC2222C3Z7", notes: "Use for north-zone bulk consignments." },
  { name: "Blue Dart Surface", vehicleNo: "KA05DD9900", contactPerson: null, phone: "97000 33344", gstin: null, notes: null },
];

async function main() {
  const made: { id: string; name: string; vehicleNo: string | null }[] = [];
  for (const c of CARRIERS) {
    const existing = await prisma.transporter.findFirst({ where: { name: c.name } });
    const t =
      existing ??
      (await prisma.transporter.create({ data: { ...c, active: true } }));
    made.push({ id: t.id, name: t.name, vehicleNo: t.vehicleNo });
  }
  console.log(`\nTransporters ready: ${made.map((m) => m.name).join(", ")}`);

  // Create some real dispatch history: dispatch a few still-ALLOCATED units
  // through the carriers (round-robin).
  const allocated = await prisma.vehicle.findMany({
    where: { status: "ALLOCATED" },
    take: 3,
    orderBy: { createdAt: "asc" },
    select: { id: true, vin: true, warrantyPlanId: true },
  });
  // Dispatch requires an attached warranty plan — attach the default one if missing.
  const plan = await prisma.warrantyPlan.findFirst({ select: { id: true } });
  const today = new Date().toISOString().slice(0, 10);
  let i = 0;
  for (const v of allocated) {
    const c = CARRIERS[i % CARRIERS.length];
    if (!v.warrantyPlanId && plan)
      await prisma.vehicle.update({ where: { id: v.id }, data: { warrantyPlanId: plan.id } });
    await dispatchVehicle(
      v.id,
      {
        transporter: c.name,
        dispatchVehicleNo: c.vehicleNo ?? "",
        dispatchDocketNo: `LR-${1000 + i}`,
        dispatchDate: today,
      },
      "seed",
    );
    console.log(`  • dispatched ${v.vin} via ${c.name}`);
    i++;
  }
  if (!allocated.length)
    console.log("  (no ALLOCATED units to dispatch — history will fill as you dispatch)");

  console.log(`\nDone. Open /dms/transporters → click a name for its detail + history.\n`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error("FAILED:", e.message ?? e);
    await prisma.$disconnect();
    process.exit(1);
  });
