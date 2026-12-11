// Additive DDL: Item.requireExpiry + serialPrefix (tracking setup). Idempotent.
// Run: node --env-file=.env scripts/ddl-item-tracking.mjs
import pg from "pg";

const base = process.env.DATABASE_URL;
if (!base) throw new Error("DATABASE_URL not set");
const targets = [base, base.replace("/nexterp?", "/nexterp_test?")];
const statements = [
  `ALTER TABLE "Item" ADD COLUMN IF NOT EXISTS "requireExpiry" boolean NOT NULL DEFAULT false`,
  `ALTER TABLE "Item" ADD COLUMN IF NOT EXISTS "serialPrefix" text`,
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
