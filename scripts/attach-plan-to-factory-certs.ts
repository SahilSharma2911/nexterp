// One-off: now that a warranty plan is mandatory at sale, adopt a real plan for
// any legacy "factory" registration (planId = null, created by the old no-plan
// fallback). For each such cert we:
//   • pick a default plan (env DEFAULT_PLAN_CODE, else the only/first plan),
//   • point the registration + the vehicle at it,
//   • align each existing coverage's terms to the plan line for its component
//     (updates in place, so attached claims stay intact).
// Idempotent — only touches registrations that still have no plan.
import "dotenv/config";
import { prisma } from "../lib/prisma";

async function main() {
  const defaultCode = process.env.DEFAULT_PLAN_CODE;
  const plan = defaultCode
    ? await prisma.warrantyPlan.findFirst({
        where: { code: defaultCode },
        include: { coverages: true },
      })
    : await prisma.warrantyPlan.findFirst({
        orderBy: { code: "asc" },
        include: { coverages: true },
      });

  if (!plan) {
    console.log("No warranty plan exists — create one first. Nothing done.");
    return;
  }
  if (plan.coverages.length === 0) {
    console.log(`Plan ${plan.code} has no coverage lines. Nothing done.`);
    return;
  }
  console.log(`Using default plan: ${plan.name} (${plan.code})`);

  const byComponent = new Map(plan.coverages.map((c) => [c.component, c]));

  const certs = await prisma.warrantyRegistration.findMany({
    where: { planId: null },
    select: { id: true, certNo: true, vehicleId: true },
  });

  if (certs.length === 0) {
    console.log("No plan-less registrations — nothing to fix.");
    return;
  }

  for (const cert of certs) {
    await prisma.$transaction(async (tx) => {
      // Point the cert + vehicle at the plan.
      await tx.warrantyRegistration.update({
        where: { id: cert.id },
        data: {
          planId: plan.id,
          notes: `Adopted ${plan.name} (${plan.code}) — legacy factory cert.`,
        },
      });
      await tx.vehicle.update({
        where: { id: cert.vehicleId },
        data: { warrantyPlanId: plan.id },
      });

      // Align each coverage's terms to the matching plan line.
      const covers = await tx.warranty.findMany({
        where: { registrationId: cert.id },
        select: { id: true, component: true },
      });
      let aligned = 0;
      for (const w of covers) {
        const line = byComponent.get(w.component);
        if (!line) continue;
        await tx.warranty.update({
          where: { id: w.id },
          data: {
            months: line.months,
            kmLimit: line.kmLimit,
            soHThreshold: line.soHThreshold,
          },
        });
        aligned += 1;
      }
      console.log(`  ${cert.certNo}: attached plan, aligned ${aligned} coverages`);
    });
  }

  const remaining = await prisma.warrantyRegistration.count({
    where: { planId: null },
  });
  console.log(`Done. Plan-less registrations remaining: ${remaining}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
