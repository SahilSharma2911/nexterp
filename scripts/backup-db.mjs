// Logical DB backup — dumps every public table to a timestamped JSON file.
// Version-proof (no pg_dump needed) and RDS-SSL aware. Safety net before a
// destructive reset.
//   Run: node --env-file=.env scripts/backup-db.mjs
import pg from "pg";
import { writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL not set");

const needsSsl = /sslmode=|rds\.amazonaws\.com/.test(url);
const connectionString = url
  .replace(/([?&])sslmode=[^&]*/g, "$1")
  .replace(/[?&]$/, "");
const ssl = needsSsl ? { rejectUnauthorized: false } : undefined;

const client = new pg.Client({ connectionString, ssl });
await client.connect();

const { rows: tbls } = await client.query(
  `SELECT tablename FROM pg_tables
     WHERE schemaname = 'public' AND tablename NOT LIKE '\\_prisma%'
     ORDER BY tablename`,
);

const dump = {};
let total = 0;
for (const { tablename } of tbls) {
  const { rows } = await client.query(`SELECT * FROM "public"."${tablename}"`);
  dump[tablename] = rows;
  total += rows.length;
}
await client.end();

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const file = path.join(os.homedir(), `seeka-db-backup-${stamp}.json`);
writeFileSync(
  file,
  JSON.stringify(dump, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 0),
);
console.log(`✓ backup: ${tbls.length} tables, ${total} rows → ${file}`);
