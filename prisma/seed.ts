/**
 * Foundation seed for nexterp (EV dealership build).
 *
 * Keeps it lean and vehicle-focused: admin login, the standard chart of
 * accounts (incl. Vehicle/Accessory/Service income) and an opening cash float.
 * No generic ERP demo stock — the dealership demo (spare parts, accessories,
 * vehicles, dealers, job cards…) lives in `npm run seed:dms`.
 *
 * Run:  npm run db:seed   (then:  npm run seed:dms)
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";
import { postGL, getAccountId } from "../lib/gl";
import { seedStandardChart } from "../lib/services/chart-of-accounts";

const now = new Date();

async function wipe() {
  // Clear the transactional + master data this seed rebuilds. TRUNCATE … CASCADE
  // transitively clears every dependent table (requisitions, BOM, vehicles,
  // dealer sales, bins, ledger, GL …) so we don't hand-maintain a fragile
  // child→parent delete order. Users / roles / warehouses / dealers survive —
  // the DMS & distribution seeds refresh those.
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE "Account","Item","Customer","Supplier","StockEntry","StockLedgerEntry","Bin" RESTART IDENTITY CASCADE;`,
  );
}

async function main() {
  await wipe();

  // Default admin login (keeps existing users intact on re-seed).
  const adminEmail = process.env.ADMIN_EMAIL || "admin@nexterp.app";
  const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      name: "Admin",
      role: "ADMIN",
      passwordHash: await bcrypt.hash(adminPassword, 10),
    },
  });

  // Standard chart of accounts (Debtors, Cash, Bank, Sales, Vehicle Sales,
  // Accessory Sales, Service Income, …) + an equity account for the opening float.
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

  // Opening cash float (double-entry: Dr Cash / Cr Opening Balance Equity).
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
      postingAt: now,
      remarks: "Opening balance",
    });
  });

  console.log(
    "Seeded foundation: admin login, chart of accounts, opening cash.",
  );
  console.log("Next: `npm run seed:dms` for the dealership demo data.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
