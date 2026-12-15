// Additive DDL: platform-wide Notification table. Idempotent.
// Run: node --env-file=.env scripts/ddl-notifications.mjs
import pg from "pg";

const base = process.env.DATABASE_URL;
if (!base) throw new Error("DATABASE_URL not set");
const targets = [base, base.replace("/nexterp?", "/nexterp_test?")];

const statements = [
  `CREATE TABLE IF NOT EXISTS "Notification" (
     "id"              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     "area"            text NOT NULL,
     "event"           text NOT NULL,
     "title"           text NOT NULL,
     "message"         text NOT NULL,
     "severity"        text NOT NULL DEFAULT 'INFO',
     "entityType"      text,
     "entityId"        text,
     "href"            text,
     "recipientRole"   text,
     "recipientUserId" uuid,
     "read"            boolean NOT NULL DEFAULT false,
     "readAt"          timestamp(3),
     "createdAt"       timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   )`,
  `CREATE INDEX IF NOT EXISTS "Notification_read_idx" ON "Notification" ("read")`,
  `CREATE INDEX IF NOT EXISTS "Notification_createdAt_idx" ON "Notification" ("createdAt")`,
  `CREATE INDEX IF NOT EXISTS "Notification_area_idx" ON "Notification" ("area")`,
  `CREATE INDEX IF NOT EXISTS "Notification_recipientRole_idx" ON "Notification" ("recipientRole")`,
  `CREATE INDEX IF NOT EXISTS "Notification_recipientUserId_idx" ON "Notification" ("recipientUserId")`,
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
