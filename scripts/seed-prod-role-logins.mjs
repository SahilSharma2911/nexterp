// Seed one test login per (visible) role, all sharing one password — for role
// testing on prod. Idempotent: re-running resets the password, re-applies the
// role and re-enables the account. The DEALER login is scoped to a real dealer.
//
// Run on prod:  node --env-file=.env scripts/seed-prod-role-logins.mjs
import pg from "pg";
import bcrypt from "bcryptjs";

const PASSWORD = "Test@@1234";

// Covers the roles the app actually surfaces in the picker.
const SEED = [
  { role: "ADMIN",      email: "admin@seeka.test",      name: "Test Super Admin" },
  { role: "DIRECTOR",   email: "director@seeka.test",   name: "Test Director" },
  { role: "PRODUCTION", email: "production@seeka.test", name: "Test Production" },
  { role: "STORE",      email: "store@seeka.test",      name: "Test Store" },
  { role: "RND",        email: "rnd@seeka.test",        name: "Test R&D" },
  { role: "SELLING",    email: "sales@seeka.test",      name: "Test Sales" },
  { role: "ACCOUNTS",   email: "accounts@seeka.test",   name: "Test Finance" },
  { role: "CRM",        email: "crm@seeka.test",        name: "Test CRM" },
  { role: "DEALER",     email: "dealer@seeka.test",     name: "Test Dealer" },
];

// Prod RDS needs TLS without cert verification; strip any sslmode from the URL.
const conn = (process.env.DATABASE_URL ?? "").replace(/[?&]sslmode=[^&]*/g, "");
const c = new pg.Client({ connectionString: conn, ssl: { rejectUnauthorized: false } });
await c.connect();

const hash = await bcrypt.hash(PASSWORD, 10);

// DEALER must point at a real dealer so the portal scopes correctly. If the
// instance has no dealers yet (e.g. after a clean reset), create a demo dealer
// plus its own store warehouse so the dealer login is immediately usable.
let d = await c.query(`SELECT id, name FROM "Dealer" ORDER BY name LIMIT 1`);
if (!d.rows.length) {
  const ins = await c.query(
    `INSERT INTO "Dealer" (id, code, "partyType", name, city, state, country, disabled, "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), 'DLR-DEMO', 'DEALER'::"PartyType", 'Demo EV Dealer',
             'Delhi', 'Delhi', 'India', false, now(), now())
     RETURNING id, name`,
  );
  const demoId = ins.rows[0].id;
  // Dealer store warehouse — the portal / allocations target this.
  await c.query(
    `INSERT INTO "Warehouse" (id, "warehouseName", "warehouseType", "warehouseKind", "dealerId",
             city, state, country, "isGroup", disabled, "createdAt")
     VALUES (gen_random_uuid(), 'Demo EV Dealer — Dealer Store (DLR-DEMO)', 'Stores', 'Dealer', $1,
             'Delhi', 'Delhi', 'India', false, false, now())
     ON CONFLICT ("warehouseName") DO NOTHING`,
    [demoId],
  );
  d = { rows: [{ id: demoId, name: "Demo EV Dealer" }] };
}
const dealerId = d.rows[0]?.id ?? null;
const dealerName = d.rows[0]?.name ?? "(no dealer)";

for (const u of SEED) {
  const dId = u.role === "DEALER" ? dealerId : null;
  await c.query(
    `INSERT INTO "User" (id, email, name, "passwordHash", role, disabled, "dealerId", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, $3, $4::"Role", false, $5, now(), now())
     ON CONFLICT (email) DO UPDATE SET
       "passwordHash" = EXCLUDED."passwordHash",
       name          = EXCLUDED.name,
       role          = EXCLUDED.role,
       disabled      = false,
       "dealerId"    = EXCLUDED."dealerId",
       "updatedAt"   = now()`,
    [u.email, u.name, hash, u.role, dId],
  );
}

const { rows } = await c.query(
  `SELECT email, role, name FROM "User" WHERE email LIKE '%@seeka.test' ORDER BY role, email`,
);
console.log(`\nAll ${rows.length} test logins — password: ${PASSWORD}`);
console.log(`DEALER scoped to dealer: ${dealerName}\n`);
console.table(rows);
await c.end();
