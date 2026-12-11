// Additive DDL: advanced AllocationRule policy columns. Idempotent.
// Run: node --env-file=.env scripts/ddl-allocation-rule.mjs
import pg from "pg";

const base = process.env.DATABASE_URL;
if (!base) throw new Error("DATABASE_URL not set");
const targets = [base, base.replace("/nexterp?", "/nexterp_test?")];
const statements = [
  `ALTER TABLE "AllocationRule" ADD COLUMN IF NOT EXISTS "strategy" text NOT NULL DEFAULT 'PRIORITY_FIFO'`,
  `ALTER TABLE "AllocationRule" ADD COLUMN IF NOT EXISTS "allowPartial" boolean NOT NULL DEFAULT true`,
  `ALTER TABLE "AllocationRule" ADD COLUMN IF NOT EXISTS "bufferStock" integer NOT NULL DEFAULT 0`,
  `ALTER TABLE "AllocationRule" ADD COLUMN IF NOT EXISTS "maxPerDealer" integer`,
];

for (const url of targets) {
  const needsSsl = /sslmode=|rds\.amazonaws\.com/.test(url);
  const connectionString = url.replace(/([?&])sslmode=[^&]*/g, "$1").replace(/[?&]$/, "");
  const ssl = needsSsl ? { rejectUnauthorized: false } : undefined;
  const client = new pg.Client({ connectionString, ssl });
  try {
    await client.connect();
  } catch (e) {
    console.log(`⚠ skip ${connectionString.replace(/:\/\/[^@]*@/, "://<cred>@")} — ${e.message}`);
    continue;
  }
  const label = url.includes("nexterp_test") ? "nexterp_test" : "nexterp";
  for (const sql of statements) await client.query(sql);
  console.log(`✓ applied to ${label}`);
  await client.end();
}
console.log("done");
