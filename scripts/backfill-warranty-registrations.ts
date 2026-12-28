// One-off: wrap every "loose" coverage (Warranty with registrationId = null)
// into a default factory-warranty registration certificate, one per vehicle.
// Safe to re-run — it only touches coverages that still have no registration.
import "dotenv/config";
import { prisma } from "../lib/prisma";

async function nextCertNo(seq: number): Promise<string> {
  const year = new Date().getFullYear();
  return `WRN-${year}-${String(seq).padStart(5, "0")}`;
}

async function main() {
  const loose = await prisma.warranty.findMany({
    where: { registrationId: null },
    select: { id: true, vehicleId: true, startDate: true },
    orderBy: { startDate: "asc" },
  });

  if (loose.length === 0) {
    console.log("No loose coverages — nothing to backfill.");
    return;
  }

  // Group by vehicle.
  const byVehicle = new Map<string, { ids: string[]; start: Date }>();
  for (const w of loose) {
    const g = byVehicle.get(w.vehicleId);
    if (g) {
      g.ids.push(w.id);
      if (w.startDate < g.start) g.start = w.startDate;
    } else {
      byVehicle.set(w.vehicleId, { ids: [w.id], start: w.startDate });
    }
  }

  console.log(
    `Found ${loose.length} loose coverages across ${byVehicle.size} vehicles.`,
  );

  let seq = await prisma.warrantyRegistration.count();

  for (const [vehicleId, g] of byVehicle) {
    // A vehicle may already carry an active registration (plan-based). If so,
    // attach the loose coverages to it rather than minting a second cert.
    const existing = await prisma.warrantyRegistration.findFirst({
      where: { vehicleId, status: "ACTIVE" },
      select: { id: true, certNo: true },
    });

    if (existing) {
      await prisma.warranty.updateMany({
        where: { id: { in: g.ids } },
        data: { registrationId: existing.id },
      });
      console.log(
        `  ${vehicleId}: attached ${g.ids.length} coverages → existing ${existing.certNo}`,
      );
      continue;
    }

    const v = await prisma.vehicle.findUnique({
      where: { id: vehicleId },
      select: { dealerId: true, customerName: true, deliveredAt: true },
    });

    seq += 1;
    const certNo = await nextCertNo(seq);

    const reg = await prisma.warrantyRegistration.create({
      data: {
        certNo,
        vehicleId,
        planId: null,
        dealerId: v?.dealerId ?? null,
        customerName: v?.customerName ?? null,
        deliveryDate: v?.deliveredAt ?? g.start,
        notes: "Default factory warranty — backfilled from loose coverages.",
      },
      select: { id: true, certNo: true },
    });

    await prisma.warranty.updateMany({
      where: { id: { in: g.ids } },
      data: { registrationId: reg.id },
    });

    console.log(
      `  ${vehicleId}: created ${reg.certNo} with ${g.ids.length} coverages`,
    );
  }

  const remaining = await prisma.warranty.count({
    where: { registrationId: null },
  });
  console.log(`Done. Loose coverages remaining: ${remaining}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
