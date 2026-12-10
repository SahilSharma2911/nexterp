// Set every NON-ADMIN user's password to Test@1234 (for role testing), ensure
// they're enabled, and make sure there is one login per role. ADMIN logins are
// left untouched. Run: node --env-file=.env scripts/reset-test-passwords.mjs
import pg from "pg";
import bcrypt from "bcryptjs";

const PASSWORD = "Test@1234";
const DEALER_NAME = "Metro EV Motors";

// One canonical test login per non-admin role (created if missing).
const SEED = [
  { role: "STOCK", email: "stock@seeka.test", name: "Stock User" },
  { role: "BUYING", email: "buying@seeka.test", name: "Buying User" },
  { role: "SELLING", email: "selling@seeka.test", name: "Selling User" },
  { role: "ACCOUNTS", email: "accounts@seeka.test", name: "Accounts User" },
  { role: "VIEWER", email: "viewer@seeka.test", name: "Viewer User" },
  { role: "DEALER", email: "dealer@metro.test", name: "Metro EV Dealer" },
];

const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
const hash = await bcrypt.hash(PASSWORD, 10);

const dealer = await c.query(`SELECT id FROM "Dealer" WHERE name = $1 LIMIT 1`, [DEALER_NAME]);
const dealerId = dealer.rows[0]?.id ?? null;

// Create any missing per-role test logins.
for (const u of SEED) {
  const dId = u.role === "DEALER" ? dealerId : null;
  await c.query(
    `INSERT INTO "User" (id, email, name, "passwordHash", role, disabled, "dealerId", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, $3, $4::"Role", false, $5, now(), now())
     ON CONFLICT (email) DO NOTHING`,
    [u.email, u.name, hash, u.role, dId],
  );
}

// Reset password + enable for every non-admin user.
await c.query(
  `UPDATE "User" SET "passwordHash" = $1, disabled = false, "updatedAt" = now()
   WHERE role <> 'ADMIN'`,
  [hash],
);

const { rows } = await c.query(
  `SELECT email, name, role FROM "User" WHERE role <> 'ADMIN' ORDER BY role, email`,
);
console.log(`\nAll non-admin passwords set to: ${PASSWORD}\n`);
console.table(rows);

const admins = await c.query(`SELECT email, name FROM "User" WHERE role = 'ADMIN' ORDER BY email`);
console.log("\nADMIN logins (passwords unchanged):");
console.table(admins.rows);
await c.end();
