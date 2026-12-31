// One-off, run ONCE right after "convert lead → customer" goes live: everyone
// who was already a customer before then stays a customer (listed under
// Customers, never asked to convert again). Leads that arrive afterwards stay
// leads until someone converts them. Re-running only touches people created
// before the cut-off, so it's safe to repeat.
//   DATABASE_URL=… npx tsx scripts/backfill-customer-conversion.ts [YYYY-MM-DDTHH:mm]   (default cut-off: now)
import { prisma } from "@/lib/prisma";

async function main() {
  const cutoff = process.argv[2] ? new Date(process.argv[2]) : new Date();
  if (Number.isNaN(cutoff.getTime())) throw new Error(`Bad cut-off date: ${process.argv[2]}`);
  const n = await prisma.$executeRaw`
    UPDATE "CrmCustomer" SET "convertedAt" = "createdAt", "convertedBy" = 'Existing customer'
    WHERE "convertedAt" IS NULL AND "createdAt" < ${cutoff}`;
  console.log(`Marked ${n} existing customer(s) created before ${cutoff.toISOString()} as customers.`);
}

main().finally(() => prisma.$disconnect());
