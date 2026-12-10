// Additive DDL: User.avatarUrl + bannerUrl (self-service profile media). Idempotent.
// Run: node --env-file=.env scripts/ddl-user-avatar.mjs
import pg from "pg";

const base = process.env.DATABASE_URL;
if (!base) throw new Error("DATABASE_URL not set");
const targets = [base, base.replace("/nexterp?", "/nexterp_test?")];

const statements = [
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "avatarUrl" text`,
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "bannerUrl" text`,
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
