// One-off: collapse duplicate coverages. A vehicle should have at most ONE
// coverage per component. Demo/seed runs left some components duplicated.
// For each (vehicle, component) group we keep ONE "keeper" and remove the rest,
// repointing any claims on the losers to the keeper first (same vehicle +
// component, so the claim stays valid). Idempotent.
import "dotenv/config";
import { prisma } from "../lib/prisma";

async function main() {
  const all = await prisma.warranty.findMany({
    select: {
      id: true,
      vehicleId: true,
      component: true,
      autoRegistered: true,
      registrationId: true,
      createdAt: true,
      _count: { select: { claims: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  // Group by vehicle+component.
  const groups = new Map<string, typeof all>();
  for (const w of all) {
    const k = `${w.vehicleId}::${w.component}`;
    const g = groups.get(k);
    if (g) g.push(w);
    else groups.set(k, [w]);
  }

  let removed = 0;
  let movedClaims = 0;

  for (const [k, rows] of groups) {
    if (rows.length < 2) continue;

    // Keeper preference: belongs to a registration > factory default
    // (autoRegistered) > earliest created. This keeps the canonical cover.
    const keeper = [...rows].sort((a, b) => {
      if (!!a.registrationId !== !!b.registrationId)
        return a.registrationId ? -1 : 1;
      if (a.autoRegistered !== b.autoRegistered)
        return a.autoRegistered ? -1 : 1;
      return a.createdAt.getTime() - b.createdAt.getTime();
    })[0];

    const losers = rows.filter((r) => r.id !== keeper.id);
    console.log(
      `${k.split("::")[1]} on ${k.split("::")[0].slice(0, 8)}: keep ${keeper.id.slice(0, 8)}, drop ${losers.length}`,
    );

    for (const loser of losers) {
      if (loser._count.claims > 0) {
        const r = await prisma.warrantyClaim.updateMany({
          where: { warrantyId: loser.id },
          data: { warrantyId: keeper.id },
        });
        movedClaims += r.count;
      }
      await prisma.warranty.delete({ where: { id: loser.id } });
      removed += 1;
    }
  }

  console.log(
    `\nDone. Removed ${removed} duplicate coverages, moved ${movedClaims} claims to keepers.`,
  );

  // Verify no (vehicle, component) still duplicated.
  const check = await prisma.warranty.groupBy({
    by: ["vehicleId", "component"],
    _count: { _all: true },
    having: { vehicleId: { _count: { gt: 1 } } },
  });
  console.log(`Remaining duplicate groups: ${check.length}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
