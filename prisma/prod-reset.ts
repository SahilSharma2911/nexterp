/**
 * PRODUCTION RESET — clean slate, keep the essentials.
 *
 * Wipes ALL data (demo + transactional + masters) and re-seeds only the
 * baseline needed to operate:
 *   • the super-admin login  (existing password preserved; nothing else kept)
 *   • the standard chart of accounts + opening cash float
 *   • one clean "Main Store" warehouse
 *
 * Everything else starts empty — roles/permissions fall back to code defaults,
 * HSN/tax codes and item groups are code-level (no rows needed).
 *
 * DESTRUCTIVE. Requires an explicit flag:
 *   npx tsx prisma/prod-reset.ts --yes
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";
import { postGL, getAccountId } from "../lib/gl";
import { seedStandardChart } from "../lib/services/chart-of-accounts";

if (!process.argv.includes("--yes")) {
  console.error(
    "Refusing to run without --yes. This wipes the entire database.\n" +
      "Run:  npx tsx prisma/prod-reset.ts --yes",
  );
  process.exit(1);
}

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@nexterp.app";

async function main() {
  // 1. Preserve the super-admin so its real password survives the wipe.
  const admin = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL } });

  // 2. Truncate every application table in one shot — RESTART IDENTITY resets
  //    sequences, CASCADE handles all the FK graph. _prisma_migrations is left
  //    alone so the schema/migration state is untouched.
  const rows = await prisma.$queryRawUnsafe<{ tablename: string }[]>(
    `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public' AND tablename NOT LIKE '\\_prisma%'`,
  );
  const tables = rows.map((r) => `"public"."${r.tablename}"`).join(", ");
  if (tables) {
    await prisma.$executeRawUnsafe(
      `TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`,
    );
  }
  console.log(`Wiped ${rows.length} tables.`);

  // 3. Recreate the admin login (keep the old hash, or default if brand new).
  await prisma.user.create({
    data: {
      email: ADMIN_EMAIL,
      name: admin?.name ?? "Admin",
      role: "ADMIN",
      passwordHash:
        admin?.passwordHash ??
        (await bcrypt.hash(process.env.ADMIN_PASSWORD || "admin123", 10)),
    },
  });
  console.log(
    `Admin login restored: ${ADMIN_EMAIL}` +
      (admin ? " (existing password kept)" : " (DEFAULT password — change it!)"),
  );

  // 4. Standard chart of accounts + opening cash float (Dr Cash / Cr Equity).
  await seedStandardChart();
  await prisma.account.upsert({
    where: { accountName: "Opening Balance Equity" },
    update: {},
    create: {
      accountName: "Opening Balance Equity",
      accountType: null,
      rootType: "EQUITY",
    },
  });
  await prisma.$transaction(async (tx) => {
    const cash = await getAccountId(tx, "Cash");
    const eq = await getAccountId(tx, "Opening Balance Equity");
    await postGL(tx, {
      lines: [
        { accountId: cash, debit: 50000 },
        { accountId: eq, credit: 50000 },
      ],
      voucherType: "Journal Entry",
      voucherNo: "OPEN-2026-00001",
      postingAt: new Date(),
      remarks: "Opening balance",
    });
  });
  console.log("Chart of accounts + opening cash float seeded.");

  // 5. One clean warehouse so stock operations work out of the box.
  await prisma.warehouse.create({
    data: { warehouseName: "Main Store", warehouseType: "Stores" },
  });
  console.log('Default warehouse created: "Main Store".');

  console.log("\n✅ Production reset complete. Clean slate, essentials in place.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
