// Seed a DEALER-role login tied to "Metro EV Motors" for local portal testing.
// Run: node --env-file=.env scripts/seed-dealer-user.mjs
import pg from "pg";
import bcrypt from "bcryptjs";

const EMAIL = "dealer@metro.test";
const PASSWORD = "Seeka-dealer1";
const DEALER_NAME = "Metro EV Motors";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const dealer = await client.query(`SELECT id FROM "Dealer" WHERE name = $1 LIMIT 1`, [DEALER_NAME]);
if (!dealer.rows.length) {
  console.error(`Dealer "${DEALER_NAME}" not found — seed dealers first.`);
  await client.end();
  process.exit(1);
}
const dealerId = dealer.rows[0].id;
const hash = await bcrypt.hash(PASSWORD, 10);

await client.query(
  `INSERT INTO "User" (id, email, name, "passwordHash", role, disabled, "dealerId", "createdAt", "updatedAt")
   VALUES (gen_random_uuid(), $1, $2, $3, 'DEALER'::"Role", false, $4, now(), now())
   ON CONFLICT (email) DO UPDATE
     SET "passwordHash" = EXCLUDED."passwordHash",
         role = 'DEALER'::"Role",
         "dealerId" = EXCLUDED."dealerId",
         disabled = false,
         "updatedAt" = now()`,
  [EMAIL, "Metro EV Dealer", hash, dealerId],
);

console.log(`✓ dealer login ready`);
console.log(`  email:    ${EMAIL}`);
console.log(`  password: ${PASSWORD}`);
console.log(`  dealer:   ${DEALER_NAME} (${dealerId})`);
await client.end();
