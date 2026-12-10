// Additive DDL for the dealer-portal feature: DEALER role + User.dealerId.
// `prisma db push` is broken in this repo, so apply raw DDL with the pg driver
// to BOTH the app DB and the test DB. Idempotent — safe to re-run.
// Run: node --env-file=.env scripts/ddl-dealer-portal.mjs
import pg from "pg";

const base = process.env.DATABASE_URL;
if (!base) throw new Error("DATABASE_URL not set");

// Same server, swap the database name to reach the test DB.
const toTest = base.replace("/nexterp?", "/nexterp_test?");
const targets = [base, toTest];

const statements = [
  // Postgres: ADD VALUE cannot run inside a txn and is idempotent with IF NOT EXISTS.
  `ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'DEALER'`,
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "dealerId" uuid`,
  `CREATE INDEX IF NOT EXISTS "User_dealerId_idx" ON "User" ("dealerId")`,
  `DO $$ BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'User_dealerId_fkey'
     ) THEN
       ALTER TABLE "User"
         ADD CONSTRAINT "User_dealerId_fkey"
         FOREIGN KEY ("dealerId") REFERENCES "Dealer"("id")
         ON DELETE SET NULL ON UPDATE CASCADE;
     END IF;
   END $$;`,
];

for (const url of targets) {
  // RDS/managed Postgres requires SSL. Newer `pg` honours sslmode=require from
  // the URL and enforces cert verification (which fails on RDS's chain), so strip
  // it and pass an explicit ssl option instead.
  const needsSsl = /sslmode=|rds\.amazonaws\.com/.test(url);
  const connectionString = url.replace(/([?&])sslmode=[^&]*/g, "$1").replace(/[?&]$/, "");
  const ssl = needsSsl ? { rejectUnauthorized: false } : undefined;
  const client = new pg.Client({ connectionString, ssl });
  try {
    await client.connect();
  } catch (e) {
    console.log(`⚠ skip ${url.replace(/:\/\/[^@]*@/, "://<cred>@")} — ${e.message}`);
    continue;
  }
  const label = url.includes("nexterp_test") ? "nexterp_test" : "nexterp";
  for (const sql of statements) {
    await client.query(sql);
  }
  console.log(`✓ applied to ${label}`);
  await client.end();
}
console.log("done");
