// One-off, safe to re-run: marks leads a dealership captured itself as
// origin = DEALER (everything else stays CENTRAL), so "Seeka vs own"
// conversion is right for leads created before the origin column existed.
//   DATABASE_URL=… npx tsx scripts/backfill-lead-origin.ts
import { prisma } from "@/lib/prisma";

async function main() {
  const n = await prisma.$executeRaw`
    UPDATE "Lead" l SET origin = 'DEALER'
    WHERE l.origin <> 'DEALER'
      AND EXISTS (SELECT 1 FROM "LeadAssignment" a WHERE a."leadId" = l.id AND a.reason = 'Captured by the dealership')`;
  console.log(`Marked ${n} lead(s) as the dealership's own.`);
}

main().finally(() => prisma.$disconnect());
