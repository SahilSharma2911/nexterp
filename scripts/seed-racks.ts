/**
 * Idempotent demo seed for the Warehouse → Rack → Bin feature.
 *
 * Safe to run against an existing database (dev or prod): it does NOT wipe
 * anything. It ensures a warehouse exists, upserts a few racks + bins, and
 * places a handful of currently-unassigned stock items into bins so the new
 * Racks / Bins pages have something to show.
 *
 * Run:  tsx scripts/seed-racks.ts
 */
import "dotenv/config";
import { prisma } from "../lib/prisma";

async function main() {
  // Use the first warehouse, or create a default one.
  let warehouse = await prisma.warehouse.findFirst({
    where: { disabled: false },
    orderBy: { createdAt: "asc" },
  });
  if (!warehouse) {
    warehouse = await prisma.warehouse.create({
      data: { warehouseName: "Main Store", warehouseType: "Stores" },
    });
  }

  // Racks A / B / C in that warehouse.
  const rackDefs = [
    { code: "A", name: "Front aisle", aisle: "1" },
    { code: "B", name: "Middle aisle", aisle: "2" },
    { code: "C", name: "Back aisle", aisle: "3" },
  ];
  const racks: Record<string, string> = {};
  for (const r of rackDefs) {
    const existing = await prisma.rack.findFirst({
      where: { warehouseId: warehouse.id, code: r.code },
    });
    const rack =
      existing ??
      (await prisma.rack.create({
        data: { ...r, warehouseId: warehouse.id },
      }));
    racks[r.code] = rack.id;
  }

  // Bins on each rack (A-1..A-3, B-1..B-3, C-1..C-3).
  const binIds: string[] = [];
  for (const code of Object.keys(racks)) {
    for (let i = 1; i <= 3; i++) {
      const binCode = `${code}-${i}`;
      const existing = await prisma.storageBin.findFirst({
        where: { rackId: racks[code], code: binCode },
      });
      const bin =
        existing ??
        (await prisma.storageBin.create({
          data: {
            code: binCode,
            rackId: racks[code],
            warehouseId: warehouse.id,
          },
        }));
      binIds.push(bin.id);
    }
  }

  // Place up to 6 so-far-unplaced stock items into the first bins.
  const loose = await prisma.item.findMany({
    where: { storageBinId: null, isStockItem: true, disabled: false },
    orderBy: { itemCode: "asc" },
    take: binIds.length,
    select: { id: true },
  });
  let placed = 0;
  for (let i = 0; i < loose.length; i++) {
    await prisma.item.update({
      where: { id: loose[i].id },
      data: { storageBinId: binIds[i] },
    });
    placed++;
  }

  console.log(
    `Warehouse "${warehouse.warehouseName}": ${rackDefs.length} racks, ${binIds.length} bins, ${placed} items placed.`,
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
