// Additive DDL for two features. Idempotent — safe to re-run.
//   1. ProductComponent table — a product's associated component items (seeds a BoM).
//   2. WorkOrderItem.warehouseId — per-component source warehouse on Work Orders.
// Run: node --env-file=.env scripts/ddl-wo-product-sourcing.mjs
import pg from "pg";

const base = process.env.DATABASE_URL;
if (!base) throw new Error("DATABASE_URL not set");
const targets = [base, base.replace("/nexterp?", "/nexterp_test?")];

const statements = [
  // 1. ProductComponent
  `CREATE TABLE IF NOT EXISTS "ProductComponent" (
     "id" uuid PRIMARY KEY,
     "productId" uuid NOT NULL,
     "itemId" uuid NOT NULL,
     "qty" double precision NOT NULL DEFAULT 1,
     "createdAt" timestamp(3) without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "ProductComponent_productId_fkey" FOREIGN KEY ("productId")
       REFERENCES "Item"("id") ON UPDATE CASCADE ON DELETE CASCADE,
     CONSTRAINT "ProductComponent_itemId_fkey" FOREIGN KEY ("itemId")
       REFERENCES "Item"("id") ON UPDATE CASCADE
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ProductComponent_productId_itemId_key"
     ON "ProductComponent" ("productId", "itemId")`,
  `CREATE INDEX IF NOT EXISTS "ProductComponent_productId_idx"
     ON "ProductComponent" ("productId")`,

  // 2. WorkOrderItem.warehouseId (per-component source)
  `ALTER TABLE "WorkOrderItem" ADD COLUMN IF NOT EXISTS "warehouseId" uuid`,
  `DO $$ BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'WorkOrderItem_warehouseId_fkey'
     ) THEN
       ALTER TABLE "WorkOrderItem"
         ADD CONSTRAINT "WorkOrderItem_warehouseId_fkey"
         FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id")
         ON UPDATE CASCADE ON DELETE SET NULL;
     END IF;
   END $$`,
];

for (const url of targets) {
  const needsSsl = /sslmode=|rds\.amazonaws\.com/.test(url);
  const connectionString = url
    .replace(/([?&])sslmode=[^&]*/g, "$1")
    .replace(/[?&]$/, "");
  const ssl = needsSsl ? { rejectUnauthorized: false } : undefined;
  const client = new pg.Client({ connectionString, ssl });
  try {
    await client.connect();
  } catch (e) {
    console.log(
      `⚠ skip ${connectionString.replace(/:\/\/[^@]*@/, "://<cred>@")} — ${e.message}`,
    );
    continue;
  }
  const label = url.includes("nexterp_test") ? "nexterp_test" : "nexterp";
  for (const sql of statements) await client.query(sql);
  console.log(`✓ applied to ${label}`);
  await client.end();
}
