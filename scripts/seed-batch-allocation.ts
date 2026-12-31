/**
 * Demo consignment data: allocate a batch of IN_STOCK vehicles to a dealer under
 * one shared allocation-batch reference — so the Vehicles list shows several
 * units linked by the same consignment number (the "dispatch all at once" case).
 *
 * Run:  npm run seed:batch   (writes to DATABASE_URL in .env — your local dev DB)
 * Safe to re-run: makes a fresh batch each time from whatever is still IN_STOCK.
 */
import "dotenv/config";
import { prisma } from "../lib/prisma";
import { nextAllocationBatch } from "../lib/services/vehicles";
import { allocateVehicle } from "../lib/services/vehicle-lifecycle";

const BATCH_SIZE = 4;

async function main() {
  // Pick a destination dealer (prefer a plain DEALER over a distributor).
  const dealer =
    (await prisma.dealer.findFirst({
      where: { partyType: "DEALER" },
      orderBy: { createdAt: "asc" },
    })) ?? (await prisma.dealer.findFirst({ orderBy: { createdAt: "asc" } }));
  if (!dealer) {
    console.error("No dealer found — run `npm run seed:dms` first.");
    process.exit(1);
  }

  const inStock = await prisma.vehicle.findMany({
    where: { status: "IN_STOCK" },
    orderBy: { createdAt: "asc" }, // FIFO — oldest first
    take: BATCH_SIZE,
    select: { id: true, vin: true, model: true },
  });

  if (inStock.length < 2) {
    console.error(
      `Only ${inStock.length} IN_STOCK vehicle(s) available — need at least 2 to show a consignment. Create more at /dms/vehicles/new.`,
    );
    process.exit(1);
  }

  const batch = await nextAllocationBatch();
  console.log(`\nConsignment ${batch} → ${dealer.name}`);
  for (const v of inStock) {
    await allocateVehicle(v.id, { dealerId: dealer.id, allocationBatch: batch });
    console.log(`  • ${v.vin}  ${v.model}`);
  }

  console.log(
    `\nDone — ${inStock.length} units allocated under ${batch}.\n` +
      `Open /dms/vehicles and look at the "Consignment" column, or filter:\n` +
      `  /dms/vehicles?batch=${encodeURIComponent(batch)}\n`,
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
