// One-off, safe to re-run: after "convert lead → customer" came in, only
// converted people are listed under Customers. Marks everyone who already
// booked, or was added as a direct buyer, as converted so they stay listed;
// everyone else stays a lead until someone converts it.
//   DATABASE_URL=… npx tsx scripts/backfill-customer-conversion.ts
import { prisma } from "@/lib/prisma";

async function main() {
  const booked = await prisma.$executeRaw`
    UPDATE "CrmCustomer" c SET "convertedAt" = b.first, "convertedBy" = 'System (backfill)'
    FROM (SELECT "customerId", MIN("createdAt") AS first FROM "Booking" GROUP BY "customerId") b
    WHERE c.id = b."customerId" AND c."convertedAt" IS NULL`;
  const direct = await prisma.$executeRaw`
    UPDATE "CrmCustomer" SET "convertedAt" = "createdAt", "convertedBy" = 'System (backfill)'
    WHERE "convertedAt" IS NULL AND source = 'Direct purchase'`;
  console.log(`Marked ${booked} customer(s) with a booking and ${direct} direct buyer(s) as converted.`);
}

main().finally(() => prisma.$disconnect());
